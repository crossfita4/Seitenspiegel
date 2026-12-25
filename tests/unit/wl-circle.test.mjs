import test from 'node:test';
import assert from 'node:assert/strict';
import { fitCircleAt, findCircleNear, suggestCircles, toGray } from '../../js/wl/circle.js';
import { makeFrame } from './wl-helpers.mjs';

const W = 360, H = 640;
const plate = { x: 110.3, y: 388.6, r: 29.4, angle: 0.4 };

test('Graustufen aus Farbwerten', () => {
  const g = toGray(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255]), 3, 1);
  assert.deepEqual([...g], [255, 0, 76]);
});
test('Tipp neben die Mitte findet Mitte und Rand der Scheibe', () => {
  const g = makeFrame(W, H, { plate });
  for (const [dx, dy] of [[0, 0], [8, -6], [-10, 9], [12, 12]]) {
    const c = fitCircleAt(g, W, H, plate.x + dx, plate.y + dy);
    assert.ok(c, 'Kreis gefunden');
    assert.ok(Math.hypot(c.x - plate.x, c.y - plate.y) <= 0.1 * plate.r, `Mitte ${c.x.toFixed(1)},${c.y.toFixed(1)}`);
    assert.ok(Math.abs(c.r - plate.r) <= 1.5, `Radius ${c.r.toFixed(1)}`);
  }
});
test('Mitte auf Teilpixel genau, auch mit mehr Rauschen', () => {
  const g = makeFrame(W, H, { plate, noise: 10 });
  const c = fitCircleAt(g, W, H, plate.x + 5, plate.y - 4);
  assert.ok(Math.hypot(c.x - plate.x, c.y - plate.y) <= 0.8, `${(c.x - plate.x).toFixed(2)}, ${(c.y - plate.y).toFixed(2)}`);
});
test('Die Nabe gewinnt nicht gegen den Scheibenrand', () => {
  const big = { x: 180, y: 300, r: 60, angle: 1 };
  const c = fitCircleAt(makeFrame(W, H, { plate: big }), W, H, 184, 296);
  assert.ok(Math.abs(c.r - 60) <= 2, `Radius ${c.r.toFixed(1)}`);
});
test('Suche mit bekanntem Radius in der Naehe', () => {
  const moved = { ...plate, x: plate.x + 7.5, y: plate.y - 14.2, angle: 1.1 };
  const c = findCircleNear(makeFrame(W, H, { plate: moved }), W, H, { x: plate.x, y: plate.y, r: plate.r, reach: 20 });
  assert.ok(Math.hypot(c.x - moved.x, c.y - moved.y) <= 0.8);
});
test('Verdeckte Scheibe ergibt eine deutlich schwaechere Trefferstaerke', () => {
  const free = findCircleNear(makeFrame(W, H, { plate }), W, H, { x: plate.x, y: plate.y, r: plate.r, reach: 12 });
  const cover = { x0: plate.x - 40, y0: plate.y - 40, x1: plate.x + 40, y1: plate.y + 40 };
  const hidden = findCircleNear(makeFrame(W, H, { plate, cover }), W, H, { x: plate.x, y: plate.y, r: plate.r, reach: 12 });
  assert.ok(!hidden || hidden.score < 0.38 * free.score, `${hidden && hidden.score.toFixed(3)} gegen ${free.score.toFixed(3)}`);
});
test('Vorschlag: Scheibe im Bild wird vorgeschlagen', () => {
  const list = suggestCircles(makeFrame(W, H, { plate }), W, H);
  assert.ok(list.length >= 1 && list.length <= 3, `${list.length} Vorschläge`);
  assert.ok(list.some((c) => Math.hypot(c.x - plate.x, c.y - plate.y) <= 0.15 * plate.r && Math.abs(c.r - plate.r) <= 2), JSON.stringify(list));
  assert.ok(Math.hypot(list[0].x - plate.x, list[0].y - plate.y) <= 0.15 * plate.r, 'bester Vorschlag ist die Scheibe');
});
test('Vorschlag: Bild ohne Scheibe ergibt keinen Vorschlag', () => {
  assert.deepEqual(suggestCircles(makeFrame(W, H, {}), W, H), []);
  assert.deepEqual(suggestCircles(makeFrame(W, H, { clutter: false }), W, H), []);
});
test('Tipp ins Leere findet nichts Brauchbares', () => {
  const c = fitCircleAt(makeFrame(W, H, { plate }), W, H, 300, 120);
  const onPlate = fitCircleAt(makeFrame(W, H, { plate }), W, H, plate.x, plate.y);
  assert.ok(!c || c.score < 0.5 * onPlate.score);
});

// Dunkle Kreisflaeche in ein Bild malen (z. B. Stahlkern einer Scheibe).
function paintDisc(g, w, h, cx, cy, r, v) {
  for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(h - 1, Math.ceil(cy + r + 1)); y++) for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(w - 1, Math.ceil(cx + r + 1)); x++) {
    const c = Math.min(1, Math.max(0, r + 0.5 - Math.hypot(x - cx, y - cy)));
    if (c > 0) g[y * w + x] = Math.round(g[y * w + x] * (1 - c) + v * c);
  }
  return g;
}
test('Scheibe mit kräftigem innerem Ring: angelegt wird der Scheibenrand', () => {
  const W = 360, H = 640, plate = { x: 111, y: 388, r: 30 };
  // innerer Kreis mit halbem Radius, 5 Pixel neben der Mitte (wie Hantelhülse und Stahlkern von der Seite)
  const g = paintDisc(makeFrame(W, H, { plate, clutter: true }), W, H, plate.x - 1, plate.y + 5, 15.5, 25);
  for (const [dx, dy] of [[0, 0], [2, 6], [-8, 4], [10, -9]]) {
    const c = fitCircleAt(g, W, H, plate.x + dx, plate.y + dy);
    assert.ok(Math.abs(c.r - plate.r) <= 1.5 && Math.hypot(c.x - plate.x, c.y - plate.y) <= 2, `Tipp ${dx},${dy}: Radius ${c.r.toFixed(1)}, Mitte ${c.x.toFixed(1)},${c.y.toFixed(1)}`);
  }
  const s = suggestCircles(g, W, H);
  assert.ok(s.length >= 1 && Math.abs(s[0].r - plate.r) <= 1.5, `Vorschlag mit Radius ${s[0] && s[0].r.toFixed(1)}`);
});
test('Kleine Scheibe (Durchmesser 5,6 % der Bildhöhe) wird angelegt', () => {
  const W = 360, H = 640, plate = { x: 150, y: 420, r: 18 };
  const c = fitCircleAt(makeFrame(W, H, { plate }), W, H, plate.x + 3, plate.y - 2);
  assert.ok(Math.abs(c.r - plate.r) <= 1 && Math.hypot(c.x - plate.x, c.y - plate.y) <= 1.5, `Radius ${c.r.toFixed(1)}`);
});
