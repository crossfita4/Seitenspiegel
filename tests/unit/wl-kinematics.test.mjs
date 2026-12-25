import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, indexAt, G } from '../../js/wl/kinematics.js';
import { rng } from './wl-helpers.mjs';

const W = 360, H = 640, R = 28 / H, PPM = 56 / 0.45; // 45-cm-Scheibe mit 56 Pixeln Durchmesser
const ease = (u) => u * u * u * (10 - 15 * u + 6 * u * u);
const clamp = (u) => Math.min(1, Math.max(0, u));
// Hoehe (m) ueber der Zeit fuer Lifts { start, hub, dur }, danach Halten.
const lifts = (list) => (t) => list.reduce((y, L) => y + L.hub * ease(clamp((t - L.start) / L.dur)) - (L.down ? L.hub * ease(clamp((t - L.down) / 1.2)) : 0), 0);
function make(height, { T = 6, fps = 30, noisePx = 0, jitter = 0, dev = () => 0, seed = 3 } = {}) {
  const rand = rng(seed), out = [];
  for (let k = 0, t = 0; t <= T; k++) {
    out.push({ t: 1000 + t * 1000, mt: 5e6 + t * 1000, x: (118 + dev(t) * PPM + (rand() - 0.5) * 2 * noisePx) / W, y: (512 - height(t) * PPM + (rand() - 0.5) * 2 * noisePx) / H, ok: true });
    t += (1 / fps) * (1 + (rand() - 0.5) * 2 * jitter);
  }
  return out;
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} statt ${b} ± ${tol}`);
const OPT = { plateCm: 45, w: W, h: H, r: R };

test('Ein Lift: Höhe, Höchstgeschwindigkeit, Abschnitt', () => {
  const L = { start: 2, hub: 1.2, dur: 1.125 };
  const s = make(lifts([L]));
  const r = analyze(s, OPT);
  assert.equal(r.flags.noLift, false);
  near(r.metrics.maxHeightCm, 120, 1, 'Höhe');
  near(r.metrics.vMax, 2.0, 0.1, 'v max');
  near((s[r.section.i0].t - 1000) / 1000, 2.0, 0.12, 'Beginn');
  near((s[r.section.i1].t - 1000) / 1000, 3.125, 0.15, 'Ende');
  let vInt = 0, nUp = 0;
  for (let u = 0; u <= 1; u += 0.0005) { const v = (L.hub / L.dur) * 30 * u * u * (1 - u) ** 2; if (v > 0.05) { vInt += v; nUp++; } }
  near(r.metrics.vMean, vInt / nUp, 0.06, 'Ø v der Aufwärtsphase');
  assert.equal(r.metrics.fMax, null);
  assert.equal(r.metrics.pMax, null);
});
test('Mit Rauschen und ungleichmässigen Bildabständen', () => {
  const L = { start: 2, hub: 1.2, dur: 1.125 };
  const r = analyze(make(lifts([L]), { noisePx: 0.5, jitter: 0.25 }), { ...OPT, barKg: 60 });
  near(r.metrics.maxHeightCm, 120, 1, 'Höhe');
  near(r.metrics.vMax, 2.0, 0.1, 'v max');
  const aMax = (L.hub / L.dur ** 2) * 5.7735, fTrue = 60 * (G + aMax);
  near(r.metrics.fMax, fTrue, fTrue * 0.08, 'F max');
  let pTrue = 0;
  for (let u = 0; u <= 1; u += 0.001) { const v = (L.hub / L.dur) * 30 * u * u * (1 - u) ** 2, a = (L.hub / L.dur ** 2) * (60 * u - 180 * u * u + 120 * u ** 3); pTrue = Math.max(pTrue, 60 * (G + a) * v); }
  near(r.metrics.pMax, pTrue, pTrue * 0.08, 'P max');
  // Durchschnitt über die Aufwärtsphase (schneller als 0,05 m/s), wie in der App festgelegt
  let pInt = 0, tUp = 0;
  for (let u = 0; u <= 1; u += 0.0005) { const v = (L.hub / L.dur) * 30 * u * u * (1 - u) ** 2, a = (L.hub / L.dur ** 2) * (60 * u - 180 * u * u + 120 * u ** 3); if (v > 0.05) { pInt += 60 * (G + a) * v; tUp++; } }
  near(r.metrics.pMean, pInt / tUp, (pInt / tUp) * 0.08, 'Ø P');
});
test('Gleichmässig beschleunigt: Kraft = Masse × (g + a)', () => {
  // 1 s mit +2 m/s² beschleunigen, 1 s mit −2 m/s² bremsen, dann halten
  const height = (t) => (t < 1 ? 0 : t < 2 ? (t - 1) ** 2 : t < 3 ? 1 + 2 * (t - 2) - (t - 2) ** 2 : 2);
  const r = analyze(make(height, { T: 5 }), { ...OPT, barKg: 100 });
  near(r.metrics.vMax, 2.0, 0.1, 'v max');
  near(r.metrics.fMax, 100 * (G + 2), 100 * (G + 2) * 0.08, 'F max');
});
test('Zwei Lifts: ausgewertet wird der letzte', () => {
  const s = make(lifts([{ start: 1, hub: 0.8, dur: 1.0, down: 3 }, { start: 5.5, hub: 1.1, dur: 1.2 }]), { T: 9 });
  const r = analyze(s, OPT);
  near(r.metrics.maxHeightCm, 110, 1.5, 'Höhe des zweiten');
  assert.ok((s[r.section.i0].t - 1000) / 1000 > 5, 'beginnt beim zweiten Lift');
});
test('Abweichung vom Lot nach links und rechts', () => {
  const L = { start: 1, hub: 1.0, dur: 1.0 };
  const dev = (t) => 0.05 * Math.sin(2 * Math.PI * clamp((t - 1) / 1));   // erst nach rechts, dann nach links
  const r = analyze(make(lifts([L]), { dev }), OPT);
  near(r.metrics.devRightCm, 5, 0.6, 'rechts');
  near(r.metrics.devLeftCm, 5, 0.6, 'links');
});
test('Stillstand und zu kleiner Hub: kein Lift', () => {
  assert.equal(analyze(make(() => 0, { noisePx: 0.3 }), OPT).flags.noLift, true);
  const r = analyze(make(lifts([{ start: 1, hub: 0.12, dur: 0.8 }])), OPT);
  assert.equal(r.flags.noLift, true);
  assert.equal(r.metrics, null);
  assert.ok(r.series.length > 0 && r.section, 'Bahn bleibt zeichenbar');
});
test('Fallen gelassene Hantel mit Aufspringen zählt nicht als Lift', () => {
  // oben in Ruhe, freier Fall aus 1,2 m, kurzes Aufspringen um 25 cm
  const height = (t) => { if (t < 1) return 1.2; const f = t - 1, tf = Math.sqrt(2 * 1.2 / G); if (f < tf) return 1.2 - 0.5 * G * f * f; const b = f - tf, v0 = Math.sqrt(2 * G * 0.25); return Math.max(0, v0 * b - 0.5 * G * b * b); };
  assert.equal(analyze(make(height, { T: 4, fps: 60 }), OPT).flags.noLift, true);
});
test('Kniebeuge: erst abwärts, dann aufwärts zählt als Lift', () => {
  const height = (t) => -0.6 * ease(clamp((t - 1) / 1.2)) + 0.6 * ease(clamp((t - 2.4) / 1.0));
  const r = analyze(make(height, { T: 5 }), OPT);
  assert.equal(r.flags.noLift, false);
  near(r.metrics.vMax, (0.6 / 1.0) * 1.875, 0.1, 'v max aufwärts');
});
test('Grenzen von Hand und «Automatisch»', () => {
  const s = make(lifts([{ start: 1, hub: 0.8, dur: 1.0, down: 3 }, { start: 5.5, hub: 1.1, dur: 1.2 }]), { T: 9 });
  const i0 = s.findIndex((p) => p.t >= 1000 + 900), i1 = s.findIndex((p) => p.t >= 1000 + 2300);
  const manual = analyze(s, OPT, { i0, i1 });
  assert.equal(manual.section.auto, false);
  near(manual.metrics.maxHeightCm, 80, 1.5, 'Höhe des ersten');
  assert.equal(analyze(s, OPT).section.auto, true);
});
test('Massstab folgt dem Scheibendurchmesser', () => {
  const s = make(lifts([{ start: 2, hub: 1.2, dur: 1.125 }]));
  near(analyze(s, { ...OPT, plateCm: 35 }).metrics.maxHeightCm, 120 * 35 / 45, 1, 'Höhe bei 35 cm');
});
test('Unplausibel schnelle Bewegung wird gekennzeichnet', () => {
  const r = analyze(make(lifts([{ start: 1, hub: 2.0, dur: 0.5 }])), OPT);   // 7,5 m/s
  assert.equal(r.flags.implausible, true);
});
test('Lücken: Werte nur aus verfolgten Abschnitten', () => {
  const s = make(lifts([{ start: 2, hub: 1.2, dur: 1.125 }]));
  for (let i = 100; i < 130; i++) s[i] = { ...s[i], ok: false, x: null, y: null };  // lange nach dem Lift
  const r = analyze(s, OPT);
  near(r.metrics.maxHeightCm, 120, 1, 'Höhe');
  assert.equal(r.series[110], null);
});
const drop = (s, from, to) => { for (let i = 0; i < s.length; i++) { const t = (s[i].t - 1000) / 1000; if (t >= from && t < to) s[i] = { ...s[i], ok: false, x: null, y: null }; } return s; };
const lostIn = (s, sec) => { let bad = 0; for (let i = sec.i0; i <= sec.i1; i++) if (!s[i].ok) bad++; return bad / (sec.i1 - sec.i0 + 1); };
test('Lücke mitten im Lift trennt ihn nicht: Abschnitt und Höhe bleiben ganz', () => {
  const s = drop(make(lifts([{ start: 2, hub: 1.2, dur: 1.125 }])), 2.35, 2.8);
  const r = analyze(s, OPT);
  assert.equal(r.flags.noLift, false);
  near(r.metrics.maxHeightCm, 120, 1.5, 'Höhe');
  near((s[r.section.i0].t - 1000) / 1000, 2.0, 0.15, 'Beginn');
  near((s[r.section.i1].t - 1000) / 1000, 3.125, 0.15, 'Ende');
  const lost = lostIn(s, r.section);
  assert.ok(lost > 0.25 && lost < 0.5, `Anteil ohne Lage ${lost.toFixed(2)}`);
});
test('Lift ganz in einer Lücke: am Höhenunterschied erkannt, Abschnitt überwiegend ohne Lage', () => {
  const s = drop(make(lifts([{ start: 2, hub: 1.2, dur: 1.125 }])), 1.9, 3.3);
  const r = analyze(s, OPT);
  assert.equal(r.flags.noLift, false);
  assert.ok(lostIn(s, r.section) > 0.5, `Anteil ohne Lage ${lostIn(s, r.section).toFixed(2)}`);
});
test('Guter Lift und danach einer in einer Lücke: der letzte gewinnt und gilt als unsicher', () => {
  const s = drop(make(lifts([{ start: 1, hub: 0.9, dur: 1.0, down: 2.6 }, { start: 5, hub: 1.2, dur: 1.125 }]), { T: 8 }), 4.9, 6.4);
  const r = analyze(s, OPT);
  assert.ok((s[r.section.i0].t - 1000) / 1000 > 4, 'Abschnitt liegt beim letzten Lift');
  assert.ok(lostIn(s, r.section) > 0.5);
});
test('Lücke am Anfang der Aufzeichnung stört nicht', () => {
  const s = drop(make(lifts([{ start: 2, hub: 1.2, dur: 1.125 }])), 0, 1.2);
  near(analyze(s, OPT).metrics.maxHeightCm, 120, 1, 'Höhe');
});
test('Sprung in der Kamerazeit wird über die Uhr des Geräts ausgeglichen', () => {
  const s = make(lifts([{ start: 2, hub: 1.2, dur: 1.125 }]));
  for (let i = 70; i < s.length; i++) s[i].mt += 9e8;   // z. B. nach neuem Verbindungsaufbau
  near(analyze(s, OPT).metrics.vMax, 2.0, 0.12, 'v max');
});
test('Stelle im Rückblick findet die passende Probe', () => {
  const s = [{ t: 10 }, { t: 20 }, { t: 30 }];
  assert.deepEqual([5, 10, 25, 99].map((p) => indexAt(s, p)), [0, 0, 1, 2]);
});
