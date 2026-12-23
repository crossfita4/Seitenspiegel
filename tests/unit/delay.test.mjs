import test from 'node:test';
import assert from 'node:assert/strict';
import { DelayQueue, clampDelay, delayLabel } from '../../js/delay/queue.js';

test('Eintraege werden erst nach der Verzoegerung faellig', () => {
  const q = new DelayQueue();
  q.push('a', 0); q.push('b', 100); q.push('c', 200);
  assert.deepEqual(q.due(4999, 5000), []);
  assert.deepEqual(q.due(5000, 5000), ['a']);
  assert.deepEqual(q.due(5150, 5000), ['b']);
  assert.equal(q.length, 1);
  assert.equal(q.msUntilNext(5150, 5000), 50);
});
test('Kuerzere Verzoegerung gibt mehrere Eintraege in Reihenfolge frei', () => {
  const q = new DelayQueue();
  for (let i = 0; i < 10; i++) q.push(i, i * 100);
  assert.deepEqual(q.due(1000, 500), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(q.due(1000, 0), [6, 7, 8, 9]);
  assert.equal(q.msUntilNext(1000, 0), null);
});
test('Laengere Verzoegerung haelt Eintraege zurueck', () => {
  const q = new DelayQueue();
  q.push('x', 1000);
  assert.deepEqual(q.due(3000, 1000).length, 1);
  q.push('y', 3000);
  assert.deepEqual(q.due(5000, 10000), []);
  assert.equal(q.oldestAgeMs(5000), 2000);
});
test('Leeren gibt alle Eintraege zurueck', () => {
  const q = new DelayQueue();
  q.push(1, 0); q.push(2, 1);
  assert.deepEqual(q.clear(), [1, 2]);
  assert.equal(q.length, 0);
});
test('Verzoegerung wird auf 0 bis 10 ganze Sekunden begrenzt', () => {
  assert.deepEqual([-3, 0, 1, 4.6, 10, 11, 'x', NaN].map(clampDelay), [0, 0, 1, 5, 10, 10, 0, 0]);
});
test('Anzeige', () => {
  assert.equal(delayLabel(0), 'LIVE');
  assert.equal(delayLabel(5), '\u22125 s');
});
