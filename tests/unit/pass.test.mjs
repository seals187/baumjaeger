import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKataster } from '../../site/kataster.js';
import { createPass, memoryStorage, memoryPhotos, NEAR_M } from '../../site/pass.js';
import { features, CENTER, mission, lockedMission } from './fixture.mjs';

const kataster = createKataster(features);
const tree = (id) => kataster.get(id);
let clock = 1000;
function make({ storage = memoryStorage(), photos = memoryPhotos(), missions = [mission, lockedMission] } = {}) {
  const changes = [];
  const pass = createPass({ kataster, missions, storage, photos, now: () => ++clock });
  pass.onChange((c) => changes.push(c));
  return { pass, changes, storage, photos };
}

test('Baum erjagen: Gattung neu, einmal gemeldet', async () => {
  const { pass, changes } = make();
  assert.equal(pass.status(tree(1)), 'pass');
  const res = await pass.erjagen({ tree: tree(1) });
  assert.equal(res.neu, true);
  assert.equal(res.gattung, 'Tilia');
  assert.equal(pass.entry('Tilia').id, 1);
  assert.equal(pass.entry('Tilia').n, 1001);
  assert.equal(pass.count(), 1);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].type, 'erjagt');
});

test('Weiterer Baum derselben Gattung zählt nicht extra und meldet nichts', async () => {
  const { pass, changes } = make();
  await pass.erjagen({ tree: tree(1) });
  const res = await pass.erjagen({ tree: tree(2) });
  assert.equal(res.neu, false);
  assert.equal(pass.entry('Tilia').id, 1);
  assert.equal(pass.status(tree(2)), null);
  assert.equal(changes.length, 1);
});

test('Baum ohne Gattung bewirkt nichts', async () => {
  const { pass, changes } = make();
  assert.equal(pass.status(tree(8)), null);
  const res = await pass.erjagen({ tree: tree(8) });
  assert.equal(res.neu, false);
  assert.equal(pass.count(), 0);
  assert.equal(changes.length, 0);
});

test('Erkennung ohne Standort: Gattung ohne bestimmten Baum', async () => {
  const { pass } = make();
  const res = await pass.erjagen({ gattung: 'Acer' });
  assert.equal(res.neu, true);
  assert.equal(res.tree, null);
  assert.deepEqual([pass.entry('Acer').id, pass.entry('Acer').n], [null, null]);
});

test('Erkennung: Gattung nicht im Kataster wird nicht erjagt', async () => {
  const { pass, changes } = make();
  const res = await pass.erjagen({ gattung: 'Olea' });
  assert.equal(res.neu, false);
  assert.equal(pass.has('Olea'), false);
  assert.equal(changes.length, 0);
});

test(`Erkennung mit Standort: Baum bis ${NEAR_M} m wird eingetragen, weiter weg nicht`, async () => {
  const near = make();
  const res = await near.pass.erjagen({ gattung: 'Acer', pos: CENTER });
  assert.equal(res.tree.id, 4);
  assert.equal(near.pass.entry('Acer').id, 4);

  const far = make();
  const res2 = await far.pass.erjagen({ gattung: 'Ginkgo', pos: CENTER }); // ~66 m
  assert.equal(res2.tree, null);
  assert.equal(far.pass.entry('Ginkgo').id, null);
});

test('Beweisfoto wird mit dem Erjagen gespeichert', async () => {
  const { pass, photos } = make();
  await pass.erjagen({ gattung: 'Acer', photo: 'BLOB' });
  assert.equal(await photos.get('Acer'), 'BLOB');
  assert.deepEqual(await pass.photoKeys(), ['Acer']);
});

test('Mission: Ziele finden bis geschafft, Geheimbaum zuletzt', async () => {
  const { pass, changes } = make();
  pass.start('test');
  assert.equal(pass.active().id, 'test');
  assert.equal(pass.status(tree(1)), 'mission');

  let res = await pass.erjagen({ tree: tree(1) });
  assert.equal(res.mission.id, 'test');
  assert.equal(pass.isFound(mission, 'Tilia'), true);
  assert.equal(pass.foundCount(mission), 1);

  await pass.erjagen({ gattung: 'Acer' }); // ohne Baum: zählt nicht für die Mission
  assert.equal(pass.isFound(mission, 'Acer'), false);
  assert.equal(pass.status(tree(4)), 'mission', 'Acer schon im Pass, aber noch offenes Ziel');

  res = await pass.erjagen({ tree: tree(4) });
  assert.equal(res.neu, false);
  assert.equal(res.mission.id, 'test');
  res = await pass.erjagen({ tree: tree(7) });
  assert.equal(res.done, true);
  assert.equal(pass.isDone(mission), true);
  assert.deepEqual(pass.newIn(mission), ['Tilia', 'Ginkgo']);
  assert.equal(changes.filter((c) => c.done).length, 1);
});

test('Baum ausserhalb des Gebiets zählt nicht für die Mission', async () => {
  const { pass } = make();
  pass.start('test');
  const res = await pass.erjagen({ tree: tree(3) }); // Tilia ~440 m nördlich
  assert.equal(res.neu, true);
  assert.equal(res.mission, null);
});

test('Gesperrte Mission ist nicht aktiv, bis genug Gattungen erjagt sind', async () => {
  const { pass } = make();
  pass.start('spaeter');
  assert.equal(pass.active(), null);
  for (const id of [1, 4, 6]) await pass.erjagen({ tree: tree(id) });
  assert.equal(pass.unlocked(lockedMission), true);
  assert.equal(pass.active().id, 'spaeter');
});

test('Geschaffte Mission nochmals starten beginnt von vorn', async () => {
  const { pass } = make();
  pass.start('test');
  for (const id of [1, 4, 7]) await pass.erjagen({ tree: tree(id) });
  pass.start('test');
  assert.equal(pass.isDone(mission), false);
  assert.equal(pass.foundCount(mission), 0);
  pass.stop();
  assert.equal(pass.active(), null);
});

test('Abzeichen werden aus dem Pass abgelesen', async () => {
  const { pass } = make();
  const got = () => pass.badges().filter((b) => b.got).map((b) => b.key);
  assert.deepEqual(got(), []);
  pass.start('test');
  for (const id of [1, 4, 7]) await pass.erjagen({ tree: tree(id) });
  assert.deepEqual(got(), ['test']);
});

test('Speicher: gleiches Format wie bisher, überlebt Neuladen', async () => {
  const storage = memoryStorage();
  const a = make({ storage });
  a.pass.start('test');
  await a.pass.erjagen({ tree: tree(1) });
  const raw = storage.load('baumjaeger.pass.v1');
  assert.deepEqual(Object.keys(raw.Tilia).sort(), ['d', 'id', 'n']);
  assert.equal(storage.load('baumjaeger.jagd.v1').aktiv, 'test');

  const b = make({ storage });
  assert.equal(b.pass.has('Tilia'), true);
  assert.equal(b.pass.isFound(mission, 'Tilia'), true);
});

test('Zurücksetzen löscht Pass, Missionen und Fotos', async () => {
  const { pass, photos, changes } = make();
  pass.start('test');
  await pass.erjagen({ tree: tree(1), photo: 'X' });
  await pass.reset();
  assert.equal(pass.count(), 0);
  assert.equal(pass.active(), null);
  assert.deepEqual(await photos.keys(), []);
  assert.equal(changes.at(-1).type, 'reset');
});

test('Neueste Einträge zuerst', async () => {
  const { pass } = make();
  await pass.erjagen({ tree: tree(1) });
  await pass.erjagen({ tree: tree(6) });
  assert.deepEqual(pass.entries().map(([g]) => g), ['Pinus', 'Tilia']);
});
