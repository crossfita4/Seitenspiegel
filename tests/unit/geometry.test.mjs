import test from 'node:test';
import assert from 'node:assert/strict';
import { fitContain, angleDeg, tiltDeg, toNorm, fromNorm } from '../../js/geometry.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('Querformat-Bild in Querformat-Flaeche', () => {
  assert.deepEqual(fitContain(1280, 720, 640, 360), { x: 0, y: 0, w: 1280, h: 720 });
});
test('Hochformat-Bild in Querformat-Flaeche steht mittig', () => {
  const r = fitContain(1280, 720, 360, 640);
  near(r.h, 720); near(r.w, 405); near(r.x, 437.5); near(r.y, 0);
});
test('Querformat-Bild in Hochformat-Flaeche', () => {
  const r = fitContain(390, 844, 640, 360);
  near(r.w, 390); near(r.h, 219.375); near(r.y, (844 - 219.375) / 2);
});
test('Ohne Bildgroesse wird die ganze Flaeche verwendet', () => {
  assert.deepEqual(fitContain(100, 50, 0, 0), { x: 0, y: 0, w: 100, h: 50 });
});
test('Punkte umrechnen und zurueck', () => {
  const rect = { x: 100, y: 50, w: 400, h: 200 };
  const n = toNorm({ x: 300, y: 100 }, rect);
  assert.deepEqual(n, { x: 0.5, y: 0.25 });
  assert.deepEqual(fromNorm(n, rect), { x: 300, y: 100 });
  assert.deepEqual(toNorm({ x: 0, y: 999 }, rect), { x: 0, y: 1 });
});
test('Winkel', () => {
  near(angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }), 90);
  near(angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 }), 45);
  near(angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: -1, y: 0 }), 180);
  near(angleDeg({ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 9, y: 9 }), 0);
});
test('Neigung einer Linie', () => {
  near(tiltDeg({ x: 0, y: 0 }, { x: 10, y: 0 }), 0);
  near(tiltDeg({ x: 0, y: 0 }, { x: 0, y: 10 }), 90);
  near(tiltDeg({ x: 10, y: 10 }, { x: 0, y: 0 }), 45);
});
