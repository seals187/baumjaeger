// Ein kleiner Kataster für die Unit-Tests: ein paar Bäume rund um den Bundesplatz.
// Abstände: 0.0001° Breite ≈ 11 m, 0.0001° Länge ≈ 7.6 m (bei 46.95°).
export const CENTER = [7.4440, 46.9470];
const at = (dx, dy) => [CENTER[0] + dx, CENTER[1] + dy];
let id = 0;
const tree = (g, coords, props = {}) => ({ type: 'Feature', id: ++id, geometry: { type: 'Point', coordinates: coords }, properties: { g, n: 1000 + id, t: 2, y: 1990, q: 0, ...props } });

export const features = [
  tree('Tilia', at(0, 0), { a: 'Winterlinde', y: 1890 }),          // 1: Platzhalterjahr
  tree('Tilia', at(0.0002, 0), { a: 'Sommerlinde', y: 1950 }),     // 2: ~15 m östlich
  tree('Tilia', at(0, 0.0040), { y: 1920, q: 1 }),                 // 3: ~440 m nördlich
  tree('Acer', at(0, 0.0003), { a: 'Spitzahorn' }),                // 4: ~33 m nördlich
  tree('Acer', at(0, 0.0100)),                                     // 5: ~1.1 km nördlich
  tree('Pinus', at(-0.0004, 0), { t: 1 }),                         // 6: ~30 m westlich
  tree('Ginkgo', at(0, -0.0006), { t: 1 }),                        // 7: ~66 m südlich
  tree(null, at(0.00001, 0.00001), { t: 0 }),                      // 8: ohne Gattung, direkt neben 1
];

/** Mission rund um CENTER mit Radius 100 m. */
export const mission = { id: 'test', titel: 'Testplatz', abzeichen: 'Tester', ziele: ['Tilia', 'Acer'], geheim: 'Ginkgo', mitte: CENTER, radius: 100, weg: 'ca. 1 km' };
export const lockedMission = { ...mission, id: 'spaeter', ab: 3 };
