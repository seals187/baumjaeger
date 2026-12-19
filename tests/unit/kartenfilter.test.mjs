import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kartenfilter } from '../../site/kartenfilter.js';
import { createKataster } from '../../site/kataster.js';
import { features } from './fixture.mjs';

const k = createKataster(features);
const ids = (kf) => k.matching(kf).map((f) => f.id);

/** Wertet einen MapLibre-Ausdruck aus, soweit kartenfilter ihn erzeugt (all, in, ==, get, literal). */
function evalExpr(e, p) {
  if (!Array.isArray(e)) return e;
  const [op, ...args] = e;
  if (op === 'all') return args.every((x) => evalExpr(x, p));
  if (op === 'get') return p[args[0]];
  if (op === 'literal') return args[0];
  if (op === '==') return evalExpr(args[0], p) === evalExpr(args[1], p);
  if (op === 'in') return evalExpr(args[1], p).includes(evalExpr(args[0], p));
  throw new Error(`unbekannt: ${op}`);
}

const CASES = [
  {},
  { t: 1 },
  { t: '2' },
  { g: 'Tilia' },
  { a: 'Spitzahorn' },
  { gattungen: ['Tilia', 'Pinus'] },
  { gattungen: [] },
  { t: 1, gattungen: ['Pinus', 'Ginkgo', 'Tilia'] },
  { g: 'Acer', a: 'Spitzahorn' },
];

test('Ausdruck für die Karte und Prüfung in JS wählen dieselben Bäume', () => {
  for (const c of CASES) {
    const kf = kartenfilter(c);
    const byExpr = features.filter((f) => kf.expression === null || evalExpr(kf.expression, f.properties)).map((f) => f.id);
    assert.deepEqual(ids(kf), byExpr, JSON.stringify(c));
  }
});

test('Ohne Bedingung: kein Ausdruck, alle Bäume', () => {
  const kf = kartenfilter();
  assert.equal(kf.expression, null);
  assert.equal(kf.empty, true);
  assert.equal(ids(kf).length, features.length);
});

test('Eine Bedingung ohne «all», mehrere mit', () => {
  assert.deepEqual(kartenfilter({ g: 'Tilia' }).expression, ['==', ['get', 'g'], 'Tilia']);
  assert.equal(kartenfilter({ t: 1, g: 'Pinus' }).expression[0], 'all');
});

test('Typ und Gattungsliste zusammen', () => {
  assert.deepEqual(ids(kartenfilter({ t: 1, gattungen: ['Pinus', 'Tilia'] })), [6]);
});
