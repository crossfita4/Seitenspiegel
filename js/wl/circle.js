// Kreissuche fuer die Hantelscheibe (Hough-Verfahren auf Bildkanten).
// Jeder Kantenpunkt stimmt entlang seiner Kantenrichtung fuer moegliche
// Mittelpunkte; wo sich die Stimmen haeufen, liegt die Mitte eines Kreises.
// Das ist unempfindlich gegen drehende Scheiben und ihre Beschriftung.
// Alle Funktionen arbeiten auf Graustufen (Uint8Array, Breite w, Hoehe h).

export const R_MIN_FRAC = 0.025; // kleinster und groesster Scheibenradius
export const R_MAX_FRAC = 0.14;  // als Anteil der Bildhoehe
const EDGE_THR = 40;             // Mindeststaerke einer Kante (Sobel auf 8 Bit)
const BINOMIAL = [1, 4, 6, 4, 1];

export function toGray(rgba, w, h) {
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return g;
}

// Kanten (Lage und Richtung) in einem Ausschnitt; vorher leicht geglaettet.
function edges(gray, w, h, x0, y0, x1, y1) {
  x0 = Math.max(2, x0 | 0); y0 = Math.max(2, y0 | 0); x1 = Math.min(w - 2, x1 | 0); y1 = Math.min(h - 2, y1 | 0);
  const bw = x1 - x0 + 2, bh = y1 - y0 + 2;
  if (bw < 3 || bh < 3) return { n: 0, xs: [], ys: [], ux: [], uy: [] };
  const b = new Float32Array(bw * bh); // 3x3 geglaettet, ein Pixel Rand
  for (let y = 0; y < bh; y++) {
    const yy = y0 - 1 + y, r0 = (yy - 1) * w, r1 = yy * w, r2 = (yy + 1) * w;
    for (let x = 0; x < bw; x++) {
      const xx = x0 - 1 + x;
      b[y * bw + x] = (gray[r0 + xx - 1] + 2 * gray[r0 + xx] + gray[r0 + xx + 1] + 2 * gray[r1 + xx - 1] + 4 * gray[r1 + xx] + 2 * gray[r1 + xx + 1] + gray[r2 + xx - 1] + 2 * gray[r2 + xx] + gray[r2 + xx + 1]) / 16;
    }
  }
  const cap = (bw - 2) * (bh - 2);
  const xs = new Float32Array(cap), ys = new Float32Array(cap), ux = new Float32Array(cap), uy = new Float32Array(cap);
  let n = 0;
  for (let y = 1; y < bh - 1; y++) {
    for (let x = 1; x < bw - 1; x++) {
      const i = y * bw + x;
      const gx = b[i - bw + 1] + 2 * b[i + 1] + b[i + bw + 1] - b[i - bw - 1] - 2 * b[i - 1] - b[i + bw - 1];
      const gy = b[i + bw - 1] + 2 * b[i + bw] + b[i + bw + 1] - b[i - bw - 1] - 2 * b[i - bw] - b[i - bw + 1];
      const m = Math.hypot(gx, gy);
      if (m > EDGE_THR) { xs[n] = x0 - 1 + x; ys[n] = y0 - 1 + y; ux[n] = gx / m; uy[n] = gy / m; n++; }
    }
  }
  return { n, xs, ys, ux, uy };
}

// Stimmen sammeln: Kantenpunkte aus dem Ausschnitt `from` stimmen fuer
// Mittelpunkte im Fenster `win`, je Radius getrennt. Ergebnis je Radius
// geglaettet und auf den Kreisumfang bezogen (Anteil des Umfangs mit Kante).
function vote(gray, w, h, win, radii) {
  const rmax = radii[radii.length - 1];
  const cx0 = Math.max(0, Math.floor(win.x0)), cy0 = Math.max(0, Math.floor(win.y0));
  const cx1 = Math.min(w, Math.ceil(win.x1) + 1), cy1 = Math.min(h, Math.ceil(win.y1) + 1);
  const aw = cx1 - cx0, ah = cy1 - cy0;
  if (aw < 1 || ah < 1) return null;
  const e = edges(gray, w, h, cx0 - rmax - 2, cy0 - rmax - 2, cx1 + rmax + 2, cy1 + rmax + 2);
  const size = aw * ah, acc = new Float32Array(radii.length * size), tmp = new Float32Array(size);
  for (let ri = 0; ri < radii.length; ri++) {
    const r = radii[ri], a = acc.subarray(ri * size, (ri + 1) * size);
    for (let k = 0; k < e.n; k++) {
      const dx = r * e.ux[k], dy = r * e.uy[k];
      let x = Math.round(e.xs[k] + dx) - cx0, y = Math.round(e.ys[k] + dy) - cy0;
      if (x >= 0 && x < aw && y >= 0 && y < ah) a[y * aw + x]++;
      x = Math.round(e.xs[k] - dx) - cx0; y = Math.round(e.ys[k] - dy) - cy0;
      if (x >= 0 && x < aw && y >= 0 && y < ah) a[y * aw + x]++;
    }
    // 5x5 glaetten (getrennt nach Zeilen und Spalten) und auf den Umfang beziehen
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
      let s = 0;
      for (let d = -2; d <= 2; d++) { const xx = x + d; if (xx >= 0 && xx < aw) s += a[y * aw + xx] * BINOMIAL[d + 2]; }
      tmp[y * aw + x] = s;
    }
    const norm = 1 / (256 * 2 * Math.PI * r);
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
      let s = 0;
      for (let d = -2; d <= 2; d++) { const yy = y + d; if (yy >= 0 && yy < ah) s += tmp[yy * aw + x] * BINOMIAL[d + 2]; }
      a[y * aw + x] = s * norm;
    }
  }
  return { acc, aw, ah, cx0, cy0, size };
}

// Bester Kreis im Stimmenfeld: Lage auf Teilpixel, Radius zwischen den Stufen.
function best(v, radii) {
  let bi = 0, bv = -1;
  for (let i = 0; i < v.acc.length; i++) if (v.acc[i] > bv) { bv = v.acc[i]; bi = i; }
  if (bv <= 0) return null;
  const ri = Math.floor(bi / v.size), p = bi % v.size, px = p % v.aw, py = (p - px) / v.aw;
  const a = v.acc.subarray(ri * v.size, (ri + 1) * v.size);
  let sw = 0, sx = 0, sy = 0;
  for (let y = Math.max(0, py - 2); y <= Math.min(v.ah - 1, py + 2); y++) for (let x = Math.max(0, px - 2); x <= Math.min(v.aw - 1, px + 2); x++) {
    const val = a[y * v.aw + x]; sw += val; sx += val * x; sy += val * y;
  }
  let r = radii[ri];
  if (ri > 0 && ri < radii.length - 1) { // Scheitel einer Parabel durch drei Radien
    const lo = v.acc[(ri - 1) * v.size + p], hi = v.acc[(ri + 1) * v.size + p], den = lo - 2 * bv + hi;
    if (den < 0) r += ((lo - hi) / (2 * den)) * (radii[ri + 1] - radii[ri]);
  }
  return { x: sx / sw + v.cx0, y: sy / sw + v.cy0, r, score: bv };
}

function range(a, b, step) { const out = []; for (let v = a; v <= b + 1e-9; v += step) out.push(v); return out; }

// Hantelscheiben haben oft einen deutlichen inneren Ring (Stahlkern, Farbring).
// Liegt um den gefundenen Kreis ein groesserer mit derselben Mitte und
// vergleichbarer Staerke, ist dieser der Scheibenrand und damit der Massstab.
export const OUTER_MIN = 0.6; // Anteil der Staerke des inneren Kreises
function preferOuter(gray, w, h, c) {
  let cur = c;
  for (let k = 0; k < 2; k++) {
    const lo = cur.r * 1.25, hi = Math.min(R_MAX_FRAC * h, cur.r * 3.2);
    if (hi <= lo) break;
    const radii = range(lo, hi, 1), reach = Math.max(4, cur.r * 0.4); // der innere Ring sitzt oft nicht genau mittig (Hantelhuelse, Blickwinkel)
    const v = vote(gray, w, h, { x0: cur.x - reach, y0: cur.y - reach, x1: cur.x + reach, y1: cur.y + reach }, radii);
    const o = v ? best(v, radii) : null;
    if (!o || o.score < OUTER_MIN * cur.score) break;
    cur = o;
  }
  return cur;
}

// Kreis in der Naehe eines Tipps suchen (Scheibe antippen).
export function fitCircleAt(gray, w, h, x, y, { reach = Math.max(12, 0.05 * h) } = {}) {
  const radii = range(Math.max(4, R_MIN_FRAC * h), R_MAX_FRAC * h, 1);
  const v = vote(gray, w, h, { x0: x - reach, y0: y - reach, x1: x + reach, y1: y + reach }, radii);
  const c = v ? best(v, radii) : null;
  return c ? preferOuter(gray, w, h, c) : null;
}

// Kreis mit bekanntem Radius in der Naehe einer erwarteten Lage suchen (Verfolgen).
// reachY: eigenes Suchfeld in der Hoehe (z. B. ein senkrechter Streifen); step: Abstand der Radien.
export function findCircleNear(gray, w, h, { x, y, r, reach, reachY = reach, tol = 0.08, step = 0.5 }) {
  const radii = range(r * (1 - tol), r * (1 + tol), step);
  const v = vote(gray, w, h, { x0: x - reach, y0: y - reachY, x1: x + reach, y1: y + reachY }, radii);
  return v ? best(v, radii) : null;
}

// Vorschlaege im ganzen Bild. Erst grob: Jeder Kantenpunkt stimmt entlang seiner
// Kantenrichtung fuer alle moeglichen Radien in ein gemeinsames Feld. Die
// staerksten Stellen werden danach einzeln genau vermessen (wie beim Antippen).
// Die Schwelle trennt im Beispielvideo die Scheibe (ab 0,069) von Stoerungen (bis 0,044).
export const SUGGEST_MIN_SCORE = 0.055;
export function suggestCircles(gray, w, h, { max = 3, minScore = SUGGEST_MIN_SCORE } = {}) {
  const e = edges(gray, w, h, 2, 2, w - 2, h - 2);
  const acc = new Float32Array(w * h);
  const r0 = Math.max(4, R_MIN_FRAC * h), r1 = R_MAX_FRAC * h;
  for (let k = 0; k < e.n; k++) {
    for (let r = r0; r <= r1; r += 1) {
      let x = Math.round(e.xs[k] + r * e.ux[k]), y = Math.round(e.ys[k] + r * e.uy[k]);
      if (x >= 0 && x < w && y >= 0 && y < h) acc[y * w + x]++;
      x = Math.round(e.xs[k] - r * e.ux[k]); y = Math.round(e.ys[k] - r * e.uy[k]);
      if (x >= 0 && x < w && y >= 0 && y < h) acc[y * w + x]++;
    }
  }
  // 3x3 zusammenfassen, dann die staerksten Stellen mit Abstand zueinander nehmen
  const sm = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    sm[i] = acc[i - w - 1] + acc[i - w] + acc[i - w + 1] + acc[i - 1] + acc[i] + acc[i + 1] + acc[i + w - 1] + acc[i + w] + acc[i + w + 1];
  }
  const out = [], apart = Math.round(r0 * 0.9);
  for (let k = 0; k < 10; k++) {
    let bi = -1, bv = 0;
    for (let i = 0; i < sm.length; i++) if (sm[i] > bv) { bv = sm[i]; bi = i; }
    if (bi < 0) break;
    const px = bi % w, py = (bi - px) / w;
    for (let y = Math.max(0, py - apart); y <= Math.min(h - 1, py + apart); y++) for (let x = Math.max(0, px - apart); x <= Math.min(w - 1, px + apart); x++) sm[y * w + x] = 0;
    const c = fitCircleAt(gray, w, h, px, py, { reach: 6 });
    if (!c || c.score < minScore) continue;
    if (out.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < Math.max(o.r, c.r) * 0.6)) continue; // derselbe Kreis
    out.push(c);
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}
