// Kurve eines Wertes ueber die Zeit: eine Linie, eine Achse, zurueckhaltendes
// Raster. Eine Marke zeigt die aktuelle Stelle des Rueckblicks; Zeigen blendet
// den Wert ein, Tippen springt im Rueckblick an diesen Moment.
import { h } from '../dom.js';

const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, text) { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); if (text !== undefined) n.textContent = text; return n; }
const W = 360, H = 190, M = { l: 44, r: 10, t: 10, b: 30 };
const fmt = (v, d) => v.toFixed(d).replace('.', ',').replace(/^-/, '\u2212');

// Runde Achsenschritte: 1, 2 oder 5 mal Zehnerpotenz.
export function niceTicks(lo, hi, want = 4) {
  if (!(hi > lo)) { hi = lo + 1; }
  const raw = (hi - lo) / want, mag = 10 ** Math.floor(Math.log10(raw)), n = raw / mag;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return { ticks: out, step };
}

export function createChart({ onSeek = () => {} }) {
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'wl-chart', role: 'img' });
  const tip = h('div', { class: 'wl-tip', hidden: true });
  const table = h('table', { class: 'wl-table' });
  const box = h('div', { class: 'wl-chart-box' }, svg, tip, h('details', { class: 'wl-details' }, h('summary', {}, 'Werte als Tabelle'), table));
  let pts = [], unit = '', label = '', digits = 2, sx = (v) => v, sy = (v) => v, cursorLine = null, cursorDot = null, hoverLine = null;

  const nearestByX = (x) => { let b = null, d = Infinity; for (const p of pts) { const dd = Math.abs(sx(p.s) - x); if (dd < d) { d = dd; b = p; } } return b; };
  const nearestByT = (t) => { let b = null; for (const p of pts) { if (p.t <= t) b = p; else break; } return b || pts[0] || null; };

  function draw({ points, section }) {
    while (svg.firstChild) svg.firstChild.remove();
    pts = points; cursorLine = cursorDot = hoverLine = null;
    while (table.firstChild) table.firstChild.remove();
    if (!pts.length) { svg.append(el('text', { x: W / 2, y: H / 2, class: 'axis', 'text-anchor': 'middle' }, 'Keine Werte')); return; }
    const xs = pts.map((p) => p.s), ys = pts.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    let y0 = Math.min(0, ...ys), y1 = Math.max(0, ...ys);
    if (y1 - y0 < 1e-9) y1 = y0 + 1;
    const ty = niceTicks(y0, y1, 4); y0 = Math.min(y0, ty.ticks[0]); y1 = Math.max(y1, ty.ticks[ty.ticks.length - 1]);
    sx = (v) => M.l + ((v - x0) / Math.max(1e-9, x1 - x0)) * (W - M.l - M.r);
    sy = (v) => H - M.b - ((v - y0) / (y1 - y0)) * (H - M.t - M.b);
    digits = ty.step >= 10 ? 0 : ty.step >= 1 ? 1 : 2;
    if (section) svg.append(el('rect', { x: sx(Math.max(x0, section.s0)), y: M.t, width: Math.max(0, sx(Math.min(x1, section.s1)) - sx(Math.max(x0, section.s0))), height: H - M.t - M.b, class: 'band' }));
    for (const v of ty.ticks) {
      svg.append(el('line', { x1: M.l, y1: sy(v), x2: W - M.r, y2: sy(v), class: v === 0 ? 'grid zero' : 'grid' }));
      svg.append(el('text', { x: M.l - 6, y: sy(v), class: 'axis', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, fmt(v, ty.step >= 1 ? 0 : ty.step >= 0.1 ? 1 : 2)));
    }
    for (const v of niceTicks(x0, x1, 4).ticks) svg.append(el('text', { x: sx(v), y: H - M.b + 14, class: 'axis', 'text-anchor': 'middle' }, fmt(v, 1)));
    svg.append(el('text', { x: W - M.r, y: H - 3, class: 'axis', 'text-anchor': 'end' }, 'Zeit in s'));
    // Linie; bei Luecken (Scheibe nicht gefunden) wird neu angesetzt
    let d = '', prev = null;
    for (const p of pts) { d += `${prev && p.s - prev.s < 0.4 ? 'L' : 'M'}${sx(p.s).toFixed(1)} ${sy(p.y).toFixed(1)}`; prev = p; }
    svg.append(el('path', { d, class: 'line' }));
    hoverLine = el('line', { y1: M.t, y2: H - M.b, class: 'hover', visibility: 'hidden' });
    cursorLine = el('line', { y1: M.t, y2: H - M.b, class: 'cursor', visibility: 'hidden' });
    cursorDot = el('circle', { r: 5, class: 'cursor-dot', visibility: 'hidden' });
    svg.append(hoverLine, cursorLine, cursorDot);
    svg.setAttribute('aria-label', `${label} über die Zeit, von ${fmt(Math.min(...ys), digits)} bis ${fmt(Math.max(...ys), digits)} ${unit}`);
    table.append(h('tr', {}, h('th', {}, 'Zeit (s)'), h('th', {}, `${label} (${unit})`)));
    const stepN = Math.max(1, Math.round(pts.length / 24));
    pts.forEach((p, i) => { if (i % stepN === 0) table.append(h('tr', {}, h('td', {}, fmt(p.s, 2)), h('td', {}, fmt(p.y, digits)))); });
  }

  function local(ev) { const r = svg.getBoundingClientRect(); return ((ev.clientX - r.left) / r.width) * W; }
  svg.addEventListener('pointermove', (ev) => {
    const p = pts.length ? nearestByX(local(ev)) : null;
    if (!p) return;
    hoverLine.setAttribute('x1', sx(p.s)); hoverLine.setAttribute('x2', sx(p.s)); hoverLine.setAttribute('visibility', 'visible');
    tip.textContent = `${fmt(p.s, 2)} s · ${fmt(p.y, digits)} ${unit}`;
    tip.hidden = false;
    tip.style.left = `${Math.min(78, Math.max(2, (sx(p.s) / W) * 100 - 12))}%`;
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; if (hoverLine) hoverLine.setAttribute('visibility', 'hidden'); });
  svg.addEventListener('click', (ev) => { const p = pts.length ? nearestByX(local(ev)) : null; if (p) onSeek(p.t); });

  return {
    el: box,
    set({ points, unit: u, label: l, section }) { unit = u; label = l; draw({ points, section }); },
    setCursor(t) {
      const p = pts.length ? nearestByT(t) : null;
      if (!p || !cursorLine) return;
      cursorLine.setAttribute('x1', sx(p.s)); cursorLine.setAttribute('x2', sx(p.s)); cursorLine.setAttribute('visibility', 'visible');
      cursorDot.setAttribute('cx', sx(p.s)); cursorDot.setAttribute('cy', sy(p.y)); cursorDot.setAttribute('visibility', 'visible');
      box.dataset.cursorT = String(p.t); box.dataset.cursorY = String(p.y);
    },
    // Fuer Tests: Bildschirmpunkt zu einer Zeit t des Rueckblicks.
    screenX(t) { const p = nearestByT(t), r = svg.getBoundingClientRect(); return p ? { x: r.left + (sx(p.s) / W) * r.width, y: r.top + r.height / 2 } : null; },
  };
}
