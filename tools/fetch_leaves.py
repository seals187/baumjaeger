"""Holt einmalig pro Gattung ein frei lizenziertes Blattfoto der Leitart von Wikimedia Commons.

Quelle: Commons-Suche nach "<Leitart> leaf", bei Bedarf ueberschrieben durch OVERRIDES.
Lizenzregeln wie bei den Artfotos (fetch_photos.py).
Ergebnis: site/img/leaf/<gattung>.webp (max. 600 px breit) und site/data/blattfotos.json.

Aufruf (ohne lokales Python), im Projektordner:
  docker run --rm -v "$PWD:/w" -w /w python:3-alpine sh -c "pip install -q pillow && python tools/fetch_leaves.py"
Optionen: --force (alles neu holen), --only Acer,Tilia
  --kandidaten <ordner>: holt pro Gattung bis zu 6 Kandidaten und legt Übersichtsbilder (Kontaktbögen) ab,
  um passende Bilder für OVERRIDES auszuwählen. Schreibt nichts in site/.
  --nur-suche: Blatt-Kategorien überspringen, nur die Volltextsuche verwenden.
"""

import io
import json
import os
import re
import sys
import time

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_photos import ROOT, clean, commons_info, get, license_ok  # noqa: E402

import fetch_photos  # noqa: E402

MERKMALE = os.path.join(ROOT, "site", "data", "merkmale.json")
OUT_JSON = os.path.join(ROOT, "site", "data", "blattfotos.json")
IMG_DIR = os.path.join(ROOT, "site", "img", "leaf")
MAX_W = 600
fetch_photos.MAX_BYTES = 90_000

# Gattung -> Commons-Dateiname, wenn der erste Suchtreffer kein gutes Blattbild ist.
OVERRIDES = {
    'Abies': 'Christmas Tree Needles.png',
    'Acer': 'Acer platanoides 15-p.bot-a.platanoides-021.jpg',
    'Aesculus': 'Aesculus hippocastanum young leave.jpg',
    'Ailanthus': '20150414Ailanthus altissima2.jpg',
    'Albizia': '2010-08-21 Mount Auburn Cemetery 09.JPG',
    'Alnus': '(ms) Alnus glutinosa 2.jpg',
    'Amelanchier': '2014.03.29.-05-Mannheim Feudenheim Buergerpark-Kupfer-Felsenbirne-Blattoberseite.jpg',
    'Betula': 'Atlas roslin pl Brzoza brodawkowata 1394 6470.jpg',
    'Buxus': '2023-06-01 12 23 02 Boxwood new leaves and flower along Aquetong Lane in the Mountainview section of Ewing Township, Mercer County, New Jersey.jpg',
    'Calocedrus': 'Incense Cedar needles-750px.JPG',
    'Carpinus': '20170408Carpinus betulus (cropped).jpg',
    'Carya': '2022-05-21 13 50 29 A Shagbark Hickory sapling along Tranquility Court in the Franklin Farm section of Oak Hill, Fairfax County, Virginia.jpg',
    'Castanea': 'Kestane.jpg',
    'Catalpa': '(ms) Catalpa bignonioides 5.jpg',
    'Cedrus': 'Cedar needle branchlet, one.jpg',
    'Celtis': 'Celtis australis (1).JPG',
    'Cercidiphyllum': 'Cercidiphyllum japonicum 001.jpg',
    'Cercis': '2020-07-25 10 47 18 Eastern Redbud leaf in mid-summer along a walking path in the Franklin Farm section of Oak Hill, Fairfax County, Virginia.jpg',
    'Chamaecyparis': 'Starr-131202-2574-Chamaecyparis lawsoniana-leaves showing white xs-Waikamoi Flume Rd-Maui (25134910361).jpg',
    'Cladrastis': '20120609 UBCBG CladrastisKentukea Cutler P1240974.jpg',
    'Cornus': 'P1000344 Cornus controversa (Cornaceae) Leaf.JPG',
    'Corylus': 'TurkHazel.jpg',
    'Crataegus': '(ms) Crataegus laevigata 3.jpg',
    'Cryptomeria': 'Cryptomeria japonica-2-bsi-yercaud-salem-India.jpg',
    'Cydonia': 'Cydonia oblonga in Aude (4).jpg',
    'Davidia': 'Baden-Baden-Davidia involucrata-72-Taschentuchbaum-Blatt-2020-gje.jpg',
    'Elaeagnus': '20150504Elaeagnus angustifolia6.jpg',
    'Eucommia': 'Eucommia ulmoides Eukomia wiązolistna 2019-09-15 03.jpg',
    'Fagus': '20130530Hain Rotbuche.jpg',
    'Fraxinus': '20190428Fraxinus excelsior1.jpg',
    'Ginkgo': '2019-04-25 10 37 49 New leaves in spring on a Ginkgo along Tranquility Court in the Franklin Farm section of Oak Hill, Fairfax County, Virginia.jpg',
    'Gleditsia': '20120827Gleditsia triacanthos5.jpg',
    'Gymnocladus': 'Gymnocladus dioica Kłęk kanadyjski 2020-07-31 05.jpg',
    'Ilex': '20170123Ilex aquifolium2.jpg',
    'Juglans': '20160813Juglans regia2.jpg',
    'Juniperus': '2019-04-25 10 49 04 New needles in spring on an Eastern Red Cedar along Tranquility Court in the Franklin Farm section of Oak Hill, Fairfax County, Virginia.jpg',
    'Koelreuteria': 'Koelreuteria paniculata leaves.jpg',
    'Laburnum': "Laburnum x watereri 'Vossii' Złotokap Waterera 2019-06-09 03.jpg",
    'Larix': 'A Spring day (34831869540).jpg',
    'Liquidambar': '20120817Amberbaum Hockenheim4.jpg',
    'Liriodendron': '2012-06-20 16-14-39-feuille-Tulipier de Virginie.jpg',
    'Maclura': 'Maclura pomifera 007.JPG',
    'Magnolia': "Magnolia kobus 'Borealis' JPG1b.JPG",
    'Malus': 'Ruhland, Grenzstr. 3, Apfelbaum (Malus domestica), Blatt, 01.jpg',
    'Metasequoia': '20130910Metasequoia glyptostroboides4.jpg',
    'Morus': 'Biljne vrste u niškoj tvrđavi, Srbija, Niš (95).jpg',
    'Nothofagus': 'Nothofagus pumilio, leaves.jpg',
    'Nyssa': '2020-04-29 12 27 42 New leaves in spring on a Black Tupelo along Thompson Road in the Franklin Glen section of Chantilly, Fairfax County, Virginia.jpg',
    'Ostrya': 'Ostyra carpinifolia BotGardBln1105MaleInflorescencesLeavesFall.jpg',
    'Parrotia': 'IMG tree 010 parriota leaf spring.jpg',
    'Paulownia': 'PaulowniaTomentosaLeaf.jpg',
    'Phellodendron': '(ms) Phellodendron amurense 8.jpg',
    'Picea': 'Picea abies needles in Väsmestorp 2024-10-29 (0261).jpg',
    'Pinus': '20151215Pinus sylvestris2.jpg',
    'Platanus': 'Platanus × hispanica leaf Franciszkańskie Housing Estate Katowice Poland.jpg',
    'Populus': 'Populus nigra - juvenile leaves.JPG',
    'Prunus': 'Cherry leaf.jpg',
    'Pseudolarix': 'Golden-Larch Pseudolarix kaempferi Sprig 3008px.jpg',
    'Pseudotsuga': 'Needles 3483.jpg',
    'Pterocarya': 'Pterocarya fraxinifolia - Ботаничка градина Скопје 03.jpg',
    'Pyrus': 'Pear Leaf.jpg',
    'Quercus': 'Atlas roslin pl Dąb szypułkowy 2880 7714.jpg',
    'Rhus': '20200703Rhus typhina2.jpg',
    'Robinia': '20190704Robinia pseudoacacia2.jpg',
    'Salix': '20160721Salix alba1.jpg',
    'Sambucus': '20140211Sambucus nigra1.jpg',
    'Sciadopitys': 'Sciadopitys verticillata needles and cones, Seattle, USA.jpg',
    'Sequoia': '2015-11-21-11.09.27 ZS PMax Sequoia sempervirens-1 (22893340770).jpg',
    'Sequoiadendron': '2021-05-13 12 29 06 Giant Sequoia needles along Burlington County Route 541 (Mount Holly Road) in Burlington Township, Burlington County, New Jersey.jpg',
    'Sorbus': 'Früchte der Eberesche (Neuendettelsau) 20250711 124110.jpg',
    'Styphnolobium': 'Japanese pagoda tree (Styphnolobium Japonicum) in Athens on May 17, 2023.jpg',
    'Taxodium': '2025-06-04 14 03 06 Bald Cypress leaves and immature cones along the south shore of Trap Pond within Trap Pond State Park in Sussex County, Delaware.jpg',
    'Taxus': 'Taxus baccata in botanical garden of UKW Bydgoszcz (2).jpg',
    'Tetradium': 'TetradiumDaniellii.jpg',
    'Thuja': '2019-04-25 14 05 23 New needles in spring on an Emerald Green Eastern Arborvitae along Tranquility Court in the Franklin Farm section of Oak Hill, Fairfax County, Virginia.jpg',
    'Tilia': '20140508Tilia platyphyllos3.jpg',
    'Tsuga': 'Tsuga canadensis (needles).jpg',
    'Ulmus': '20140407Ulmus glabra2.jpg',
    'Xanthocyparis': 'Cupressus nootkatensis 5886.JPG',
    'Zelkova': 'Zelkova serrata leaf RHu.JPG',
    # nachgetragen (Commons-Suche war beim ersten Lauf überlastet)
    'Chitalpa': '× Chitalpa tashkentensis002.JPG',
    'Mespilus': 'Flowers and leaves of medlar (Mespilus germanica), Churchland Lane - geograph.org.uk - 7283675.jpg',
    'Sorbopyrus': 'Sorbopyrus irregularis in botanical garden of UKW Bydgoszcz (58).jpg',
    'Thujopsis': 'アスナロ(翌檜,羅漢柏(らかんはく))(Thujopsis dolabrata)-葉 (5844452391).jpg',
}

CONIFERS = {"Abies", "Calocedrus", "Cedrus", "Chamaecyparis", "Cryptomeria", "Juniperus", "Larix", "Metasequoia", "Picea", "Pinus", "Pseudolarix",
            "Pseudotsuga", "Sciadopitys", "Sequoia", "Sequoiadendron", "Taxodium", "Taxus", "Thuja", "Thujopsis", "Tsuga", "Xanthocyparis"}
LEAFY = re.compile(r"leaf|leaves|blatt|bl[äa]tter|foliage|needle|nadel|feuille|hoja|foglia", re.I)


def search_name(latin, keep_hybrid=False):
    """Name ohne Sorte; für die Volltextsuche auch ohne Hybridzeichen."""
    name = re.sub(r"'[^']*'", "", latin)
    if not keep_hybrid:
        name = name.replace("×", " ")
    return re.sub(r"\s+", " ", name).strip()


def api(params):
    """Commons-API; wiederholt, wenn der Suchdienst überlastet ist, und gibt sonst {} zurück."""
    for attempt in range(8):
        res = get("https://commons.wikimedia.org/w/api.php", {**params, "format": "json"})
        if "error" not in res:
            return res
        print(f"   {res['error'].get('code')}, warte")
        time.sleep(10 * (attempt + 1))
    return {}


INFO = {"prop": "imageinfo", "iiprop": "url|extmetadata|mime", "iiurlwidth": 220}
SKIP = re.compile(r"herbari|autumn|herbst|scan|fossil|disease|gall|miner|drawing|illustration|scar|narbe|bud|knospe|rust|mildew", re.I)


def files_with_info(res):
    out = []
    pages = sorted(res.get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 99))
    for p in pages:
        if not p.get("imageinfo") or SKIP.search(p["title"]):
            continue
        ii = p["imageinfo"][0]
        if ii.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
            continue
        lic = clean(ii.get("extmetadata", {}).get("LicenseShortName", {}).get("value", ""))
        if license_ok(lic):
            out.append({"file": p["title"].removeprefix("File:"), "thumb": ii.get("thumburl") or ii["url"], "leafy": bool(LEAFY.search(p["title"]))})
    return out


def leaf_categories(latin):
    """Unterkategorien wie «Acer platanoides (leaves)» der Art-Kategorie."""
    for name in dict.fromkeys([search_name(latin, keep_hybrid=True), search_name(latin)]):
        res = api({"action": "query", "list": "categorymembers", "cmtitle": f"Category:{name}", "cmtype": "subcat", "cmlimit": 200})
        subs = [c["title"] for c in res.get("query", {}).get("categorymembers", [])]
        cats = [c for c in subs if re.search(r"lea(f|ves)|foliage|needles", c, re.I) and not SKIP.search(c)]
        if cats:
            return cats
    return []


def candidates(latin, limit=6):
    """Zuerst Bilder aus Blatt-Kategorien der Art, dann aus der Volltextsuche."""
    out, seen = [], set()

    def add(items):
        for c in items:
            if c["file"] not in seen:
                seen.add(c["file"])
                out.append(c)

    for cat in ([] if "--nur-suche" in sys.argv else leaf_categories(latin)):
        add(files_with_info(api({"action": "query", "generator": "categorymembers", "gcmtitle": cat, "gcmtype": "file", "gcmlimit": 30, **INFO})))
        if len(out) >= limit:
            break
    word = "needles" if search_name(latin).split()[0] in CONIFERS else "leaf"
    for q in (f'"{search_name(latin)}" {word} filetype:bitmap', f'"{search_name(latin)}" leaves filetype:bitmap'):
        if len(out) >= limit:
            break
        found = files_with_info(api({"action": "query", "generator": "search", "gsrsearch": q, "gsrnamespace": 6, "gsrlimit": 20, **INFO}))
        found.sort(key=lambda c: not c["leafy"])  # Dateinamen mit "leaf" & Co. zuerst
        add(found)
        time.sleep(5)
    return out[:limit]


def contact_sheets(genera, folder):
    os.makedirs(folder, exist_ok=True)
    cell, label_w, per_sheet = 170, 190, 8
    rows, found = [], {}
    for genus, latin in genera:
        print(genus)
        try:
            cands = candidates(latin)
        except Exception as e:  # noqa: BLE001
            print(f"   Fehler: {e}")
            cands = []
        found[genus] = [c["file"] for c in cands]
        thumbs = []
        for c in cands:
            try:
                thumbs.append(Image.open(io.BytesIO(get(c["thumb"], raw=True))).convert("RGB"))
            except Exception as e:  # noqa: BLE001
                print(f"   Fehler: {e}")
                thumbs.append(None)
        rows.append((genus, latin, thumbs))
    for s in range(0, len(rows), per_sheet):
        chunk = rows[s:s + per_sheet]
        sheet = Image.new("RGB", (label_w + 6 * cell, len(chunk) * cell), "white")
        d = ImageDraw.Draw(sheet)
        for r, (genus, latin, thumbs) in enumerate(chunk):
            y = r * cell
            d.text((6, y + 8), genus, fill="black")
            d.text((6, y + 24), latin[:30], fill="gray")
            for i, t in enumerate(thumbs):
                x = label_w + i * cell
                d.text((x + 4, y + 2), str(i), fill="red")
                if t:
                    t.thumbnail((cell - 12, cell - 18))
                    sheet.paste(t, (x + 4, y + 14))
            d.line((0, y + cell - 1, sheet.width, y + cell - 1), fill="#ccc")
        sheet.save(os.path.join(folder, f"sheet_{s // per_sheet:02d}.jpg"), quality=80)
    with open(os.path.join(folder, "kandidaten.json"), "w", encoding="utf-8") as fh:
        json.dump(found, fh, ensure_ascii=False, indent=1)


def main():
    merkmale = {g: v for g, v in json.load(open(MERKMALE, encoding="utf-8")).items() if not g.startswith("_")}
    only = None
    if "--only" in sys.argv:
        only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    genera = [(g, v["leitart"][0]) for g, v in sorted(merkmale.items()) if not only or g in only]
    if "--kandidaten" in sys.argv:
        contact_sheets(genera, sys.argv[sys.argv.index("--kandidaten") + 1])
        return
    force = "--force" in sys.argv
    photos = json.load(open(OUT_JSON, encoding="utf-8")) if os.path.exists(OUT_JSON) else {}
    os.makedirs(IMG_DIR, exist_ok=True)
    for genus, latin in genera:
        if genus in photos and not force and not only:
            continue
        print(genus)
        try:
            fname = OVERRIDES.get(genus)
            if not fname:
                cands = candidates(latin, limit=1)
                fname = cands[0]["file"] if cands else None
            if not fname:
                print("   kein Blattfoto gefunden")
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
            rel = f"img/leaf/{genus.lower()}.webp"
            fetch_photos.save_webp(img, os.path.join(ROOT, "site", rel))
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
    print(f"{len(photos)} Blattfotos, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
