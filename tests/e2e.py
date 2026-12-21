"""End-to-End-Test für Baumjäger (Desktop und Handy-Breite 390 px).

Läuft im Playwright-Container gegen die lokal gestartete App (Port 80 auf dem Host).
Im Browser wird "localhost" auf den Docker-Host umgeleitet, damit http://localhost
ein sicherer Kontext ist (nötig für Geolocation), wie beim echten lokalen Aufruf:
  docker run --rm --add-host=host.docker.internal:host-gateway -v "$PWD:/w" -w /w \
    mcr.microsoft.com/playwright/python:v1.66.0-noble \
    sh -c "pip install -q --break-system-packages playwright==1.66.0 && python tests/e2e.py [screenshot-ordner]"
"""

import re
import sys

from playwright.sync_api import expect, sync_playwright

BASE = "http://localhost"
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
        "--host-resolver-rules=MAP localhost host.docker.internal"]
TEST_IMG = "site/img/species/tilia.webp"

failures = []


def check(cond, msg):
    print(("  ok   " if cond else "  FAIL ") + msg)
    if not cond:
        failures.append(msg)


def num(text):
    return int(re.sub(r"[^0-9]", "", text))


def shot(page, name):
    if SHOTS:
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{SHOTS}/{name}.png")


def ready(page, timeout=60000):
    page.wait_for_selector("body[data-ready='1']", state="attached", timeout=timeout)


def go(page, hash_):
    page.evaluate(f"location.hash = '{hash_}'")
    page.wait_for_timeout(700)


def visible_tree(page):
    return page.evaluate("""() => {
      const m = window.baumjaeger.map; const c = m.getCanvas().getBoundingClientRect();
      const fs = m.queryRenderedFeatures({ layers: ['trees'] }).filter(f => f.properties.g);
      for (const f of fs) {
        const p = m.project(f.geometry.coordinates);
        const x = c.left + p.x, y = c.top + p.y;
        if (x > c.left + 60 && x < c.right - 60 && y > c.top + 160 && y < c.bottom - 160) return { x, y, g: f.properties.g, id: f.id };
      }
      return null; }""")


def run(pw, name, viewport, mobile):
    print(f"\n== {name} ({viewport['width']}x{viewport['height']})")
    browser = pw.chromium.launch(args=ARGS)
    ctx = browser.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile, locale="de-CH",
                              geolocation={"latitude": 46.9465, "longitude": 7.4405}, permissions=["geolocation"])
    page = ctx.new_page()
    errors, uploads = [], []
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: r.method not in ("GET", "HEAD") and uploads.append(f"{r.method} {r.url}"))
    page.on("dialog", lambda d: d.accept())

    page.goto(BASE + "/")
    ready(page)
    page.wait_for_timeout(1500)
    meta = page.evaluate("fetch('/data/meta.json').then(r => r.json())")
    total = meta["count"]

    # ---------- Karte ----------
    own = page.evaluate("""() => performance.getEntriesByType('navigation').concat(performance.getEntriesByType('resource'))
        .filter(e => e.name.startsWith(location.origin)).reduce((s, e) => s + (e.transferSize || e.encodedBodySize), 0)""")
    check(own < 1_000_000, f"Erster Aufruf ohne Kartenkacheln: {own / 1024:.0f} KB < 1 MB")
    check(page.evaluate("window.baumjaeger.kataster.trees.length") == total, f"Alle {total} Bäume geladen")
    check(len(meta.get("quartiere", [])) == 32, "32 Quartiere in meta.json")
    n_genera = len(page.evaluate("window.baumjaeger.kataster.genera"))
    check(page.locator("#passcount").inner_text() == f"0/{n_genera}", f"Kopfzeile zeigt Pass 0/{n_genera}")
    check(num(page.locator("#chips [data-type='all']").inner_text()) == total, "Chip «Alle» zeigt Gesamtzahl")
    check(page.locator(".attrib").is_visible() and "swisstopo" in page.locator(".attrib").inner_text(), "Quellenangabe sichtbar")
    color = page.evaluate("window.baumjaeger.map.getPaintProperty('trees','circle-color')")
    check(isinstance(color, list) and color[1] == ["get", "t"], "Bäume nach Typ eingefärbt")
    if not mobile:
        check(page.locator(".legend").inner_text().split() == ["Laubbaum", "Nadelbaum", "Obstbaum", "Ausgewählt"], "Legende nach Baumtyp")
    shot(page, f"{name}-1-karte")

    page.click("#chips [data-type='1']")
    page.wait_for_timeout(400)
    nadel = page.evaluate("window.baumjaeger.kataster.trees.filter(f => f.properties.t === 1).length")
    check(num(page.locator("#karte-count").inner_text()) == nadel or not mobile, f"Filter Nadelbäume: {nadel}")
    check(isinstance(page.evaluate("window.baumjaeger.map.getPaintProperty('trees','circle-color')"), list), "Typfarben bei aktivem Typfilter")
    page.click("#chips [data-type='all']")

    page.fill("#q", "Linde")
    page.wait_for_selector("#suggest li[role='option']")
    page.keyboard.press("Enter")
    page.wait_for_timeout(1500)
    flt = page.evaluate("JSON.stringify(window.baumjaeger.map.getFilter('trees'))")
    check("Tilia" in flt, "Suche «Linde» filtert auf Tilia")
    page.fill("#q", "")
    page.dispatch_event("#q", "input")
    page.select_option("#genus-sel", "Ginkgo")
    page.wait_for_timeout(1200)
    flt = page.evaluate("JSON.stringify(window.baumjaeger.map.getFilter('trees'))")
    check("Ginkgo" in flt and page.locator("#genus-sel option").count() == n_genera + 1, "Dropdown «Baumart wählen» filtert auf Ginkgo")
    check(page.locator("#active-filter .chip").count() == 1, "Aktiver Filter als Chip")
    page.click("#active-filter .chip")
    page.wait_for_timeout(300)
    check(page.input_value("#genus-sel") == "", "Filter entfernt setzt Dropdown zurück")
    page.fill("#q", "Bundesplatz")
    try:
        page.wait_for_selector("#suggest li.place", timeout=8000)
        check(True, "Adresssuche (swisstopo) liefert Bundesplatz")
        page.locator("#suggest li.place").first.dispatch_event("mousedown")
        page.wait_for_timeout(2500)
    except Exception:
        check(False, "Adresssuche (swisstopo) liefert Bundesplatz")
    page.fill("#q", "")
    page.dispatch_event("#q", "input")
    page.wait_for_timeout(300)

    # Baum antippen -> Popup -> In den Pass
    page.evaluate("window.baumjaeger.map.jumpTo({ center: [7.4405, 46.9465], zoom: 17.5 })")
    page.wait_for_timeout(2500)
    t = visible_tree(page)
    check(t is not None, "Baum auf der Karte sichtbar")
    if t:
        page.mouse.click(t["x"], t["y"])
        page.wait_for_selector("#popup:not([hidden])")
        pop = page.locator("#popup").inner_text()
        check("Gleiche Gattung in Bern" in pop and "NR." in pop.upper(), "Popup mit Quartier, Nr. und Statistik")
        check("null" not in pop and "undefined" not in pop, "Kein «null»/«undefined» im Popup")
        check(page.evaluate(f"JSON.stringify(window.baumjaeger.map.getFilter('sel'))").find(str(t["id"])) >= 0, "Ausgewählter Baum gold markiert")
        page.click("#popup .pop-actions .btn.primary")
        page.wait_for_timeout(300)
        check("erjagt" in page.locator("#popup").inner_text(), "Baum in den Pass eingetragen")
        check(page.locator("#passcount").inner_text() == f"1/{n_genera}", "Kopfzeile zählt 1")
        page.wait_for_timeout(800)
        check(page.locator("#popup .pop-aerial .aerial img").count() >= 2 and "swisstopo" in page.locator("#popup .pop-aerial figcaption").inner_text(), "Luftbild in der Infokarte")
        shot(page, f"{name}-2-popup")
        page.click("#popup .pop-aerial button")
        page.wait_for_timeout(1200)
        check(page.evaluate("window.baumjaeger.map.getLayoutProperty('aerial','visibility')") == "visible" and page.evaluate("window.baumjaeger.map.getZoom()") > 18.5, "Luftbild antippen: Karte zeigt Luftbild nah am Baum")
        page.evaluate("import('/map.js').then(m => m.setAerial(false))")
        page.click("#popup .more")
        page.wait_for_timeout(1500)
        body = page.locator("#page").inner_text()
        check(page.locator("#page h1").count() == 1 and "Wusstest du?" in body and "Kurios im Kataster" in body and "So erkennst du ihn" not in body, "Steckbrief vom Baum aus geöffnet")
        check(page.locator("#page .aerial img").count() >= 4, "Luftbild im Steckbrief")
        shot(page, f"{name}-3-steckbrief-baum")

    # Luftbild-Umschalter und Standort
    go(page, "#/karte")
    page.click("#btn-aerial")
    page.wait_for_timeout(2500)
    check(page.evaluate("window.baumjaeger.map.getLayoutProperty('aerial','visibility')") == "visible", "Luftbild eingeschaltet")
    page.click("#btn-aerial")
    page.click("#btn-locate")
    page.wait_for_selector(".me", timeout=10000)
    check(page.locator(".me").count() == 1, "Standort-Marker angezeigt")

    # ---------- Steckbrief Ginkgo ----------
    go(page, "#/baumarten/ginkgo")
    page.wait_for_timeout(800)
    body = page.locator("#page").inner_text()
    check("Ginkgo" in body and "Nadelbaum" in body and "Vorzeigebaum" in body, "Steckbrief Ginkgo mit Kuriosität und Vorzeigebaum")
    check(page.locator("#page .photo img").count() >= 1 and "Wikimedia" in body, "Artfoto mit Bildnachweis")
    check("Blatt & Merkmale" in body and "Fächerförmig" in body, "Abschnitt «Blatt & Merkmale» mit Merkmal-Kacheln")
    check(page.locator("#page .leaf-photo img").count() == 1, "Blattfoto der Leitart")
    check(page.locator("#page .leaf-note").count() == 0, "Kein Leitart-Hinweis ohne Baum-Kontext")
    check(page.locator("#page .year .ytrack").count() >= 3 and page.locator("#page .year .yb").count() >= 3, "Zeitleiste «Durchs Jahr»")
    check(page.locator("#page .mtiles.four .mtile").count() == 4, "Kacheln Blüte/Frucht/Rinde/Wuchs")
    quiz = page.locator("#page .quiz")
    check(quiz.count() == 1 and quiz.locator(".chip").count() == 3, "Bestimmungs-Quiz mit drei Antworten")
    if quiz.count():
        src = quiz.locator("img").get_attribute("src")
        right = page.evaluate(f"Object.entries(window.baumjaeger.state.leafPhotos).find(([g, f]) => f.file === '{src}')[0]")
        quiz.locator(f".chip[data-g='{right}']").click()
        check("Richtig" in quiz.locator(".quiz-fb").inner_text() and quiz.locator(".chip.right").count() == 1, "Quiz: richtige Antwort erkannt")
        quiz.locator(".btn").click()
        check(quiz.locator(".chip:disabled").count() == 0, "Quiz: nächstes Blatt")
    shot(page, f"{name}-4-steckbrief-ginkgo")

    # ---------- Leitart-Hinweis: Bergahorn öffnet den Ahorn-Steckbrief ----------
    berg = page.evaluate("window.baumjaeger.kataster.trees.find(f => f.properties.a === 'Bergahorn')?.id")
    spitz = page.evaluate("window.baumjaeger.kataster.trees.find(f => f.properties.a === 'Spitzahorn')?.id")
    go(page, f"#/baum/{berg}")
    page.wait_for_timeout(800)
    note = page.locator("#page .leaf-note")
    check(note.count() == 1 and "Bergahorn" in note.inner_text() and "Spitzahorn" in note.inner_text(), "Leitart-Hinweis, wenn der Baum eine andere Art ist")
    check(page.locator("#page .confuse a").count() == 1 and "Platane" in page.locator("#page .confuse").inner_text(), "«Nicht verwechseln» verlinkt die Platane")
    shot(page, f"{name}-4b-steckbrief-bergahorn")
    go(page, f"#/baum/{spitz}")
    page.wait_for_timeout(800)
    check(page.locator("#page .leaf-note").count() == 0, "Kein Hinweis beim Spitzahorn")

    # ---------- Baumarten ----------
    go(page, "#/baumarten")
    check(page.locator(".species li").count() == n_genera, f"Baumarten-Raster zeigt {n_genera} Gattungen")
    page.fill("#ba-q", "eiche")
    page.wait_for_timeout(200)
    check(page.locator(".species li").count() >= 1 and "Eiche" in page.locator(".species").inner_text(), "Baumarten-Suche «eiche»")
    shot(page, f"{name}-5-baumarten")

    # ---------- Jagd: Mission Kleine Schanze komplett ----------
    go(page, "#/jagd")
    if mobile:
        page.click(".mission-card .btn.primary")
    page.locator(".mcard", has_text="Kleine Schanze").click()
    page.wait_for_timeout(1500)
    check(page.locator(".targets li").count() == 5, "Mission mit 4 Zielen und Geheimbaum")
    check("Geheimbaum" in page.locator(".targets").inner_text(), "Geheimbaum verborgen")
    page.locator(".mission-card .btn", has_text="Entfernungen").click() if page.locator(".mission-card .btn", has_text="Entfernungen").count() else None
    page.wait_for_timeout(800)
    check(re.search(r"ca\. [\d’]+ m", page.locator(".targets").inner_text()) is not None, "Entfernung zum ersten offenen Ziel")
    shot(page, f"{name}-6-jagd")
    ids = page.evaluate("""() => { const K = window.baumjaeger.kataster, m = window.baumjaeger.missionById('kleine-schanze');
        const d = (a, b) => Math.hypot((a[0]-b[0]) * Math.cos(b[1]*Math.PI/180) * 111320, (a[1]-b[1]) * 110540);
        return [...m.ziele, m.geheim].map(g => K.trees.find(f => f.properties.g === g && d(f.geometry.coordinates, m.mitte) <= m.radius).id); }""")
    for i, tid in enumerate(ids):
        go(page, f"#/karte/{tid}")
        page.wait_for_selector("#popup:not([hidden])")
        btn = page.locator("#popup .pop-actions .btn.primary")
        check("Mission" in btn.inner_text(), f"Ziel {i + 1}: «Für die Mission eintragen»")
        btn.click()
        page.wait_for_timeout(300)
    page.wait_for_selector("dialog#done[open]", timeout=5000)
    dlg = page.locator("dialog#done").inner_text()
    check("Mission geschafft" in dlg.title() or "MISSION GESCHAFFT" in dlg.upper(), "Dialog «Mission geschafft»")
    check("Blauglockenbaum" in dlg or "Paulownia" in dlg, "Geheimbaum im Dialog genannt")
    shot(page, f"{name}-7-geschafft")
    page.locator("dialog#done .btn.mint").click()
    page.wait_for_timeout(800)
    check("✓" in page.locator(".missions").inner_text() or "geschafft" in page.locator("#side").inner_text(), "Mission als geschafft markiert")

    # ---------- Pass, Beweisfoto ----------
    go(page, "#/pass")
    page.wait_for_timeout(800)
    head = page.locator(".pass-head").inner_text()
    check(f"von {n_genera}" in head, "Pass zeigt Fortschritt")
    check(page.locator(".pass-head .badges li:not(.locked)").count() >= 1, "Abzeichen der Mission vergeben")
    check("null" not in page.locator("#page").inner_text(), "Kein «null» im Pass")
    page.on("filechooser", lambda fc: fc.set_files(TEST_IMG))
    page.locator(".pass-card .btn", has_text="Foto").first.click()
    page.wait_for_timeout(1500)
    go(page, "#/karte")
    go(page, "#/pass")
    page.wait_for_timeout(800)
    check(page.locator(".pass-card img[src^='blob:']").count() == 1, "Beweisfoto gespeichert")
    page.reload()
    ready(page)
    page.wait_for_timeout(800)
    check(page.locator(".pass-card img[src^='blob:']").count() == 1, "Beweisfoto überlebt Neuladen")
    shot(page, f"{name}-8-pass")
    page.locator(".pass-card .btn.danger").first.click()
    page.wait_for_timeout(800)
    check(page.locator(".pass-card img[src^='blob:']").count() == 0, "Beweisfoto gelöscht")

    # ---------- Geschichten, Artikel, Arbeitsblatt ----------
    go(page, "#/geschichten")
    body = page.locator("#page").inner_text()
    check("Baum des Monats" in body.title() or "BAUM DES MONATS" in body.upper(), "Baum des Monats")
    check(re.search(f"{total // 1000}.{total % 1000:03d}", body) is not None, "Bern in Zahlen mit Gesamtzahl")
    shot(page, f"{name}-9-geschichten")
    go(page, "#/geschichten/aelteste-eiche")
    check("1820" in page.locator("#page").inner_text(), "Artikel älteste Eiche: 1820")
    go(page, "#/arbeitsblatt")
    check("Arbeitsblatt" in page.locator("#page h1").inner_text(), "Arbeitsblatt")

    # ---------- Pollen-Radar ----------
    go(page, "#/pollen")
    page.locator("#pollen-chips button", has_text="Birke").click()
    page.wait_for_timeout(800)
    side = page.locator("#side").inner_text()
    birken = page.evaluate("String(window.baumjaeger.kataster.count('Betula'))")
    check("Birken in Bern gesamt" in side and birken in side, f"Pollen: Birken {birken} in Bern")
    check("Dichte:" in side, "Pollen-Radar zeigt Dichte")
    page.locator("#pollen-chips button", has_text="Alle").click()
    side = page.locator("#radar").inner_text()
    check("Pollenbäume in der Nähe" in side and "Birken in der Nähe" in side, "Pollen: «Alle» zeigt alle Gattungen")
    check(page.locator("#pollen-chips button[aria-pressed=true]").inner_text() == "Alle", "Pollen: «Alle» gewählt")
    page.locator("#pollen-chips button", has_text="Birke").click()
    check(page.evaluate("window.baumjaeger.map.getPaintProperty('trees','circle-color')") == "#B8440F", "Pollen-Bäume orange")
    shot(page, f"{name}-10-pollen")

    if mobile:
        go(page, "#/mehr")
        # «Baum erkennen» erscheint nur, wenn der Server einen Pl@ntNet-Schlüssel hat.
        enabled = page.evaluate("fetch('/api/identify/status').then(r => r.json()).then(d => d.enabled)")
        want = 5 if enabled else 4
        check(page.locator(".more-list li").count() == want, f"Mehr-Seite mit {want} Einträgen")
        check(page.locator(".tabbar").is_visible(), "Tab-Leiste sichtbar")
    else:
        check(page.locator(".mainnav").is_visible(), "Hauptnavigation sichtbar")

    go(page, "#/ueber")
    check("Datenschutz" in page.locator("#page").inner_text(), "Über-Seite mit Datenschutz")

    check(not uploads, "Keine Uploads (nur GET): " + ", ".join(uploads[:3]))
    csp = [e for e in errors if "Content Security Policy" in e]
    check(not csp, "Keine CSP-Verletzungen: " + " | ".join(csp[:2]))
    other = [e for e in errors if e not in csp]
    check(not other, "Keine JS-Fehler: " + " | ".join(other[:3]))
    browser.close()


with sync_playwright() as pw:
    run(pw, "desktop", {"width": 1440, "height": 900}, False)
    run(pw, "mobile", {"width": 390, "height": 844}, True)

print("\nALLES OK" if not failures else f"\n{len(failures)} FEHLER")
sys.exit(1 if failures else 0)
