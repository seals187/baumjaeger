import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKataster } from '../../site/kataster.js';
import { features, CENTER, mission } from './fixture.mjs';

const k = createKataster(features);

test('Gattungen nach Anzahl, Bäume ohne Gattung zählen nicht', () => {
  assert.deepEqual(k.genera, [['Tilia', 3], ['Acer', 2], ['Pinus', 1], ['Ginkgo', 1]]);
  assert.equal(k.trees.length, 8);
  assert.equal(k.count('Tilia'), 3);
  assert.equal(k.count('Quercus'), 0);
  assert.equal(k.has('Acer'), true);
  assert.equal(k.has('Olea'), false);
  assert.equal(k.rank('Tilia'), 1);
  assert.equal(k.rank('Olea'), 0);
  assert.deepEqual(k.rare, ['Tilia', 'Acer', 'Pinus', 'Ginkgo']);
});

test('Vorzeigebaum: ältester mit echtem Pflanzjahr, 1890 zählt nicht', () => {
  assert.equal(k.showcase('Tilia').id, 3);
  assert.equal(k.showcase('Olea'), null);
});

test('Quartier mit den meisten Bäumen', () => {
  assert.deepEqual(k.topQuartier('Tilia'), [0, 2]);
});

test('Nächster Baum: alle Gattungen, Bäume ohne Gattung nie', () => {
  const near = k.nearest(CENTER);
  assert.equal(near.tree.id, 1);
  assert.ok(near.d < 1);
});

test('Nächster Baum mit Höchstabstand', () => {
  assert.equal(k.nearest(CENTER, { gattung: 'Acer', within: 35 }).tree.id, 4);
  assert.equal(k.nearest(CENTER, { gattung: 'Acer', within: 20 }), null);
  assert.equal(k.nearest(CENTER, { gattung: 'Olea' }), null);
});

test('Nächster Baum nur im Gebiet', () => {
  const far = [CENTER[0], CENTER[1] + 0.0100];
  assert.equal(k.nearest(far, { gattung: 'Acer' }).tree.id, 5);
  assert.equal(k.nearest(far, { gattung: 'Acer', area: mission }).tree.id, 4);
});

test('Bäume im Umkreis je Gattung', () => {
  const m = k.countNear(CENTER, 500, ['Tilia', 'Acer', 'Olea']);
  assert.deepEqual([...m], [['Tilia', 3], ['Acer', 1], ['Olea', 0]]);
});

test('Mittelpunkt einer Gattung im Gebiet', () => {
  const c = k.centroid('Tilia', mission);
  assert.ok(Math.abs(c[0] - (CENTER[0] + 0.0001)) < 1e-9);
  assert.equal(k.centroid('Quercus', mission), null);
  assert.equal(k.inArea(mission).length, 6);
});
