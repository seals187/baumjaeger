"""Baumjaeger sync: holt den Baumkataster der Stadt Bern und schreibt trees.geojson + meta.json.

Laeuft 1x beim Start und danach taeglich um SYNC_HOUR (Standard 04:00, Zeitzone aus TZ).
Nur Standardbibliothek. Schlaegt ein Abruf fehl, bleibt die alte trees.geojson erhalten.
"""

import json
import logging
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

QUERY_URL = "https://map.bern.ch/arcgis/rest/services/Geoportal/Baumkataster/MapServer/0/query"
# 32 Statistische Bezirke der Stadt Bern ("Quartiere" in der App)
DISTRICT_URL = "https://map.bern.ch/arcgis/rest/services/Geoportal/Statistische_Bezirke/MapServer/0/query"
DATA_DIR = os.environ.get("DATA_DIR", "/data")
SYNC_HOUR = int(os.environ.get("SYNC_HOUR", "4"))
CONTACT = os.environ.get("CONTACT_EMAIL", "").strip()
PAGE_SIZE = 1000
PAUSE_S = 1.0
RETRIES = 5
# Grobe Box um Bern: alles ausserhalb gilt als fehlerhafte Antwort.
BBOX = (7.25, 46.85, 7.60, 47.05)
FIELDS = "Objectid,Nummer,Gattung_beschrieb,Art_beschrieb,Typ,Pflanzjahr"

USER_AGENT = "Baumjaeger/1.0 (+https://github.com/seals187/baumjaeger" + (f"; {CONTACT}" if CONTACT else "") + ")"

log = logging.getLogger("sync")

# Bezeichnungen der Stadt, die keiner reinen Gattung entsprechen -> Gattung.
GENUS_FIX = {
    "Mirabelle": "Prunus",
    "Reineclaude": "Prunus",
    "Cydonya": "Cydonia",
    "Cladastris": "Cladrastis",
}


def normalize_genus(raw):
    """'Prunus Kultursorte' -> 'Prunus', 'Malus-Hybriden' -> 'Malus', 'x Sorbopyrus' -> 'Sorbopyrus'."""
    if not raw or not raw.strip():
        return None
    s = raw.strip()
    if s.lower().startswith("x "):
        s = s[2:].strip()
    m = re.match(r"[A-Za-z]+", s)  # erstes Wort ohne '-Hybriden', ',' usw.
    if not m:
        return None
    s = m.group(0)
    s = s[:1].upper() + s[1:].lower()
    return GENUS_FIX.get(s, s)


def get_json(params, base=QUERY_URL):
    url = base + "?" + urllib.parse.urlencode(params)
    delay = 2.0
    for attempt in range(1, RETRIES + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as resp:
                body = resp.read()
            data = json.loads(body)
            if isinstance(data, dict) and "error" in data:
                raise RuntimeError(f"ArcGIS-Fehler: {data['error']}")
            return data
        except (urllib.error.URLError, TimeoutError, ValueError, RuntimeError) as e:
            if attempt == RETRIES:
                raise
            log.warning("Versuch %d/%d fehlgeschlagen (%s), neuer Versuch in %.0fs", attempt, RETRIES, e, delay)
            time.sleep(delay)
            delay *= 2


def fetch():
    total = get_json({"where": "1=1", "returnCountOnly": "true", "f": "json"})["count"]
    log.info("Erwartet: %d Baeume", total)
    features = []
    offset = 0
    while offset < total:
        page = get_json({
            "where": "1=1",
            "outFields": FIELDS,
            "outSR": "4326",
            "orderByFields": "Objectid",
            "resultOffset": offset,
            "resultRecordCount": PAGE_SIZE,
            "returnGeometry": "true",
            "f": "geojson",
        })
        got = page.get("features", [])
        if not got:
            break
        features.extend(got)
        offset += len(got)
        log.info("  %d / %d", offset, total)
        time.sleep(PAUSE_S)
    return total, features


def fetch_districts():
    """[(name, [ring, ...]), ...] sortiert nach Bezirksnummer. Ringe als Listen von (lon, lat)."""
    data = get_json({"where": "1=1", "outFields": "Nummer,Name", "outSR": "4326", "f": "geojson"}, DISTRICT_URL)
    out = []
    for f in sorted(data["features"], key=lambda f: f["properties"]["Nummer"]):
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        out.append((f["properties"]["Name"], [ring for poly in polys for ring in poly]))
    if len(out) < 20:
        raise ValueError(f"Nur {len(out)} Bezirke erhalten")
    return out


def _in_rings(x, y, rings):
    """Gerade-Ungerade-Regel über alle Ringe (Löcher werden dadurch korrekt ausgeschlossen)."""
    inside = False
    for ring in rings:
        j = len(ring) - 1
        for i in range(len(ring)):
            xi, yi = ring[i][0], ring[i][1]
            xj, yj = ring[j][0], ring[j][1]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                inside = not inside
            j = i
    return inside


def assign_districts(feats, districts):
    boxes = []
    for _, rings in districts:
        xs = [p[0] for r in rings for p in r]
        ys = [p[1] for r in rings for p in r]
        boxes.append((min(xs), min(ys), max(xs), max(ys)))
    missing = 0
    for f in feats:
        x, y = f["geometry"]["coordinates"]
        for i, ((_, rings), b) in enumerate(zip(districts, boxes)):
            if b[0] <= x <= b[2] and b[1] <= y <= b[3] and _in_rings(x, y, rings):
                f["properties"]["q"] = i
                break
        else:
            missing += 1
    return missing


def compact(features):
    out = []
    seen = set()
    for f in features:
        p = f.get("properties") or {}
        geom = f.get("geometry") or {}
        coords = geom.get("coordinates")
        oid = p.get("Objectid")
        if not coords or oid is None or oid in seen:
            raise ValueError(f"Unvollstaendiger oder doppelter Datensatz: {oid}")
        seen.add(oid)
        lon, lat = round(coords[0], 6), round(coords[1], 6)
        if not (BBOX[0] <= lon <= BBOX[2] and BBOX[1] <= lat <= BBOX[3]):
            raise ValueError(f"Koordinate ausserhalb Bern: {oid} {lon},{lat}")
        props = {"n": p.get("Nummer"), "t": p.get("Typ") if p.get("Typ") in (1, 2, 3) else 0}
        g = normalize_genus(p.get("Gattung_beschrieb"))
        if g:
            props["g"] = g
        a = (p.get("Art_beschrieb") or "").strip()
        if a:
            props["a"] = a
        if p.get("Pflanzjahr"):
            props["y"] = p["Pflanzjahr"]
        out.append({"type": "Feature", "id": oid, "geometry": {"type": "Point", "coordinates": [lon, lat]}, "properties": props})
    return out


def write_atomic(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, path)


def run_once():
    started = time.time()
    total, raw = fetch()
    if len(raw) != total:
        raise ValueError(f"Anzahl stimmt nicht: {len(raw)} statt {total}")
    feats = compact(raw)
    quartiere = []
    try:
        districts = fetch_districts()
        missing = assign_districts(feats, districts)
        quartiere = [name for name, _ in districts]
        log.info("Quartiere zugeordnet, %d Baeume ausserhalb aller Bezirke", missing)
    except Exception:  # Quartiere sind nett, aber nicht noetig
        log.exception("Quartiere konnten nicht zugeordnet werden")
    os.makedirs(DATA_DIR, exist_ok=True)
    write_atomic(os.path.join(DATA_DIR, "trees.geojson"), {"type": "FeatureCollection", "features": feats})
    meta = {
        "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "count": len(feats),
        "source": "Stadt Bern, Baumkataster (map.bern.ch)",
        "quartiere": quartiere,  # Index = Property "q" in trees.geojson
    }
    write_atomic(os.path.join(DATA_DIR, "meta.json"), meta)
    genera = sorted({f["properties"]["g"] for f in feats if "g" in f["properties"]})
    log.info("Fertig: %d Baeume, %d Gattungen, %.0fs", len(feats), len(genera), time.time() - started)
    return True


def seconds_until_next_run(now=None):
    now = now or datetime.now()
    nxt = now.replace(hour=SYNC_HOUR, minute=0, second=0, microsecond=0)
    if nxt <= now:
        nxt += timedelta(days=1)
    return (nxt - now).total_seconds()


def safe_run():
    try:
        return run_once()
    except Exception:  # alte Datei bleibt bestehen
        log.exception("Abruf fehlgeschlagen, bestehende trees.geojson bleibt erhalten")
        return False


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", stream=sys.stdout)
    if not CONTACT:
        log.warning("CONTACT_EMAIL ist nicht gesetzt, User-Agent ohne Kontakt")
    if "--once" in sys.argv:
        sys.exit(0 if safe_run() else 1)
    ok = safe_run()
    if not ok:
        # Beim Start ohne Daten: nach 15 Minuten erneut versuchen statt bis 04:00 zu warten.
        while not ok and not os.path.exists(os.path.join(DATA_DIR, "trees.geojson")):
            time.sleep(900)
            ok = safe_run()
    while True:
        wait = seconds_until_next_run()
        log.info("Naechster Abruf in %.1f h", wait / 3600)
        time.sleep(wait)
        safe_run()


if __name__ == "__main__":
    main()
