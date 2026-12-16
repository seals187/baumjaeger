"""Holt einmalig pro Gattung ein frei lizenziertes Artfoto von Wikimedia Commons.

Quelle: Wikidata P18 (Bild) des Gattungs-Taxons, bei Bedarf ueberschrieben durch OVERRIDES.
Nur CC0, CC BY, CC BY-SA und Public Domain; NC/ND werden verworfen.
Ergebnis: site/img/species/<gattung>.webp (max. 800 px breit) und site/data/photos.json.

Aufruf (ohne lokales Python), im Projektordner:
  docker run --rm -v "$PWD:/w" -w /w python:3-alpine sh -c "pip install -q pillow && python tools/fetch_photos.py"
Optionen: --force (alles neu holen), --only Acer,Tilia
"""

import html
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAMES = os.path.join(ROOT, "site", "data", "names.json")
OUT_JSON = os.path.join(ROOT, "site", "data", "photos.json")
IMG_DIR = os.path.join(ROOT, "site", "img", "species")
UA = "Baumjaeger-tools/1.0 (https://github.com/seals187/baumjaeger)"
MAX_W = 800
WEBP_Q = 50
MAX_BYTES = 140_000  # pro Bild; detailreiche Fotos werden stärker komprimiert (alle zusammen < 8 MB)

# Gattung -> Commons-Dateiname, wenn Wikidata P18 fehlt oder ungeeignet ist (Detail, Herbarbeleg ...).
OVERRIDES = {}

ALLOWED = re.compile(r"^(cc0|cc[ -]by(-sa)?([ -][0-9.]+.*)?|public domain|pd\b.*)", re.I)
FORBIDDEN = re.compile(r"\b(nc|nd)\b", re.I)


def get(url, params=None, raw=False):
    if params:
        url += "?" + urllib.parse.urlencode(params)
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            time.sleep(0.4)
            return data if raw else json.loads(data)
        except Exception as e:  # noqa: BLE001
            if attempt == 3:
                raise
            print(f"   Wiederholung ({e})")
            time.sleep(3 * (attempt + 1))


def wikidata_image(genus):
    q = f"haswbstatement:P225={genus} haswbstatement:P105=Q34740"
    res = get("https://www.wikidata.org/w/api.php", {"action": "query", "list": "search", "srsearch": q, "format": "json", "srlimit": 10})
    ids = [h["title"] for h in res["query"]["search"]]
    if not ids:
        return None
    ents = get("https://www.wikidata.org/w/api.php", {"action": "wbgetentities", "ids": "|".join(ids), "props": "claims", "format": "json"})["entities"]
    for qid in ids:
        claims = ents[qid].get("claims", {})
        is_plant = "P961" in claims or "P5037" in claims  # IPNI / Plants of the World
        if is_plant and "P18" in claims:
            return claims["P18"][0]["mainsnak"]["datavalue"]["value"]
    return None


def clean(text, limit=140):
    text = html.unescape(re.sub(r"<[^>]+>", "", text or ""))
    text = re.sub(r"\s+", " ", text).strip()
    return text[:limit]


def commons_info(filename):
    title = "File:" + filename.removeprefix("File:")
    res = get("https://commons.wikimedia.org/w/api.php", {
        "action": "query", "titles": title, "prop": "imageinfo", "format": "json",
        "iiprop": "url|extmetadata", "iiurlwidth": 960,
    })
    page = next(iter(res["query"]["pages"].values()))
    ii = page["imageinfo"][0]
    meta = ii.get("extmetadata", {})
    lic = clean(meta.get("LicenseShortName", {}).get("value", ""))
    return {
        "thumb": ii.get("thumburl") or ii["url"],
        "source": ii["descriptionurl"],
        "author": clean(meta.get("Artist", {}).get("value", "")) or "unbekannt",
        "license": lic,
        "licenseUrl": meta.get("LicenseUrl", {}).get("value", ""),
    }


def save_webp(img, path):
    for q in (WEBP_Q, 42, 35, 28):
        buf = io.BytesIO()
        img.save(buf, "WEBP", quality=q, method=6)
        if buf.tell() <= MAX_BYTES:
            break
    with open(path, "wb") as fh:
        fh.write(buf.getvalue())


def recompress():
    """Bestehende Bilder über MAX_BYTES nachträglich verkleinern (ohne neuen Download)."""
    for f in sorted(os.listdir(IMG_DIR)):
        p = os.path.join(IMG_DIR, f)
        if os.path.getsize(p) > MAX_BYTES:
            save_webp(Image.open(p).convert("RGB"), p)
            print(f"{f}: {os.path.getsize(p) // 1000} KB")


def license_ok(lic):
    return bool(ALLOWED.match(lic)) and not FORBIDDEN.search(lic)


def main():
    if "--recompress" in sys.argv:
        recompress()
        return
    force = "--force" in sys.argv
    only = None
    if "--only" in sys.argv:
        only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    names = json.load(open(NAMES, encoding="utf-8"))
    photos = json.load(open(OUT_JSON, encoding="utf-8")) if os.path.exists(OUT_JSON) else {}
    os.makedirs(IMG_DIR, exist_ok=True)
    for genus in sorted(names):
        if only and genus not in only:
            continue
        if genus in photos and not force and not only:
            continue
        print(genus)
        try:
            fname = OVERRIDES.get(genus) or wikidata_image(genus)
            if not fname:
                print("   kein Bild auf Wikidata")
                photos.pop(genus, None)
                continue
            info = commons_info(fname)
            if not license_ok(info["license"]):
                print(f"   Lizenz nicht erlaubt: {info['license']!r}")
                photos.pop(genus, None)
                continue
            img = Image.open(io.BytesIO(get(info["thumb"], raw=True))).convert("RGB")
            if img.width > MAX_W:
                img = img.resize((MAX_W, round(img.height * MAX_W / img.width)), Image.LANCZOS)
            rel = f"img/species/{genus.lower()}.webp"
            save_webp(img, os.path.join(ROOT, "site", rel))
            photos[genus] = {
                "file": rel, "w": img.width, "h": img.height,
                "author": info["author"], "license": info["license"],
                "licenseUrl": info["licenseUrl"], "source": info["source"],
            }
            print(f"   ok: {info['license']} / {info['author'][:50]}")
        except Exception as e:  # noqa: BLE001
            print(f"   Fehler: {e}")
    with open(OUT_JSON, "w", encoding="utf-8") as fh:
        json.dump(dict(sorted(photos.items())), fh, ensure_ascii=False, indent=1)
    total = sum(os.path.getsize(os.path.join(IMG_DIR, f)) for f in os.listdir(IMG_DIR))
    print(f"{len(photos)} Fotos, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
