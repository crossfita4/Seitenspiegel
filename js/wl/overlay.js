// Hantelbahn ueber dem Bild: Bahn des Auswertungsabschnitts, Lotlinie durch die
// Startposition und ein Punkt an der aktuellen Stelle des Rueckblicks.
import { fitContain } from '../geometry.js';
import { indexAt } from './kinematics.js';

const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs) { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; }

export const PATH_COLOR = '#6aabf1';
// Eine Farbe, von dunkel (langsam) nach hell (schnell): auf dunklem Grund liegt der
// kleine Wert nahe am Hintergrund. Stufen der blauen Skala 600, 450, 300, 150, 100.
const RAMP = ['#1757ac', '#257de0', '#6aabf1', '#b6d5f8', '#e6f1fe'].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
export function speedColor(f) {
  const x = Math.min(1, Math.max(0, f)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(x)), k = x - i;
  return `rgb(${RAMP[i].map((v, c) => Math.round(v + (RAMP[i + 1][c] - v) * k)).join(',')})`;
}
export const RAMP_CSS = `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map(speedColor).join(', ')})`;

export function createPathOverlay({ host, getMediaSize }) {
  const svg = el('svg', { class: 'wl-path', 'aria-label': 'Hantelbahn' });
  host.append(svg);
  let model = null, cursor = null, dot = null;

  function rect() { const b = host.getBoundingClientRect(), m = getMediaSize(); return { box: b, r: fitContain(b.width, b.height, m.w, m.h) }; }

  // Zeichenschritte fuer Bildschirm (SVG) und fuer das gespeicherte Bild (Canvas) aus derselben Quelle.
  // Gezeichnet wird die geglaettete Bahn (model.path), nicht die rohen Messpunkte je Bild:
  // Diese springen bei schneller Bewegung um einige Pixel. Zwischen den Punkten laeuft
  // eine Kurve (Catmull-Rom), damit die Bahn auch bei wenigen Bildern pro Sekunde rund ist.
  function plan(r, lineW = 4) {
    const out = { plumb: null, segs: [], cursor: null, lineW };
    if (!model || !model.visible) return out;
    const { samples, section, speeds, colorBySpeed, vMax } = model, path = model.path || [];
    const at = (i) => { const s = samples[i]; if (!s || !s.ok) return null; const q = path[i] || s; return { x: r.x + q.x * r.w, y: r.y + q.y * r.h }; };
    const start = at(section.i0);
    if (start) out.plumb = { x: start.x, y0: r.y, y1: r.y + r.h };
    const color = (f) => (colorBySpeed ? speedColor(f) : PATH_COLOR), rel = (i) => (vMax > 0 ? Math.abs(speeds[i] || 0) / vMax : 0);
    for (let i = section.i0 + 1; i <= section.i1; i++) {
      const p1 = at(i - 1), p2 = at(i);
      if (!p1 || !p2) continue;                           // Luecke: nichts zeichnen
      const p0 = (i - 2 >= section.i0 && at(i - 2)) || p1, p3 = (i + 1 <= section.i1 && at(i + 1)) || p2;
      const parts = Math.min(6, Math.max(1, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 6)));
      let a = p1;
      for (let k = 1; k <= parts; k++) {
        const t = k / parts, t2 = t * t, t3 = t2 * t;
        const b = k === parts ? p2 : {
          x: 0.5 * (2 * p1.x + (p2.x - p0.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (3 * p1.x - p0.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * (2 * p1.y + (p2.y - p0.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (3 * p1.y - p0.y - 3 * p2.y + p3.y) * t3),
        };
        out.segs.push({ a, b, color: color(rel(i - 1) + (rel(i) - rel(i - 1)) * t), end: k === parts });
        a = b;
      }
    }
    if (cursor !== null) out.cursor = at(indexAt(samples, cursor));
    return out;
  }

  function render() {
    const { box, r } = rect();
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    while (svg.firstChild) svg.firstChild.remove();
    dot = null;
    const p = plan(r);
    if (p.plumb) svg.append(el('line', { x1: p.plumb.x, y1: p.plumb.y0, x2: p.plumb.x, y2: p.plumb.y1, class: 'plumb halo' }), el('line', { x1: p.plumb.x, y1: p.plumb.y0, x2: p.plumb.x, y2: p.plumb.y1, class: 'plumb' }));
    const halo = el('g', { class: 'halo' }), line = el('g', { class: 'bar-path' });
    for (const s of p.segs) {
      halo.append(el('line', { x1: s.a.x, y1: s.a.y, x2: s.b.x, y2: s.b.y }));
      line.append(el('line', { x1: s.a.x, y1: s.a.y, x2: s.b.x, y2: s.b.y, stroke: s.color }));
    }
    svg.append(halo, line);
    if (p.cursor) { dot = el('circle', { cx: p.cursor.x, cy: p.cursor.y, r: 8, class: 'now' }); svg.append(dot); }
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(render) : null;
  if (ro) ro.observe(host);

  return {
    set(next) { model = next; render(); },
    setCursor(pos) {
      if (pos === cursor) return;
      cursor = pos;
      const { r } = rect(), p = plan(r);
      if (p.cursor && dot) { dot.setAttribute('cx', p.cursor.x); dot.setAttribute('cy', p.cursor.y); } else render();
    },
    refresh: render,
    // Fuer Tests: Bahnpunkte und Punkt in Bildschirmkoordinaten.
    screen() {
      const { box, r } = rect(), p = plan(r);
      const abs = (q) => ({ x: q.x + box.left, y: q.y + box.top });
      return { points: p.segs.map((s) => abs(s.b)), frames: p.segs.filter((s) => s.end).map((s) => abs(s.b)), cursor: p.cursor ? abs(p.cursor) : null, plumbX: p.plumb ? p.plumb.x + box.left : null, colors: [...new Set(p.segs.map((s) => s.color))].length };
    },
    // Fuer «Bild speichern»: dieselbe Bahn in ein Bild der Groesse W x H zeichnen.
    drawTo(ctx, W, H) {
      const p = plan({ x: 0, y: 0, w: W, h: H }), lw = Math.max(3, H / 180);
      ctx.lineCap = 'round';
      if (p.plumb) { ctx.setLineDash([lw * 3, lw * 3]); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(p.plumb.x, 0); ctx.lineTo(p.plumb.x, H); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = lw / 2; ctx.stroke(); ctx.setLineDash([]); }
      for (const pass of [0, 1]) for (const s of p.segs) { ctx.strokeStyle = pass ? s.color : 'rgba(0,0,0,.65)'; ctx.lineWidth = pass ? lw : lw * 2; ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke(); }
      if (p.cursor) { ctx.fillStyle = '#fff'; ctx.strokeStyle = PATH_COLOR; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(p.cursor.x, p.cursor.y, lw * 2, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
    },
    destroy() { if (ro) ro.disconnect(); svg.remove(); },
  };
}
