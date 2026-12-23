import test from 'node:test';
import assert from 'node:assert/strict';
import { Timeline } from '../../js/delay/timeline.js';

function fill(n, step = 100, keyEvery = 5) {
  const tl = new Timeline();
  for (let i = 0; i < n; i++) tl.push({ t: i * step, key: i % keyEvery === 0 });
  return tl;
}
test('Eintraege bekommen laufende Nummern', () => {
  const tl = fill(4);
  assert.deepEqual(tl.items.map((e) => e.seq), [0, 1, 2, 3]);
  assert.deepEqual(tl.range(), { start: 0, end: 300 });
});
test('Suche nach Zeitpunkt', () => {
  const tl = fill(10);
  assert.equal(tl.indexAtOrBefore(-1), -1);
  assert.equal(tl.indexAtOrBefore(0), 0);
  assert.equal(tl.indexAtOrBefore(250), 2);
  assert.equal(tl.indexAtOrBefore(99999), 9);
});
test('Schluesselbild davor und danach', () => {
  const tl = fill(12);
  assert.equal(tl.keyIndexAtOrBefore(7), 5);
  assert.equal(tl.keyIndexAtOrBefore(5), 5);
  assert.equal(tl.firstKeyIndexFrom(6), 10);
  assert.equal(tl.firstKeyIndexFrom(11), -1);
});
test('Kuerzen entfernt alte Eintraege, Nummern bleiben auffindbar', () => {
  const tl = fill(10);
  assert.equal(tl.trimBefore(350).length, 4);
  assert.equal(tl.items[0].seq, 4);
  assert.equal(tl.indexOfSeq(4), 0);
  assert.equal(tl.indexOfSeq(9), 5);
  assert.equal(tl.indexOfSeq(3), -1);
  assert.equal(tl.indexOfSeq(10), -1);
});
test('Eingefroren: nichts kommt dazu, nichts faellt heraus', () => {
  const tl = fill(5);
  tl.frozen = true;
  assert.equal(tl.push({ t: 999, key: true }), null);
  assert.deepEqual(tl.trimBefore(10000), []);
  assert.equal(tl.length, 5);
  tl.frozen = false;
  assert.equal(tl.push({ t: 999, key: true }).seq, 5);
});
test('Abschnitt fuer «letzte Sekunden» beginnt beim Schluesselbild davor', () => {
  const tl = fill(20); // Schluesselbilder bei 0, 500, 1000, 1500
  const s = tl.sliceFrom(1250);
  assert.equal(s[0].t, 1000);
  assert.equal(s[s.length - 1].t, 1900);
  assert.equal(tl.sliceFrom(-500)[0].t, 0);
});
test('Abschnitt fuer Start/Stopp beginnt beim ersten Schluesselbild danach', () => {
  const tl = fill(20);
  assert.equal(tl.sliceFrom(1250, { preferEarlier: false })[0].t, 1500);
  assert.equal(tl.sliceFrom(1500, { preferEarlier: false })[0].t, 1500);
  assert.deepEqual(tl.sliceFrom(1850, { preferEarlier: false }), []);
});
test('Leere Zeitleiste', () => {
  const tl = new Timeline();
  assert.equal(tl.range(), null);
  assert.deepEqual(tl.sliceFrom(0), []);
  assert.equal(tl.indexOfSeq(0), -1);
});
