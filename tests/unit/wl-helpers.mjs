// Erzeugt Graustufen-Testbilder fuer die Kreissuche: Hintergrund mit Stoerungen,
// Scheibe mit Rand, Nabe und drehender Beschriftung, dazu Rauschen.
export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function makeFrame(w, h, { plate = null, noise = 4, seed = 7, clutter = true, cover = null, blurY = 0 } = {}) {
  const g = new Float32Array(w * h), rand = rng(seed);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = y < h * 0.62 ? 205 - 30 * (y / h) : 70 + 25 * (x / w); // Wand oben, Boden unten
  const rect = (x0, y0, x1, y1, v) => { for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(w, x1); x++) g[y * w + x] = v; };
  if (clutter) {
    rect(w * 0.70, h * 0.20, w * 0.73, h * 0.62, 30);   // Staender
    rect(w * 0.82, h * 0.20, w * 0.85, h * 0.62, 30);
    rect(w * 0.45, h * 0.38, w * 0.66, h * 0.50, 235);  // Fenster
    rect(w * 0.05, h * 0.30, w * 0.16, h * 0.55, 240);
    rect(w * 0.30, h * 0.40, w * 0.40, h * 0.62, 45);   // Athlet (Block)
  }
  if (plate) {
    const steps = blurY > 0 ? 5 : 1;
    const layer = new Float32Array(w * h), alpha = new Float32Array(w * h);
    for (let s = 0; s < steps; s++) {
      const oy = steps > 1 ? (s / (steps - 1) - 0.5) * blurY : 0;
      const { x: cx, y: cyy, r, angle = 0 } = plate, cy = cyy + oy;
      for (let y = Math.max(0, Math.floor(cy - r - 2)); y <= Math.min(h - 1, Math.ceil(cy + r + 2)); y++) for (let x = Math.max(0, Math.floor(cx - r - 2)); x <= Math.min(w - 1, Math.ceil(cx + r + 2)); x++) {
        const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
        const cov = Math.min(1, Math.max(0, r + 0.5 - d)); // weicher Rand
        if (cov <= 0) continue;
        let v = 120;                                        // graue Scheibe
        if (d < r * 0.22) v = 40;                           // Nabe
        else if (d > r * 0.55 && d < r * 0.85) {            // Beschriftung, dreht mit
          const a = Math.atan2(dy, dx) + angle;
          if (Math.sin(a * 9) > 0.55) v = 215;
        }
        layer[y * w + x] += v * cov / steps; alpha[y * w + x] += cov / steps;
      }
    }
    for (let i = 0; i < g.length; i++) if (alpha[i] > 0) g[i] = g[i] * (1 - alpha[i]) + layer[i];
  }
  if (cover) rect(cover.x0, cover.y0, cover.x1, cover.y1, cover.v ?? 45);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(g[i] + (rand() - 0.5) * 2 * noise)));
  return out;
}
