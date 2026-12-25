import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, loadSettings, saveSettings, KEY } from '../../js/wl/settings.js';

function store(init = {}) { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; }

test('Standard: aus, 45 cm, kein Gewicht', () => {
  assert.deepEqual(loadSettings(store()), { enabled: false, plateCm: 45, barKg: null, hintsSeen: false });
});
test('Grenzen für Scheibendurchmesser und Hantelgewicht', () => {
  assert.equal(normalize({ plateCm: 99 }).plateCm, 60);
  assert.equal(normalize({ plateCm: 3 }).plateCm, 15);
  assert.equal(normalize({ plateCm: 'abc' }).plateCm, 45);
  assert.equal(normalize({ plateCm: '35,5' }).plateCm, 35.5);
  assert.equal(normalize({ barKg: 500 }).barKg, 400);
  assert.equal(normalize({ barKg: 0 }).barKg, 1);
  assert.equal(normalize({ barKg: '' }).barKg, null);
  assert.equal(normalize({ barKg: '62,5' }).barKg, 62.5);
  assert.equal(normalize({ barKg: 'x' }).barKg, null);
});
test('Nur ein echtes true schaltet ein', () => {
  assert.equal(normalize({ enabled: 'true' }).enabled, false);
  assert.equal(normalize({ enabled: 1 }).enabled, false);
  assert.equal(normalize({ enabled: true }).enabled, true);
});
test('Speichern ergänzt und übersteht das Neuladen', () => {
  const s = store();
  saveSettings({ enabled: true }, s);
  saveSettings({ barKg: 60 }, s);
  assert.deepEqual(loadSettings(s), { enabled: true, plateCm: 45, barKg: 60, hintsSeen: false });
  assert.equal(JSON.parse(s.m.get(KEY)).enabled, true);
});
test('Kaputter oder fehlender Speicher führt zu den Standardwerten', () => {
  assert.equal(loadSettings(store({ [KEY]: '{kaputt' })).enabled, false);
  assert.equal(loadSettings(null).plateCm, 45);
  assert.equal(saveSettings({ enabled: true }, { getItem: () => null, setItem: () => { throw new Error('voll'); } }).enabled, true);
});
