"""End-to-End-Test für Baumjäger (Desktop und Handy-Breite 390 px).

Läuft im Playwright-Container gegen die lokal gestartete App (Port 80 auf dem Host).
Im Browser wird "localhost" auf den Docker-Host umgeleitet, damit http://localhost
ein sicherer Kontext ist (nötig für Geolocation), wie beim echten lokalen Aufruf:
  docker run --rm --add-host=host.docker.internal:host-gateway -v "$PWD:/w" -w /w \
    mcr.microsoft.com/playwright/python:v1.66.0-noble python tests/e2e.py [screenshot-ordner]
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


def expected_count(page):
    return page.evaluate("fetch('/data/meta.json').then(r => r.json()).then(m => m.count)")


def visible_tree_point(page):
    return page.evaluate("""() => {
      const m = window.baumjaeger.map; const c = m.getCanvas().getBoundingClientRect();
      const fs = m.queryRenderedFeatures({ layers: ['trees'] }).filter(f => f.properties.g);
      for (const f of fs) {
        const p = m.project(f.geometry.coordinates);
        const x = c.left + p.x, y = c.top + p.y;
        if (x > c.left + 80 && x < c.right - 80 && y > c.top + 80 && y < c.bottom - 120) return { x, y, g: f.properties.g };
      }
      return null; }""")


def run(pw, name, viewport, mobile):
    print(f"\n== {name} ({viewport['width']}x{viewport['height']})")
    browser = pw.chromium.launch(args=ARGS)
    ctx = browser.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile, locale="de-CH",
                              geolocation={"latitude": 46.9480, "longitude": 7.4440}, permissions=["geolocation"])
    page = ctx.new_page()
    errors, uploads, sizes = [], [], {}
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("pageerror", lambda e: errors.append(str(e)))

    def on_request(req):
        sizes[req.url] = 1
        if req.method not in ("GET", "HEAD"):
            uploads.append(f"{req.method} {req.url}")
    page.on("request", on_request)

    page.goto(BASE + "/")
    page.wait_for_selector("body[data-ready='1']", state="attached", timeout=60000)
    page.wait_for_timeout(1500)
    total = expected_count(page)

    # Übertragene Bytes (komprimiert) aller Dateien vom eigenen Server; Kacheln von geo.admin.ch zählen nicht.
    own = page.evaluate("""() => performance.getEntriesByType('navigation').concat(performance.getEntriesByType('resource'))
        .filter(e => e.name.startsWith(location.origin)).reduce((s, e) => s + (e.transferSize || e.encodedBodySize), 0)""")
    check(own < 1_000_000, f"Erster Aufruf ohne Kartenkacheln: {own / 1024:.0f} KB < 1 MB")
    check(page.evaluate("window.baumjaeger.state.trees.length") == total, f"Alle {total} Bäume geladen")
    if not mobile:
        check(num(page.locator("#h-map").inner_text()) == total, "Statistik zeigt Gesamtzahl")
        check(page.locator("#stats .bars li").count() >= 10, "Häufigste Gattungen angezeigt")

    attrib = page.locator(".attrib")
    box = attrib.bounding_box()
    on_top = page.evaluate("([x,y]) => !!document.elementFromPoint(x,y)?.closest('.attrib')", [box["x"] + 5, box["y"] + box["height"] / 2])
    check("swisstopo" in attrib.inner_text() and "Stadt Bern" in attrib.inner_text() and on_top, "Attribution sichtbar")

    # Filter
    page.get_by_role("button", name="Nadelbäume").click()
    expect(page.locator("#status")).to_contain_text("Bäume")
    n = num(page.locator("#status").inner_text())
    check(n == page.evaluate("window.baumjaeger.state.trees.filter(f=>f.properties.t===1).length"), f"Filter Nadelbäume: {n}")
    page.get_by_role("button", name="Alle", exact=True).click()

    # Suche
    page.fill("#q", "Linde")
    page.wait_for_selector("#suggest li")
    page.keyboard.press("Enter")
    expect(page.locator("#status")).to_contain_text("Linde")
    lin = page.evaluate("window.baumjaeger.state.trees.filter(f=>f.properties.g==='Tilia').length")
    check(num(page.locator("#status").inner_text().split(":")[0]) == lin, f"Suche Linde: {lin} Treffer")
    page.wait_for_timeout(1500)
    page.locator("#active-filter button").click()
    page.fill("#q", "")

    # Infokarte + Pass
    page.evaluate("window.baumjaeger.map.jumpTo({center:[7.4440,46.9480], zoom:17})")
    page.wait_for_timeout(2500)
    pt = visible_tree_point(page)
    check(pt is not None, "Baum auf der Karte sichtbar")
    if pt:
        page.mouse.click(pt["x"], pt["y"])
        info = page.locator("#info")
        expect(info).to_be_visible()
        check("Gleiche Gattung in Bern" in info.inner_text(), f"Infokarte offen ({pt['g']})")
        check(info.locator(".aerial img").count() == 9, "Luftbild-Ausschnitt in der Infokarte")
        if info.locator(".photo img").count():
            info.locator(".photo img").first.scroll_into_view_if_needed()
            page.wait_for_timeout(800)
            check(page.evaluate("document.querySelector('#info .photo img').naturalWidth > 0"), "Artfoto geladen")
            check("Wikimedia Commons" in info.locator("figcaption").inner_text(), "Bildnachweis unter dem Artfoto")
        if SHOTS:
            page.screenshot(path=f"{SHOTS}/{name}-info.png")
        info.get_by_role("button", name="In den Pass eintragen").click()
        expect(info.locator(".caught")).to_be_visible()
        with page.expect_file_chooser() as fc:
            info.get_by_role("button", name=re.compile("Beweisfoto")).click()
        fc.value.set_files(TEST_IMG)
        expect(page.locator(".toast")).to_contain_text("gespeichert")
        page.keyboard.press("Escape")

    page.locator(".tabs button[data-tab='pass']").click()
    expect(page.locator("#pass")).to_contain_text("Du hast 1 von")
    check(page.locator("#pass img[alt^='Dein Beweisfoto']").count() == 1, "Beweisfoto im Pass")
    check("null" not in page.locator("#pass").inner_text(), "Kein \"null\" im Pass")
    page.reload()
    page.wait_for_selector("body[data-ready='1']", state='attached', timeout=60000)
    page.locator(".tabs button[data-tab='pass']").click()
    page.wait_for_timeout(500)
    check(page.locator("#pass img[alt^='Dein Beweisfoto']").count() == 1, "Beweisfoto nach Neuladen noch da")
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/{name}-pass.png")
    page.get_by_role("button", name=re.compile("Beweisfoto .* löschen")).click()
    page.wait_for_timeout(500)
    check(page.locator("#pass img[alt^='Dein Beweisfoto']").count() == 0, "Beweisfoto gelöscht")

    # Pollen
    page.locator(".tabs button[data-tab='pollen']").click()
    check(page.get_by_text("Zeigt Standorte städtischer Bäume, keine gemessene Pollenbelastung.").is_visible(), "Pollen-Hinweis sichtbar")
    page.locator("#pollen button", has_text="Birke").click()
    birch = page.evaluate("window.baumjaeger.state.trees.filter(f=>f.properties.g==='Betula').length")
    expect(page.locator("#status")).to_contain_text("Birke")
    check(num(page.locator("#status").inner_text().split(":")[0]) == birch, f"Pollen Birke: {birch}")
    check(page.evaluate("window.baumjaeger.map.getLayoutProperty('pollen-heat','visibility')") == "visible", "Pollen-Heatmap aktiv")
    if SHOTS:
        page.wait_for_timeout(1500)
        page.screenshot(path=f"{SHOTS}/{name}-pollen.png")

    # Obst
    page.locator(".tabs button[data-tab='obst']").click()
    expect(page.locator("#obst")).to_contain_text("Obstbäume")
    check(page.evaluate("window.baumjaeger.state.type") == "3", "Obst-Tab filtert Obstbäume")

    # Luftbild + Standort
    page.locator(".tabs button[data-tab='map']").click()
    if mobile:
        page.locator(".tabs button[data-tab='map']").click()  # Sheet schliessen
        page.locator(".tabs button[data-tab='map']").click()
    page.click("#btn-aerial")
    page.wait_for_timeout(2500)
    check(any("wmts.geo.admin.ch" in u for u in sizes), "Luftbild-Kacheln geladen")
    check(page.get_attribute("#btn-aerial", "aria-pressed") == "true", "Umschalter Luftbild aktiv")
    page.click("#btn-locate")
    page.wait_for_timeout(1500)
    check(page.locator(".me").count() == 1, "Mein Standort angezeigt")
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/{name}-aerial.png")
    page.click("#btn-aerial")

    check(not uploads, f"Kein Upload (Nicht-GET-Requests: {uploads})")
    csp = [e for e in errors if "Content Security Policy" in e or "Refused" in e]
    check(not csp, f"Keine CSP-Verstösse {csp[:2]}")
    check(not errors, f"Keine JS-Fehler {errors[:3]}")
    ctx.close()
    browser.close()


with sync_playwright() as pw:
    run(pw, "desktop", {"width": 1280, "height": 800}, False)
    run(pw, "mobile", {"width": 390, "height": 844}, True)

print(f"\n{'ALLES OK' if not failures else f'{len(failures)} FEHLER'}")
sys.exit(1 if failures else 0)
