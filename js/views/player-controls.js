// Bedienelemente des Wiedergabegeraets: Live / Verzoegerung, Vollbild, Beenden.
// Sie blenden sich nach einigen Sekunden aus und kommen bei Beruehrung zurueck.
import { h } from '../dom.js';
import { DELAY_MAX, delayLabel } from '../delay/queue.js';

const HIDE_AFTER_MS = 4000;

export function createControls({ stage, getDelay, setDelay, onEnd }) {
  const value = h('div', { class: 'value', 'aria-live': 'polite' });
  const live = h('button', { class: 'btn', 'data-act': 'live', onclick: () => setDelay(0) }, 'Live');
  const minus = h('button', { class: 'btn step', 'data-act': 'minus', 'aria-label': 'Eine Sekunde weniger', onclick: () => setDelay(getDelay() - 1) }, '\u2212');
  const plus = h('button', { class: 'btn step', 'data-act': 'plus', 'aria-label': 'Eine Sekunde mehr', onclick: () => setDelay(getDelay() + 1) }, '+');
  const full = h('button', { class: 'btn', 'data-act': 'full', onclick: toggleFull }, 'Vollbild');
  const end = h('button', { class: 'btn danger', 'data-act': 'end', onclick: onEnd }, 'Beenden');
  const el = h('div', { class: 'controls' }, live, h('div', { class: 'spacer' }), minus, value, plus, h('div', { class: 'spacer' }), full, end);
  let timer = 0;

  function toggleFull() {
    const d = document;
    if (d.fullscreenElement) { d.exitFullscreen().catch(() => {}); return; }
    const req = stage.requestFullscreen || stage.webkitRequestFullscreen;
    if (req) { try { const p = req.call(stage); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
  }
  if (!(stage.requestFullscreen || stage.webkitRequestFullscreen)) full.hidden = true;

  function wake() {
    el.classList.remove('idle');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.add('idle'), HIDE_AFTER_MS);
  }
  const events = ['pointerdown', 'pointermove', 'keydown', 'touchstart'];
  events.forEach((e) => stage.addEventListener(e, wake, { passive: true }));
  document.addEventListener('keydown', wake);
  wake();

  return {
    el,
    update(sec) {
      value.textContent = sec > 0 ? `${sec} s` : 'Live';
      live.classList.toggle('on', sec === 0);
      minus.disabled = sec <= 0;
      plus.disabled = sec >= DELAY_MAX;
      el.dataset.label = delayLabel(sec);
    },
    destroy() { clearTimeout(timer); document.removeEventListener('keydown', wake); },
  };
}
