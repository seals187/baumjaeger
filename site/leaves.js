// Einfache Blattformen als SVG (viewBox 0 0 48 48), je Gattung. Nur zur Orientierung, nicht botanisch exakt.
const STEM = 'M24 46V30';
const SHAPES = {
  // handförmig gelappt (Ahorn, Platane, Amberbaum)
  hand: 'M24 30 18 34 19 28 10 30 13 24 4 20 12 18 9 10 17 13 19 5 24 11 29 5 31 13 39 10 36 18 44 20 35 24 38 30 29 28 30 34Z',
  // herzförmig (Linde, Blauglockenbaum, Trompetenbaum, Judasbaum)
  herz: 'M24 28C20 32 8 32 7 23 6 14 16 8 24 4c8 4 18 10 17 19-1 9-13 9-17 5Z',
  // fächerförmig, zweilappig (Ginkgo)
  faecher: 'M24 30 8 10c5-4 10-6 15-6v8l1 2 1-2V4c5 0 10 2 15 6Z',
  // gefingert (Rosskastanie)
  finger: 'M24 30 8 22c-3-3-2-8 3-8l13 16Zm0 0L10 10c0-5 5-7 9-4l5 24Zm0 0 1-26c4-3 9-1 9 4L24 30Zm0 0 13-16c5 0 6 5 3 8Z',
  // gefiedert (Esche, Robinie, Eberesche, Nussbaum, Schnurbaum)
  fieder: 'M24 30V4m0 4c-4-2-8-1-9 1 3 2 6 2 9 1Zm0 0c4-2 8-1 9 1-3 2-6 2-9 1Zm0 7c-4-2-8-1-9 1 3 2 6 2 9 1Zm0 0c4-2 8-1 9 1-3 2-6 2-9 1Zm0 7c-4-2-8-1-9 1 3 2 6 2 9 1Zm0 0c4-2 8-1 9 1-3 2-6 2-9 1Zm0-18c-2-2-2-5 0-7 2 2 2 5 0 7Z',
  // gebuchtet (Eiche)
  eiche: 'M24 30c3 0 4-2 3-4 4 1 5-3 2-4 5 0 5-5 1-6 5-1 4-6 0-6 2-4-2-7-6-7s-8 3-6 7c-4 0-5 5 0 6-4 1-4 6 1 6-3 1-2 5 2 4-1 2 0 4 3 4Z',
  // eiförmig, gesägt (Hainbuche, Birke, Kirsche, Ulme, Buche, Apfel, Hasel)
  oval: 'M24 30C14 28 10 20 12 14s8-9 12-11c4 2 10 5 12 11s-2 14-12 16Z',
  // Tulpenbaum: abgeschnittene Spitze
  tulpe: 'M24 30c-7 0-15-2-17-8l6-3-4-7 8 1 1-7 6 3 6-3 1 7 8-1-4 7 6 3c-2 6-10 8-17 8Z',
  // Nadeln (Kiefer, Fichte, Lärche, Eibe, Tanne)
  nadel: 'M24 30V6M24 12l-9-6m9 10-11-4m11 10-12-2m12 8-10 2M24 12l9-6m-9 10 11-4m-11 10 12-2m-12 8 10 2',
};
const BY_GENUS = {
  Acer: 'hand', Platanus: 'hand', Liquidambar: 'hand',
  Tilia: 'herz', Paulownia: 'herz', Catalpa: 'herz', Cercis: 'herz', Cercidiphyllum: 'herz',
  Ginkgo: 'faecher', Aesculus: 'finger',
  Fraxinus: 'fieder', Robinia: 'fieder', Sorbus: 'fieder', Juglans: 'fieder', Styphnolobium: 'fieder', Gleditsia: 'fieder', Sambucus: 'fieder',
  Quercus: 'eiche', Liriodendron: 'tulpe',
  Carpinus: 'oval', Betula: 'oval', Prunus: 'oval', Ulmus: 'oval', Fagus: 'oval', Malus: 'oval', Corylus: 'oval', Pyrus: 'oval', Alnus: 'oval', Zelkova: 'oval',
  Pinus: 'nadel', Picea: 'nadel', Larix: 'nadel', Taxus: 'nadel', Abies: 'nadel', Metasequoia: 'nadel',
};
const NS = 'http://www.w3.org/2000/svg';

/** SVG-Blattsymbol für eine Gattung oder null, wenn keine Form hinterlegt ist. */
export function leafIcon(g, { size = 40 } = {}) {
  const k = BY_GENUS[g];
  if (!k) return null;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48'); svg.setAttribute('width', size); svg.setAttribute('height', size);
  svg.setAttribute('class', `leaf leaf-${k}`); svg.setAttribute('aria-hidden', 'true');
  for (const d of [SHAPES[k], STEM]) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
