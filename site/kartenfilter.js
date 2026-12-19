// Kartenfilter: eine Beschreibung, welche Bäume die Karte zeigt, und zwei gleichbedeutende Formen davon:
// der MapLibre-Ausdruck für die Karte und eine Prüfung in JS für Zählen und Zoomen.
// Kein DOM: läuft auch in Node (tests/unit).

/**
 * Beschreibung (alle Teile optional, mehrere gelten zusammen):
 *   t         Typ (1 Nadelbaum, 2 Laubbaum, 3 Obstbaum)
 *   g         eine Gattung
 *   a         eine Art, wie die Stadt sie führt
 *   gattungen Liste von Gattungen (z. B. seltene Gattungen oder alle Pollen-Gattungen)
 * Gibt { expression, matches(f), empty } zurück; expression ist null, wenn nichts gefiltert wird.
 */
export function kartenfilter({ t = null, g = null, a = null, gattungen = null } = {}) {
  const parts = [], tests = [];
  if (gattungen) {
    const set = new Set(gattungen);
    parts.push(['in', ['get', 'g'], ['literal', [...set]]]);
    tests.push((p) => set.has(p.g));
  }
  if (t != null) { parts.push(['==', ['get', 't'], Number(t)]); tests.push((p) => p.t === Number(t)); }
  if (g) { parts.push(['==', ['get', 'g'], g]); tests.push((p) => p.g === g); }
  if (a) { parts.push(['==', ['get', 'a'], a]); tests.push((p) => p.a === a); }
  return {
    expression: parts.length === 0 ? null : parts.length === 1 ? parts[0] : ['all', ...parts],
    matches: (f) => tests.every((test) => test(f.properties)),
    empty: parts.length === 0,
  };
}
