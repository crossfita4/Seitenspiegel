// «Bild speichern»: das aktuelle Standbild mit Hantelbahn, Lotlinie und Messwerten als PNG.
// Das Wertefeld steht oben, auf der Seite, auf der die Hantelbahn nicht liegt
// (avoidX = Lage der Lotlinie als Anteil der Bildbreite), damit es die Bahn nicht verdeckt.
export function makeSnapshot({ frame, drawOverlay, lines, avoidX = 0 }) {
  const W = frame.width, H = frame.height;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.drawImage(frame, 0, 0, W, H);
  drawOverlay(ctx, W, H);
  const font = (px) => `600 ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  let fs = Math.max(12, Math.round(Math.max(W, H) * 0.024));
  const maxBox = W * 0.47;
  ctx.font = font(fs);
  let widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (widest + fs * 1.4 > maxBox) { fs = Math.max(10, Math.floor(fs * (maxBox - fs * 1.4) / widest)); ctx.font = font(fs); widest = Math.max(...lines.map((l) => ctx.measureText(l).width)); }
  const pad = Math.round(fs * 0.7), lh = Math.round(fs * 1.35), gap = Math.round(fs * 0.6);
  const bw = Math.min(maxBox, widest + 2 * pad), bh = lines.length * lh + 2 * pad - (lh - fs);
  const x = avoidX < 0.5 ? W - gap - bw : gap, y = gap;
  ctx.fillStyle = 'rgba(0,0,0,.72)';
  ctx.fillRect(x, y, bw, bh);
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, x + pad, y + pad + i * lh, bw - 2 * pad));
  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve({ blob: b, box: { x: x / W, y: y / H, w: bw / W, h: bh / H } }) : reject(new Error('Bild konnte nicht erzeugt werden'))), 'image/png'));
}
