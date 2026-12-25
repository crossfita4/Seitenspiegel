import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../../js/wl/history.js';

test('Neueste zuerst', () => {
  const hst = createHistory();
  hst.add({ id: 1, time: 10, vMax: 1.8 }); hst.add({ id: 2, time: 20, vMax: 2.0 });
  assert.deepEqual(hst.list().map((e) => e.id), [2, 1]);
});
test('Erneute Auswertung ersetzt den Eintrag und behält Platz und Uhrzeit', () => {
  const hst = createHistory();
  hst.add({ id: 1, time: 10, vMax: 1.8 }); hst.add({ id: 2, time: 20, vMax: 2.0 });
  hst.add({ id: 1, time: 99, vMax: 1.9 });
  assert.deepEqual(hst.list(), [{ id: 2, time: 20, vMax: 2.0 }, { id: 1, time: 10, vMax: 1.9 }]);
});
test('Höchstens 20 Einträge, die ältesten fallen weg', () => {
  const hst = createHistory();
  for (let i = 1; i <= 25; i++) hst.add({ id: i, time: i });
  assert.equal(hst.list().length, 20);
  assert.equal(hst.list()[0].id, 25);
  assert.equal(hst.list()[19].id, 6);
});
test('Löschen und Leeren', () => {
  const hst = createHistory();
  hst.add({ id: 1 }); hst.add({ id: 2 });
  hst.remove(1);
  assert.deepEqual(hst.list().map((e) => e.id), [2]);
  hst.clear();
  assert.deepEqual(hst.list(), []);
});
