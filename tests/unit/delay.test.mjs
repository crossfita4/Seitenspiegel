import test from 'node:test';
import assert from 'node:assert/strict';
import { clampDelay, delayLabel } from '../../js/delay/queue.js';

test('Verzoegerung wird auf 0 bis 10 ganze Sekunden begrenzt', () => {
  assert.deepEqual([-3, 0, 1, 4.6, 10, 11, 'x', NaN].map(clampDelay), [0, 0, 1, 5, 10, 10, 0, 0]);
});
test('Anzeige', () => {
  assert.equal(delayLabel(0), 'LIVE');
  assert.equal(delayLabel(5), '\u22125 s');
});
