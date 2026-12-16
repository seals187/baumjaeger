"""Prüft site/data/missions.json gegen die aktuellen Baumdaten.

Jedes Ziel und jeder Geheimbaum muss mindestens einmal im Missionsgebiet vorkommen,
der Geheimbaum muss eine seltene Gattung sein (< 30 Bäume in Bern).
  python tools/check_missions.py http://localhost/data/trees.geojson
"""

import json
import math
import os
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1] if len(sys.argv) > 1 else "http://localhost/data/trees.geojson"
with urllib.request.urlopen(src) as r:
    trees = json.load(r)["features"]
missions = json.load(open(os.path.join(ROOT, "site", "data", "missions.json"), encoding="utf-8"))["missions"]
total = {}
for f in trees:
    g = f["properties"].get("g")
    total[g] = total.get(g, 0) + 1


def dist(a, b):
    dx = (a[0] - b[0]) * math.cos(math.radians(b[1])) * 111320
    dy = (a[1] - b[1]) * 110540
    return math.hypot(dx, dy)


ok = True
for m in missions:
    inside = [f["properties"].get("g") for f in trees if dist(f["geometry"]["coordinates"], m["mitte"]) <= m["radius"]]
    for g in m["ziele"] + [m["geheim"]]:
        n = inside.count(g)
        good = n > 0 and (g != m["geheim"] or total.get(g, 0) < 30)
        ok &= good
        print(f"{'ok  ' if good else 'FAIL'} {m['id']}: {g} {n} im Gebiet, {total.get(g, 0)} in Bern")
sys.exit(0 if ok else 1)
