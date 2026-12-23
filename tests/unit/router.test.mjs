import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, joinUrl } from '../../js/router.js';

test('Startseite ohne Hash', () => {
  assert.equal(parseRoute('', '').view, 'home');
  assert.equal(parseRoute('#/', '').view, 'home');
  assert.equal(parseRoute('#/unbekannt', '').view, 'home');
});
test('Wiedergabegeraet', () => {
  assert.equal(parseRoute('#/w', '').view, 'player');
});
test('Aufnahmegeraet mit Code aus QR-Code', () => {
  const r = parseRoute('#/a/4827', '');
  assert.equal(r.view, 'recorder');
  assert.equal(r.code, '4827');
});
test('Aufnahmegeraet ohne oder mit ungueltigem Code', () => {
  assert.equal(parseRoute('#/a', '').code, null);
  assert.equal(parseRoute('#/a/12', '').code, null);
  assert.equal(parseRoute('#/a/abcd', '').code, null);
  assert.equal(parseRoute('#/a/12345', '').code, null);
});
test('Fuehrende Nullen bleiben erhalten', () => {
  assert.equal(parseRoute('#/a/0042', '').code, '0042');
});
test('Testschalter', () => {
  const r = parseRoute('#/w', '?signal=local&cam=synthetic&ice=block');
  assert.deepEqual([r.signal, r.cam, r.ice], ['local', 'synthetic', 'block']);
  const d = parseRoute('#/w', '');
  assert.deepEqual([d.signal, d.cam, d.ice], ['peerjs', 'device', 'default']);
});
test('Beitrittsadresse', () => {
  assert.equal(joinUrl('https://x.github.io', '/seitenspiegel/', '', '4827'), 'https://x.github.io/seitenspiegel/#/a/4827');
  assert.equal(parseRoute(new URL(joinUrl('https://x.io', '/', '?signal=local', '0007')).hash, '?signal=local').code, '0007');
});
