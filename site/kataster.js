// Der Baumkataster im Browser: alle Bäume, nach Gattung indexiert, und die Fragen, die die Ansichten an ihn stellen.
// Kein DOM, kein globaler Zustand: läuft auch in Node (tests/unit).

export const PLACEHOLDER_YEAR = 1890; // Platzhalter der Stadt für «alt, Pflanzjahr unbekannt»
export const RARE_LIMIT = 30;

/** Abstand in Metern zwischen zwei [lon, lat] (genügt für Bern). */
export function dist([x1, y1], [x2, y2]) {
  const dx = (x1 - x2) * Math.cos((y2 * Math.PI) / 180) * 111320, dy = (y1 - y2) * 110540;
  return Math.hypot(dx, dy);
}

/** Liegt ein Baum in einem Kreisgebiet { mitte: [lon, lat], radius: m } (z. B. einer Mission)? */
export const inArea = (area, f) => dist(f.geometry.coordinates, area.mitte) <= area.radius;

/**
 * Baut den Kataster aus den GeoJSON-Features von trees.geojson.
 * Gattungen sind nach Anzahl Bäume sortiert, die häufigste zuerst.
 */
export function createKataster(features = []) {
  const byId = new Map(), byGenus = new Map();
  for (const f of features) {
    byId.set(f.id, f);
    const g = f.properties.g;
    if (!g) continue;
    if (!byGenus.has(g)) byGenus.set(g, []);
    byGenus.get(g).push(f);
  }
  const genera = [...byGenus].map(([g, list]) => [g, list.length]).sort((a, b) => b[1] - a[1]);
  const rare = genera.filter(([, n]) => n < RARE_LIMIT).map(([g]) => g);
  const rareSet = new Set(rare);
  const of = (g) => byGenus.get(g) || [];
  /** Bäume, die für eine Abfrage in Frage kommen: eine Gattung, mehrere, oder alle mit bekannter Gattung. */
  const pool = (gattung) => (gattung == null ? features.filter((f) => f.properties.g) : Array.isArray(gattung) ? gattung.flatMap(of) : of(gattung));

  return {
    /** Alle Bäume (nicht verändern). */
    trees: features,
    /** [[Gattung, Anzahl], …], häufigste zuerst. */
    genera,
    /** Seltene Gattungen (weniger als RARE_LIMIT Bäume). */
    rare,
    get: (id) => byId.get(id),
    has: (g) => byGenus.has(g),
    count: (g) => of(g).length,
    /** 1 = häufigste Gattung, 0 = nicht im Kataster. */
    rank: (g) => genera.findIndex(([x]) => x === g) + 1,
    isRare: (g) => rareSet.has(g),
    /** Alle Bäume einer Gattung. */
    of,

    /** Vorzeigebaum: der älteste Baum der Gattung mit echtem Pflanzjahr (nicht 1890), sonst irgendeiner. */
    showcase(g) {
      let best = null;
      for (const f of of(g)) {
        const y = f.properties.y;
        if (y && y !== PLACEHOLDER_YEAR && (!best || y < best.properties.y)) best = f;
      }
      return best || of(g)[0] || null;
    },

    /** Quartier (Index in meta.quartiere) mit den meisten Bäumen der Gattung: [q, Anzahl] oder null. */
    topQuartier(g) {
      const c = new Map();
      for (const f of of(g)) if (f.properties.q != null) c.set(f.properties.q, (c.get(f.properties.q) || 0) + 1);
      return [...c].sort((a, b) => b[1] - a[1])[0] || null;
    },

    /**
     * Nächster Baum zu pos.
     * gattung: eine Gattung, eine Liste oder weglassen (= alle Bäume mit bekannter Gattung).
     * within: höchstens so viele Meter entfernt. area: nur Bäume in diesem Gebiet.
     * Gibt { tree, d } (d in Metern) oder null.
     */
    nearest(pos, { gattung, within = Infinity, area = null } = {}) {
      let tree = null, d = Infinity;
      for (const f of pool(gattung)) {
        if (area && !inArea(area, f)) continue;
        const x = dist(f.geometry.coordinates, pos);
        if (x < d && x <= within) { tree = f; d = x; }
      }
      return tree ? { tree, d } : null;
    },

    /** Anzahl Bäume je Gattung höchstens radius Meter um pos: Map(Gattung → Anzahl), in der Reihenfolge von gattungen. */
    countNear(pos, radius, gattungen) {
      return new Map(gattungen.map((g) => [g, of(g).reduce((n, f) => n + (dist(f.geometry.coordinates, pos) <= radius), 0)]));
    },

    /** Mittelpunkt [lon, lat] der Bäume einer Gattung in einem Gebiet, oder null, wenn dort keiner steht. */
    centroid(g, area) {
      const ins = of(g).filter((f) => inArea(area, f));
      if (!ins.length) return null;
      return [0, 1].map((i) => ins.reduce((s, f) => s + f.geometry.coordinates[i], 0) / ins.length);
    },

    /** Alle Bäume in einem Gebiet. */
    inArea: (area) => features.filter((f) => inArea(area, f)),

    /** Alle Bäume, auf die ein Kartenfilter (kartenfilter.js) zutrifft. */
    matching: (filter) => (filter ? features.filter(filter.matches) : features),
  };
}
