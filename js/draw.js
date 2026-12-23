// Linien und Winkel ueber dem Bild zeichnen. Die Punkte werden als Anteil im
// Bild gespeichert (0..1), damit sie bei jeder Bildschirmgroesse am selben Ort
// im Bild bleiben.
import { fitContain, toNorm, fromNorm, angleDeg } from './geometry.js';

const NS = 'http://www.w3.org/2000/svg';
const DRAG_PX = 12;
const NEED = { line: 2, angle: 3 };

function el(tag, attrs) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

export function createDrawLayer({ host, getMediaSize, onChange = () => {} }) {
  const svg = el('svg', { class: 'draw', 'aria-label': 'Zeichnungen über dem Bild' });
  host.append(svg);
  const shapes = [];      // { type: 'line' | 'angle', pts: [{x,y}, ...] }
  let tool = null, pending = [], hover = null, down = null;

  function rect() {
    const b = host.getBoundingClientRect();
    const m = getMediaSize();
    return { box: b, r: fitContain(b.width, b.height, m.w, m.h) };
  }

  function line(a, b, cls = 'shape') {
    return [el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: cls + ' halo' }), el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: cls })];
  }
  function dot(p) { return el('circle', { cx: p.x, cy: p.y, r: 6, class: 'dot' }); }

  function angleParts(a, v, b) {
    const deg = angleDeg(a, v, b);
    const out = [...line(v, a), ...line(v, b)];
    const a1 = Math.atan2(a.y - v.y, a.x - v.x), a2 = Math.atan2(b.y - v.y, b.x - v.x);
    const R = Math.max(18, Math.min(44, Math.hypot(a.x - v.x, a.y - v.y) * 0.4, Math.hypot(b.x - v.x, b.y - v.y) * 0.4));
    const p1 = { x: v.x + R * Math.cos(a1), y: v.y + R * Math.sin(a1) }, p2 = { x: v.x + R * Math.cos(a2), y: v.y + R * Math.sin(a2) };
    let diff = a2 - a1; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
    const d = `M${p1.x} ${p1.y} A${R} ${R} 0 0 ${diff > 0 ? 1 : 0} ${p2.x} ${p2.y}`;
    out.push(el('path', { d, class: 'shape halo arc' }), el('path', { d, class: 'shape arc' }));
    const mid = a1 + diff / 2;
    const t = el('text', { x: v.x + (R + 30) * Math.cos(mid), y: v.y + (R + 30) * Math.sin(mid), class: 'label', 'text-anchor': 'middle', 'dominant-baseline': 'middle' });
    t.textContent = `${Math.round(deg)}°`;
    out.push(t);
    return out;
  }

  function render() {
    const { box, r } = rect();
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    while (svg.firstChild) svg.firstChild.remove();
    const px = (n) => fromNorm(n, r);
    for (const s of shapes) {
      const p = s.pts.map(px);
      if (s.type === 'line') svg.append(...line(p[0], p[1]), dot(p[0]), dot(p[1]));
      else svg.append(...angleParts(p[0], p[1], p[2]), dot(p[1]));
    }
    // Zeichnung in Arbeit: gesetzte Punkte und Gummiband zum Zeiger.
    const pp = pending.map(px);
    const tip = hover ? px(hover) : null;
    if (pp.length && tip) {
      if (tool === 'angle' && pp.length === 2) svg.append(...angleParts(pp[0], pp[1], tip));
      else { svg.append(...line(pp[pp.length - 1], tip, 'shape preview')); if (pp.length === 2) svg.append(...line(pp[0], pp[1])); }
    } else if (pp.length === 2) svg.append(...line(pp[0], pp[1]));
    pp.forEach((p) => svg.append(dot(p)));
  }

  function point(ev) {
    const { box, r } = rect();
    return { norm: toNorm({ x: ev.clientX - box.left, y: ev.clientY - box.top }, r), px: { x: ev.clientX, y: ev.clientY } };
  }

  function addPoint(n) {
    pending.push(n);
    if (pending.length >= NEED[tool]) { shapes.push({ type: tool, pts: pending }); pending = []; hover = null; onChange(); }
    render();
  }

  svg.addEventListener('pointerdown', (ev) => {
    if (!tool || !ev.isPrimary) return;
    ev.preventDefault();
    const p = point(ev);
    down = p.px;
    try { svg.setPointerCapture(ev.pointerId); } catch (_) {}
    addPoint(p.norm);
  });
  svg.addEventListener('pointermove', (ev) => {
    if (!tool || !pending.length) return;
    hover = point(ev).norm;
    render();
  });
  svg.addEventListener('pointerup', (ev) => {
    if (!tool || !down) return;
    const p = point(ev);
    const dragged = Math.hypot(p.px.x - down.x, p.px.y - down.y) > DRAG_PX;
    down = null;
    if (dragged && pending.length) addPoint(p.norm); // ziehen statt zweimal tippen
  });
  svg.addEventListener('pointercancel', () => { down = null; });

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(render) : null;
  if (ro) ro.observe(host);

  const api = {
    el: svg,
    get tool() { return tool; },
    get count() { return shapes.length; },
    shapes,
    setTool(t) {
      tool = t === 'line' || t === 'angle' ? t : null;
      pending = []; hover = null; down = null;
      svg.classList.toggle('active', !!tool);
      render(); onChange();
    },
    undo() { if (pending.length) pending.pop(); else shapes.pop(); hover = null; render(); onChange(); },
    clear() { shapes.length = 0; pending = []; hover = null; render(); onChange(); },
    refresh: render,
    labels: () => [...svg.querySelectorAll('text.label')].map((t) => t.textContent),
    destroy() { if (ro) ro.disconnect(); svg.remove(); },
  };
  return api;
}
