// Ebene zum Markieren der Scheibe: Vorschlaege antippen, auf die Scheibe tippen,
// den Kreis an der Mitte verschieben und am Rand in der Groesse aendern.
// Kreise als Anteil im Bild: x von der Breite, y und r von der Hoehe.
import { fitContain, clamp01 } from '../geometry.js';

const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs) { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; }

export function createMarkLayer({ host, getMediaSize, onTap = () => {}, onPick = () => {}, onChange = () => {} }) {
  const svg = el('svg', { class: 'wl-mark', 'aria-label': 'Scheibe markieren' });
  host.append(svg);
  let suggestions = [], circle = null, editable = false, drag = null, active = false;

  function rect() { const b = host.getBoundingClientRect(), m = getMediaSize(); return { box: b, r: fitContain(b.width, b.height, m.w, m.h) }; }
  const toPx = (c, r) => ({ x: r.x + c.x * r.w, y: r.y + c.y * r.h, r: c.r * r.h });

  function render() {
    const { box, r } = rect();
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    while (svg.firstChild) svg.firstChild.remove();
    suggestions.forEach((c, i) => {
      const p = toPx(c, r);
      svg.append(el('circle', { cx: p.x, cy: p.y, r: p.r, class: 'ring halo' }), el('circle', { cx: p.x, cy: p.y, r: p.r, class: 'ring suggest', 'data-suggest': i }));
    });
    if (circle) {
      const p = toPx(circle, r);
      svg.append(el('circle', { cx: p.x, cy: p.y, r: p.r, class: 'ring halo' }), el('circle', { cx: p.x, cy: p.y, r: p.r, class: 'ring chosen', 'data-circle': '' }));
      svg.append(el('line', { x1: p.x - 9, y1: p.y, x2: p.x + 9, y2: p.y, class: 'cross' }), el('line', { x1: p.x, y1: p.y - 9, x2: p.x, y2: p.y + 9, class: 'cross' }));
      if (editable) svg.append(el('circle', { cx: p.x, cy: p.y, r: 16, class: 'handle', 'data-handle': 'move' }), el('circle', { cx: p.x + p.r, cy: p.y, r: 14, class: 'handle', 'data-handle': 'size' }));
    }
  }
  function at(ev) { const { box, r } = rect(); return { x: (ev.clientX - box.left - r.x) / r.w, y: (ev.clientY - box.top - r.y) / r.h, rect: r }; }

  svg.addEventListener('pointerdown', (ev) => {
    if (!active || !ev.isPrimary) return;
    ev.preventDefault();
    const t = ev.target;
    if (t.dataset && t.dataset.handle && editable) { drag = t.dataset.handle; try { svg.setPointerCapture(ev.pointerId); } catch (_) {} return; }
    if (t.dataset && t.dataset.suggest !== undefined) { onPick(Number(t.dataset.suggest)); return; }
    const p = at(ev);
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
    onTap({ x: p.x, y: p.y });
  });
  svg.addEventListener('pointermove', (ev) => {
    if (!drag || !circle) return;
    const p = at(ev);
    if (drag === 'move') circle = { ...circle, x: clamp01(p.x), y: clamp01(p.y) };
    else circle = { ...circle, r: Math.min(0.3, Math.max(0.01, Math.hypot((p.x - circle.x) * p.rect.w, (p.y - circle.y) * p.rect.h) / p.rect.h)) };
    render(); onChange(circle);
  });
  const end = () => { drag = null; };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(render) : null;
  if (ro) ro.observe(host);

  return {
    setActive(on) { active = on; svg.classList.toggle('active', on); if (!on) { suggestions = []; circle = null; } render(); },
    showSuggestions(list) { suggestions = list; circle = null; editable = false; render(); },
    showCircle(c, canEdit = true) { circle = c; editable = canEdit; suggestions = []; render(); },
    get circle() { return circle; },
    refresh: render,
    // Bildschirmpunkt fuer einen Anteil im Bild (fuer Tests und Hilfslinien).
    toScreen(nx, ny) { const { box, r } = rect(); return { x: box.left + r.x + nx * r.w, y: box.top + r.y + ny * r.h, scale: r.h }; },
    destroy() { if (ro) ro.disconnect(); svg.remove(); },
  };
}
