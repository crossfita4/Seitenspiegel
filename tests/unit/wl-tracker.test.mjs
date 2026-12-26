import test from 'node:test';
import assert from 'node:assert/strict';
import { fitCircleAt } from '../../js/wl/circle.js';
import { createTracker, bridgeGaps, lostRatio } from '../../js/wl/tracker.js';
import { makeFrame } from './wl-helpers.mjs';

const W = 360, H = 640, R = 29, FPS = 30;
// Bekannte Bahn: Ruhe, Zug nach oben mit leichtem S, Ruhe oben. Spitze rund 9 Pixel je Bild.
function truth(i) {
  const u = Math.min(1, Math.max(0, (i - 20) / 34));
  const s = u * u * u * (10 - 15 * u + 6 * u * u);
  return { x: 110 + 9 * Math.sin(2 * Math.PI * u) * (1 - u), y: 520 - 160 * s, r: R, angle: i * 0.21 };
}
function run({ cover = () => null, frames = 90, blur = false } = {}) {
  const first = truth(0);
  const start = fitCircleAt(makeFrame(W, H, { plate: first }), W, H, first.x + 6, first.y - 5);
  const tr = createTracker(start), out = [{ t: 0, x: start.x, y: start.y, ok: true }];
  for (let i = 1; i < frames; i++) {
    const p = truth(i), v = truth(i).y - truth(i - 1).y;
    const s = tr.step(makeFrame(W, H, { plate: p, seed: i, cover: cover(i, p), blurY: blur ? Math.abs(v) * 0.5 : 0 }), W, H);
    out.push({ t: (i * 1000) / FPS, x: s.x, y: s.y, ok: s.ok });
  }
  return out;
}
const errors = (out) => out.map((s, i) => (s.ok ? Math.hypot(s.x - truth(i).x, s.y - truth(i).y) : null));

test('Verfolgung über eine bekannte Bahn: im Mittel höchstens 1 Pixel daneben', () => {
  const out = run(), e = errors(out);
  assert.ok(out.every((s) => s.ok), 'nie verloren');
  const mean = e.reduce((a, b) => a + b, 0) / e.length;
  assert.ok(mean <= 1 && Math.max(...e) <= 2.5, `Mittel ${mean.toFixed(2)}, grösste ${Math.max(...e).toFixed(2)}`);
});
test('Verfolgung hält auch bei Bewegungsunschärfe', () => {
  const out = run({ blur: true }), e = errors(out).filter((v) => v !== null);
  assert.ok(lostRatio(out) <= 0.05, `verloren ${(lostRatio(out) * 100).toFixed(0)} %`);
  assert.ok(Math.max(...e) <= 4, `grösste Abweichung ${Math.max(...e).toFixed(2)}`);
});
test('0,2 s verdeckt: Scheibe wird wiedergefunden, Lücke überbrückt', () => {
  const hide = (i, p) => (i >= 40 && i < 46 ? { x0: p.x - 45, y0: p.y - 45, x1: p.x + 45, y1: p.y + 45 } : null);
  const out = run({ cover: hide });
  assert.ok(out.slice(40, 46).every((s) => !s.ok), 'während der Verdeckung nicht geraten');
  assert.ok(out.slice(47).every((s) => s.ok), 'danach wiedergefunden');
  bridgeGaps(out);
  assert.ok(out.every((s) => s.ok) && out[42].bridged === true);
  const e = errors(out);
  assert.ok(Math.max(...e.slice(47)) <= 2.5, 'nach der Lücke wieder genau');
});
test('1,5 s verdeckt: als verloren gemeldet, Lücke bleibt', () => {
  const hide = (i, p) => (i >= 25 && i < 70 ? { x0: 0, y0: p.y - 60, x1: W, y1: p.y + 60, v: 60 } : null);
  const out = run({ cover: hide });
  assert.ok(out.slice(27, 68).every((s) => !s.ok), 'keine geratenen Punkte');
  bridgeGaps(out);
  assert.ok(out.slice(30, 60).every((s) => !s.ok), 'lange Lücke wird nicht überbrückt');
  assert.ok(lostRatio(out) > 0.4);
});
// Hantel faellt: 12 Bilder nicht zu sehen, danach ruht sie 190 Pixel tiefer.
function fall({ dx = 0, decoy = null } = {}) {
  const top = { x: 110, y: 300, r: R }, floor = { x: 110 + dx, y: 490, r: R };
  const start = fitCircleAt(makeFrame(W, H, { plate: top }), W, H, top.x + 3, top.y - 2);
  const tr = createTracker(start), out = [];
  for (let i = 1; i < 45; i++) {
    const hidden = i >= 5 && i < 17, p = i < 5 ? top : floor;
    const s = tr.step(makeFrame(W, H, { plate: hidden ? decoy : { ...p, angle: i * 0.2 }, seed: i }), W, H);
    out.push({ ...s, i });
  }
  return { out, floor };
}
test('Nach dem Fallen wird die Scheibe im senkrechten Streifen wiedergefunden', () => {
  const { out, floor } = fall();
  assert.ok(out.slice(5, 16).every((s) => !s.ok), 'im Fall keine geratenen Punkte');
  const back = out.find((s) => s.ok && s.i >= 17);
  assert.ok(back && back.i <= 23, `wiedergefunden bei Bild ${back ? back.i : '–'}`);
  const last = out[out.length - 1];
  assert.ok(last.ok && Math.hypot(last.x - floor.x, last.y - floor.y) <= 1.5, 'danach wieder genau');
});
test('Wiederfinden auch bei leichtem seitlichem Versatz, aber nicht ausserhalb des Streifens', () => {
  const near = fall({ dx: 2 * R });
  assert.ok(near.out[near.out.length - 1].ok, 'zwei Radien daneben: gefunden');
  const far = fall({ dx: 6 * R });
  assert.ok(far.out.slice(5).every((s) => !s.ok), 'sechs Radien daneben: nicht gesprungen');
});
test('Lücken am Rand werden nicht überbrückt', () => {
  const s = [{ t: 0, ok: false }, { t: 33, x: 1, y: 1, ok: true }, { t: 66, ok: false }, { t: 99, x: 3, y: 5, ok: true }, { t: 132, ok: false }];
  bridgeGaps(s);
  assert.deepEqual(s.map((v) => v.ok), [false, true, true, true, false]);
  assert.deepEqual([s[2].x, s[2].y], [2, 3]);
});

// --- Schnelle, verwischte Bewegung (Echtzeit-Aufnahme) ---
// Hantel beschleunigt auf 16 Pixel je Bild, bremst und kehrt um; jedes Bild ist um den halben Weg verwischt.
function fastLift(i) {
  const u = Math.min(1, Math.max(0, (i - 8) / 30)), s = u * u * u * (10 - 15 * u + 6 * u * u);
  return { x: 120 + 10 * Math.sin(Math.PI * u), y: 560 - 250 * s, r: R, angle: i * 0.3 };
}
function runFast({ hide = () => false, wrongAt = -1 } = {}) {
  const first = fastLift(0), start = fitCircleAt(makeFrame(W, H, { plate: first }), W, H, first.x + 4, first.y - 3);
  const tr = createTracker(start), out = [];
  for (let i = 1; i < 55; i++) {
    const p = fastLift(i), v = Math.abs(p.y - fastLift(i - 1).y);
    // wrongAt: ein Bild, in dem die Scheibe noch an der alten Stelle erscheint (ungenauer Treffer im verwischten Bild)
    const shown = i === wrongAt ? fastLift(i - 1) : p;
    const s = tr.step(makeFrame(W, H, { plate: hide(i) ? null : shown, seed: i, blurY: v * 0.6 }), W, H);
    out.push({ i, ok: s.ok, weak: !!s.weak, err: s.ok ? Math.hypot(s.x - p.x, s.y - p.y) : null, v });
  }
  return out;
}
test('Verwischte Scheibe in schneller Bewegung wird weiter verfolgt', () => {
  const out = runFast();
  const fast = out.filter((s) => s.v >= 8);
  assert.ok(fast.length >= 12, `${fast.length} schnelle Bilder`);
  assert.ok(fast.filter((s) => s.ok).length >= fast.length - 1, `gefunden ${fast.filter((s) => s.ok).length} von ${fast.length}`);
  assert.ok(Math.max(...out.filter((s) => s.ok).map((s) => s.err)) <= 7, 'Treffer liegen bei der Scheibe');
  assert.ok(out.slice(-8).every((s) => s.ok && s.err <= 1.5), 'in Ruhe wieder genau');
});
test('Ein ungenauer Treffer bringt die Verfolgung nicht aus dem Tritt', () => {
  const out = runFast({ wrongAt: 22 });                     // mitten in der schnellsten Phase
  const after = out.filter((s) => s.i > 22 && s.i <= 34);
  assert.ok(after.filter((s) => s.ok).length >= after.length - 1, `danach gefunden ${after.filter((s) => s.ok).length} von ${after.length}`);
});
test('Verdeckt in der Bewegung: es wird nichts geraten, danach wiedergefunden', () => {
  const out = runFast({ hide: (i) => i >= 18 && i < 28 });
  assert.ok(out.filter((s) => s.i >= 18 && s.i < 28).every((s) => !s.ok), 'während des Verdeckens kein Punkt');
  assert.ok(out.slice(-6).every((s) => s.ok && s.err <= 1.5), 'danach wieder gefunden');
});
