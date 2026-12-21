"""End-to-End-Test «Baum erkennen» gegen den Pl@ntNet-Ersatz (tests/fake_plantnet.py).

Stack mit Ersatz starten, dann im Playwright-Container (wie tests/e2e.py):
  docker compose -f docker-compose.yml -f docker-compose.test.yml up -d --no-build identify
  docker run --rm --add-host=host.docker.internal:host-gateway -v "$PWD:/w" -w /w \
    mcr.microsoft.com/playwright/python:v1.66.0-noble \
    sh -c "pip install -q --break-system-packages playwright==1.66.0 && python tests/e2e_identify.py [screenshot-ordner]"

Prüft u. a., dass das hochgeladene Foto keine EXIF-/GPS-Daten mehr enthält (Testbild mit GPS).
"""

import json
import re
import sys
import urllib.request

from playwright.sync_api import expect, sync_playwright

BASE = "http://localhost"
FAKE = "http://host.docker.internal:9009"
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
        "--host-resolver-rules=MAP localhost host.docker.internal"]
GPS_IMG = "tests/fixtures/leaf-gps.jpg"
failures = []


def check(cond, msg):
    print(("  ok   " if cond else "  FAIL ") + msg)
    if not cond:
        failures.append(msg)


def shot(page, name):
    if SHOTS:
        page.wait_for_timeout(800)
        page.screenshot(path=f"{SHOTS}/{name}.png", full_page=True)


def fake_last():
    with urllib.request.urlopen(FAKE + "/last", timeout=5) as r:
        return json.load(r)


def add_photo(page, organ_label):
    page.get_by_role("button", name=organ_label, exact=True).click()
    with page.expect_file_chooser() as fc:
        page.get_by_role("button", name="Galerie").click()
    fc.value.set_files(GPS_IMG)
    expect(page.locator(".id-shots img").last).to_be_visible()


def run(pw, name, viewport, mobile, scheme):
    print(f"\n== {name} ({scheme}) ==")
    browser = pw.chromium.launch(args=ARGS)
    ctx = browser.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile, locale="de-CH", color_scheme=scheme)
    page = ctx.new_page()
    errors, bodies, api_errors = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("response", lambda r: "/api/identify" in r.url and (bodies.append(r.url + r.text()), r.status >= 400 and api_errors.append(r.status)))
    page.goto(BASE + "/#/karte")
    page.wait_for_function("document.body.dataset.ready === '1' || document.querySelector('#map canvas')", timeout=60000)

    # Handy: runder Knopf auf der Karte; PC: nur der Knopf in der Kopfzeile
    fab = page.locator("#btn-identify" if mobile else "header .hdr-identify")
    expect(fab).to_be_visible()
    check(fab.get_attribute("aria-label") == "Baum fotografieren und erkennen", "Kameraknopf mit aria-label")
    if not mobile:
        expect(page.locator("#btn-identify")).to_be_hidden()
        check(True, "PC: kein schwebender Knopf auf der Karte")
    shot(page, f"{name}-1-knopf")

    # Einwilligung: Abbrechen, dann Einverstanden
    fab.click()
    dlg = page.locator("dialog.consent")
    expect(dlg).to_be_visible()
    check("Standortdaten werden vorher entfernt" in dlg.inner_text(), "Einwilligungstext")
    shot(page, f"{name}-2-einwilligung")
    dlg.get_by_role("button", name="Abbrechen").click()
    check("#/karte" in page.url and page.evaluate("localStorage.getItem('baumjaeger.plantnet.ok')") is None, "Abbrechen bleibt auf der Karte")
    fab.click()
    page.locator("dialog.consent").get_by_role("button", name="Einverstanden").click()
    expect(page.locator("#id-h")).to_have_text("Baum erkennen")
    check(page.url.endswith("#/erkennen"), "Kamera-Seite geöffnet")

    # Foto mit GPS hinzufügen, Erkennung
    add_photo(page, "Blatt")
    expect(page.get_by_role("button", name="Erkennen (1)")).to_be_enabled()
    shot(page, f"{name}-3-kamera")
    page.get_by_role("button", name="Erkennen (1)").click()
    page.wait_for_url(re.compile(r"#/erkennen/ergebnis$"))
    last = fake_last()
    check(last.get("images") == 1 and last.get("organs") == ["leaf"], "Pl@ntNet bekam 1 Bild mit Organ leaf")
    check(last.get("exif") is False and last.get("gps") is False, "Hochgeladenes Bild ohne EXIF/GPS")
    hits = page.locator(".id-hits > li")
    check(hits.count() == 3, "3 Treffer")
    top = page.locator(".id-hit.best")
    check("Spitzahorn" in top.inner_text() and "87 %" in top.inner_text() and "Acer platanoides" in top.inner_text(), "Bester Treffer: Spitzahorn 87 % mit Latein")
    check("Die Erkennung ist eine Schätzung." in page.locator(".id-note").inner_text(), "Hinweis «Schätzung»")
    check(page.locator(".id-note.warn").count() == 0, "Kein Unsicher-Hinweis bei 87 %")
    check(page.locator(".plantnet a[href='https://my.plantnet.org/']").count() == 1, "Quelle Pl@ntNet mit Link")
    shot(page, f"{name}-4-ergebnis")

    # Artporträt
    page.get_by_role("link", name="Artporträt öffnen").click()
    expect(page.locator("#id-name")).to_have_text("Spitzahorn")
    art = page.locator("article.identify").inner_text()
    check("Der Spitzahorn (Acer platanoides) ist ein Laubbaum" in art, "Wikipedia-Text (vom Server)")
    check("CC BY-SA 4.0" in art and "Weiterlesen auf Wikipedia" in art, "Lizenzhinweis und Weiterlesen")
    check("In Bern" in art and "Bäume" in art, "Bern-Bezug")
    check(page.locator(".id-bern a", has_text="Auf der Karte zeigen").count() == 1, "Auf der Karte zeigen")
    check(page.locator(".id-tile").count() >= 2, "Merkmal-Kacheln")
    shot(page, f"{name}-5-artportraet")
    page.get_by_role("button", name="+ In den Pass eintragen").click()
    expect(page.locator(".id-action .caught")).to_contain_text("Ahorn erjagt")
    check(page.evaluate("JSON.parse(localStorage.getItem('baumjaeger.pass.v1')).Acer.id") is None, "Pass-Eintrag ohne bestimmten Baum (kein Standort)")

    # Unsicher + Album (Olivenbaum ist nicht im Kataster)
    page.get_by_role("link", name="‹ Ergebnis").click()
    page.get_by_role("button", name="Neues Foto").click()
    expect(page.locator(".id-shots")).to_have_count(0)
    add_photo(page, "Blüte")
    page.get_by_role("button", name=re.compile(r"^Erkennen")).click()
    page.wait_for_url(re.compile(r"#/erkennen/ergebnis$"))
    check("Unsicher" in page.locator(".id-note.warn").inner_text(), "Unsicher-Hinweis unter 30 %")
    page.locator(".id-hits a", has_text="Olivenbaum").click()
    expect(page.locator("#id-name")).to_have_text("Olivenbaum")
    check("Nicht im Berner Kataster" in page.locator(".tags").inner_text(), "Olivenbaum nicht in Bern")
    check(page.locator(".id-wiki", has_text="Auf Wikipedia suchen").count() == 1, "Ohne Wikipedia-Text: Suchlink")
    page.get_by_role("button", name="+ In mein Album").click()
    expect(page.locator(".id-action .caught")).to_contain_text("In deinem Album")
    page.goto(BASE + "/#/pass")
    alb = page.locator("section.album")
    expect(alb).to_contain_text("Mein Album (1)")
    check(alb.locator("img").count() == 1 and "Olea europaea" in alb.inner_text(), "Album mit Foto und Name")
    check(page.locator(".pass-card", has_text="Ahorn").locator("img").count() == 1, "Erkennungsfoto als Beweisfoto im Pass")
    shot(page, f"{name}-6-pass-album")
    page.on("dialog", lambda d: d.accept())
    alb.get_by_role("button", name=re.compile("aus dem Album löschen")).click()
    expect(page.locator("section.album")).to_have_count(0)
    check(True, "Album-Eintrag gelöscht")

    # Kein Treffer
    page.goto(BASE + "/#/erkennen")
    for _ in range(page.locator(".id-del").count()):
        page.locator(".id-del").first.click()
    add_photo(page, "Rinde")
    page.get_by_role("button", name=re.compile(r"^Erkennen")).click()
    expect(page.locator(".id-status")).to_contain_text("Kein Baum erkannt")
    check(True, "Meldung bei keinem Treffer")

    # Widerruf
    page.goto(BASE + "/#/ueber")
    page.get_by_role("button", name="Einwilligung für Pl@ntNet widerrufen").click()
    check(page.evaluate("localStorage.getItem('baumjaeger.plantnet.ok')") is None, "Einwilligung widerrufen")
    page.goto(BASE + "/#/erkennen")
    expect(page.locator("dialog.consent")).to_be_visible()
    check(True, "Nach Widerruf wieder Einwilligung")
    page.locator("dialog.consent").get_by_role("button", name="Abbrechen").click()

    check(bodies and not any("test-key" in b or "api-key" in b for b in bodies), "Kein Schlüssel im Netzwerkverkehr des Browsers")
    check("test-key" not in page.content(), "Kein Schlüssel im Quelltext")
    # Gewollte Fehlerantworten der Erkennung (z. B. 404 «Kein Baum erkannt») meldet der Browser als Ladefehler.
    expected = {f"status of {s} " for s in api_errors}
    errors = [e for e in errors if not (e.startswith("Failed to load resource") and any(x in e for x in expected))]
    check(api_errors == [404], "Genau eine Fehlerantwort (Kein Treffer)")
    check(not errors, "Keine JS-/CSP-Fehler: " + " | ".join(errors[:3]))
    browser.close()


with sync_playwright() as pw:
    run(pw, "desktop", {"width": 1440, "height": 900}, False, "light")
    run(pw, "mobile", {"width": 390, "height": 844}, True, "dark")

print("\nALLES OK" if not failures else f"\n{len(failures)} FEHLER")
sys.exit(1 if failures else 0)
