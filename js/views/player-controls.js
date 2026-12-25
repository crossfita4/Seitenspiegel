// Bedienelemente des Wiedergabegeraets.
//   Hauptleiste:  Live / Verzoegerung, Rueckblick, Zeichnen, Aufnahme auf dem Handy, Vollbild, Beenden
//   Rueckblick:   Abspielen / Pause, Einzelbild, Tempo, Zeitleiste, Speichern
//   Zeichnen:     Linie, Winkel, Rueckgaengig, Alles loeschen
// Im Live-Betrieb blenden sie sich nach einigen Sekunden aus.
import { h } from '../dom.js';
import { DELAY_MAX } from '../delay/queue.js';
import { SPEEDS } from '../delay/index.js';

const HIDE_AFTER_MS = 4000;
const LAST_KEY = 'seitenspiegel.last';
const LAST_OPTIONS = [10, 15, 20, 30];
const SPEED_LABEL = { 1: '1×', 0.5: '½×', 0.25: '¼×' };
const grp = (...kids) => h('div', { class: 'grp' }, ...kids);

function loadLast() { try { const n = Number(localStorage.getItem(LAST_KEY)); return LAST_OPTIONS.includes(n) ? n : 15; } catch (_) { return 15; } }
function fmtClock(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

export function createControls({ stage, delay, draw, setDelay, rec, onEnd }) {
  let timer = 0, toastTimer = 0, sliding = false, seekQueued = null;
  const btn = (act, label, onclick, cls = '') => h('button', { class: 'btn ' + cls, 'data-act': act, onclick }, label);

  // --- Hauptleiste ---
  const value = h('div', { class: 'value', 'aria-live': 'polite' });
  const live = btn('live', 'Live', () => setDelay(0));
  const minus = btn('minus', '\u2212', () => setDelay(delay.seconds - 1), 'step'); minus.setAttribute('aria-label', 'Eine Sekunde weniger');
  const plus = btn('plus', '+', () => setDelay(delay.seconds + 1), 'step'); plus.setAttribute('aria-label', 'Eine Sekunde mehr');
  const reviewBtn = btn('review', 'Rückblick', () => { if (!delay.enterReview()) toast('Noch kein Bild für den Rückblick.'); else rec.hold(); });
  const drawBtn = btn('draw', 'Zeichnen', () => toggleDraw());
  const recBtn = btn('rec', '● Aufnahme', () => rec.toggle(), 'recbtn');
  const lastSel = h('select', { 'data-act': 'last-sec', 'aria-label': 'Länge für «Letzte Sekunden speichern»' }, LAST_OPTIONS.map((n) => h('option', { value: n }, `Letzte ${n} s`)));
  lastSel.value = String(loadLast());
  const lastBtn = btn('last', '', () => rec.saveLast(Number(lastSel.value)));
  const lastPick = h('label', { class: 'btn sel', title: 'Länge wählen' }, h('span', { 'aria-hidden': 'true' }, '▾'), lastSel);
  const paintLast = () => { lastBtn.textContent = `Letzte ${lastSel.value} s`; lastBtn.setAttribute('aria-label', `Letzte ${lastSel.value} Sekunden auf dem Handy speichern`); };
  lastSel.addEventListener('change', () => { try { localStorage.setItem(LAST_KEY, lastSel.value); } catch (_) {} paintLast(); });
  paintLast();
  const full = btn('full', 'Vollbild', toggleFull);
  const end = btn('end', 'Beenden', onEnd, 'danger');
  const mainBar = h('div', { class: 'bar-row', 'data-bar': 'main' }, grp(live, minus, value, plus), grp(reviewBtn, drawBtn), grp(recBtn, lastBtn, lastPick), grp(full, end));

  // --- Rueckblick ---
  const backBtn = btn('review-exit', 'Zurück zu Live', () => { delay.exitReview(); rec.release(); });
  const playBtn = btn('play', '▶', () => delay.toggle(), 'step');
  const prevBtn = btn('prev', '◀ Bild', () => delay.step(-1));
  const nextBtn = btn('next', 'Bild ▶', () => delay.step(1));
  const speedBtns = SPEEDS.map((s) => btn('speed-' + s, SPEED_LABEL[s], () => delay.setSpeed(s)));
  const slider = h('input', { type: 'range', min: '0', max: '1000', step: '1', value: '1000', class: 'scrub', 'data-act': 'scrub', 'aria-label': 'Stelle im Rückblick' });
  const timeLabel = h('div', { class: 'value', 'data-time': '' });
  const drawBtn2 = btn('draw', 'Zeichnen', () => toggleDraw());
  const saveBtn = btn('save-held', 'Auf Handy speichern', () => rec.saveHeld(), 'primary');
  let wlToggle = null;
  const wlBtn = btn('wl', 'Hantelbahn', () => wlToggle && wlToggle());
  wlBtn.hidden = true;
  slider.addEventListener('input', () => {
    sliding = true;
    const r = delay.reviewState();
    seekQueued = r.start + (Number(slider.value) / 1000) * (r.end - r.start);
    delay.pause();
    requestAnimationFrame(() => { if (seekQueued !== null) { delay.seekTo(seekQueued); seekQueued = null; } });
  });
  slider.addEventListener('change', () => { sliding = false; });
  const reviewBar = h('div', { class: 'bar-row', 'data-bar': 'review', hidden: true }, grp(playBtn, prevBtn, nextBtn), grp(...speedBtns), h('div', { class: 'grp wide' }, slider, timeLabel), grp(wlBtn, drawBtn2, saveBtn, backBtn));

  // --- Zeichnen ---
  const lineBtn = btn('tool-line', 'Linie', () => draw.setTool('line'));
  const angleBtn = btn('tool-angle', 'Winkel', () => draw.setTool('angle'));
  const undoBtn = btn('undo', 'Rückgängig', () => draw.undo());
  const clearBtn = btn('clear', 'Alles löschen', () => draw.clear());
  const doneBtn = btn('draw-done', 'Fertig', () => toggleDraw(false), 'primary');
  const drawHint = h('div', { class: 'hint-text' });
  const drawBar = h('div', { class: 'bar-row drawbar', 'data-bar': 'draw', hidden: true }, grp(lineBtn, angleBtn), grp(undoBtn, clearBtn), grp(doneBtn), drawHint);

  const toastEl = h('div', { class: 'toast', role: 'status', hidden: true });
  const el = h('div', { class: 'controls' }, drawBar, mainBar, reviewBar);
  stage.append(toastEl);

  let drawOpen = false, recState = null, recSince = 0;

  function toggleDraw(on = !drawOpen) {
    drawOpen = on;
    draw.setTool(on ? (draw.tool || 'line') : null);
    update();
  }

  function toggleFull() {
    const d = document;
    if (d.fullscreenElement) { d.exitFullscreen().catch(() => {}); return; }
    const req = stage.requestFullscreen || stage.webkitRequestFullscreen;
    if (req) { try { const p = req.call(stage); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
  }
  if (!(stage.requestFullscreen || stage.webkitRequestFullscreen)) full.hidden = true;

  function toast(text, ms = 3500) {
    toastEl.textContent = text; toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
  }

  function wake() {
    el.classList.remove('idle');
    clearTimeout(timer);
    timer = setTimeout(() => { if (delay.mode !== 'review' && !drawOpen) el.classList.add('idle'); }, HIDE_AFTER_MS);
  }
  const onKey = (e) => {
    wake();
    if (delay.mode !== 'review' || e.target === slider) return;
    if (e.target && e.target.closest && e.target.closest('input, select, textarea')) return; // Tippen in Feldern steuert den Rückblick nicht
    if (e.key === ' ') { e.preventDefault(); delay.toggle(); }
    else if (e.key === 'ArrowLeft') delay.step(-1);
    else if (e.key === 'ArrowRight') delay.step(1);
  };
  ['pointerdown', 'pointermove', 'touchstart'].forEach((e) => stage.addEventListener(e, wake, { passive: true }));
  document.addEventListener('keydown', onKey);

  function update() {
    const sec = delay.seconds, mode = delay.mode, inReview = mode === 'review';
    mainBar.hidden = inReview; reviewBar.hidden = !inReview; drawBar.hidden = !drawOpen;
    value.textContent = sec > 0 ? `${sec} s` : 'Live';
    live.classList.toggle('on', sec === 0);
    minus.disabled = sec <= 0; plus.disabled = sec >= DELAY_MAX;
    drawBtn.classList.toggle('on', drawOpen); drawBtn2.classList.toggle('on', drawOpen);
    lineBtn.classList.toggle('on', draw.tool === 'line'); angleBtn.classList.toggle('on', draw.tool === 'angle');
    undoBtn.disabled = clearBtn.disabled = draw.count === 0 && !drawOpen;
    drawHint.textContent = draw.tool === 'angle' ? 'Drei Punkte tippen: Schenkel, Scheitel, Schenkel.' : draw.tool === 'line' ? 'Zwei Punkte tippen oder ziehen.' : '';
    if (inReview) {
      const r = delay.reviewState();
      playBtn.textContent = r.paused ? '▶' : '❚❚';
      playBtn.setAttribute('aria-label', r.paused ? 'Abspielen' : 'Pause');
      speedBtns.forEach((b, i) => b.classList.toggle('on', SPEEDS[i] === r.speed));
      const span = Math.max(1, r.end - r.start);
      if (!sliding) slider.value = String(Math.round(((r.pos - r.start) / span) * 1000));
      timeLabel.textContent = `\u2212${((r.end - r.pos) / 1000).toFixed(1).replace('.', ',')} s`;
    }
    // Aufnahme auf dem Handy
    const recording = !!(recState && recState.recording);
    recBtn.textContent = recording ? `■ Stopp ${fmtClock(performance.now() - recSince)}` : '● Aufnahme';
    recBtn.classList.toggle('on', recording);
    recBtn.disabled = !!recState && !recState.canRec;
    lastBtn.disabled = lastSel.disabled = saveBtn.disabled = !!recState && !recState.canLast;
    lastPick.classList.toggle('off', lastSel.disabled);
    if (drawOpen || inReview) el.classList.remove('idle');
  }
  const ticker = setInterval(update, 250);
  wake(); update();

  return {
    el, update, toast,
    // Weightlifting-Analyse ein- oder ausblenden; active markiert das offene Analysefeld.
    setWl({ enabled, onToggle, active }) {
      if (enabled !== undefined) wlBtn.hidden = !enabled;
      if (onToggle) wlToggle = onToggle;
      if (active !== undefined) wlBtn.classList.toggle('on', active);
    },
    setRecState(state) {
      const was = !!(recState && recState.recording);
      recState = state;
      if (state.recording && !was) recSince = performance.now();
      update();
    },
    destroy() { clearTimeout(timer); clearTimeout(toastTimer); clearInterval(ticker); document.removeEventListener('keydown', onKey); },
  };
}
