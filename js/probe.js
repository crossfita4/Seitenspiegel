// Nur fuer Tests und Diagnose: Helligkeit in der Bildmitte messen.
export function centerBrightness(el) {
  const w = el.videoWidth || el.width, h = el.videoHeight || el.height;
  if (!w || !h) return -1;
  const c = centerBrightness._c || (centerBrightness._c = document.createElement('canvas'));
  c.width = 8; c.height = 8;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(el, w / 2 - 4, h / 2 - 4, 8, 8, 0, 0, 8, 8);
  const d = ctx.getImageData(0, 0, 8, 8).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
  return sum / (d.length / 4) / 3;
}

// Wartet, bis die Bildmitte hell (oder dunkel) ist, und meldet den Zeitpunkt.
export function waitBrightness(getEl, { bright = true, timeoutMs = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    const tick = () => {
      const el = getEl();
      const v = el ? centerBrightness(el) : -1;
      if (v >= 0 && (bright ? v > 180 : v < 80)) return resolve(Date.now());
      if (performance.now() - t0 > timeoutMs) return reject(new Error('Zeit abgelaufen, Helligkeit ' + v));
      setTimeout(tick, 5);
    };
    tick();
  });
}
