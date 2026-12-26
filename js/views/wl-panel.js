// Weightlifting-Analyse im Rueckblick: Scheibe markieren, verfolgen, Hantelbahn
// zeigen, Messwerte, Kurve, Bild speichern und Liste der letzten Lifts.
// Wird nur geladen, wenn die Funktion eingeschaltet ist.
import { h, clear } from '../dom.js';
import { loadSettings, saveSettings } from '../wl/settings.js';
import { openFrames } from '../wl/frames.js';
import { frameAt, suggestIn, fitAtTap, confirmAt, locateMark, runAnalysis } from '../wl/analysis.js';
import { analyze, indexAt } from '../wl/kinematics.js';
import { lostRatio } from '../wl/tracker.js';
import { createMarkLayer } from '../wl/mark.js';
import { createPathOverlay, RAMP_CSS } from '../wl/overlay.js';
import { createChart } from '../wl/chart.js';
import { createHistory } from '../wl/history.js';
import { makeSnapshot } from '../wl/snapshot.js';
import { saveBlob, stamp } from '../export.js';

const PARAMS = {
  v: { label: 'Geschwindigkeit', unit: 'm/s' },
  h: { label: 'Höhe', unit: 'cm' },
  dx: { label: 'Abweichung vom Lot', unit: 'cm' },
  F: { label: 'Kraft', unit: 'N', needsWeight: true },
  P: { label: 'Leistung', unit: 'W', needsWeight: true },
};
const SMALL_PLATE = 0.05; // Scheibendurchmesser als Anteil der Bildhoehe
const num = (v, d = 0) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(d).replace('.', ',').replace(/^-/, '\u2212'));
const clock = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };

export function createWlPanel({ stage, media, canvas, delay, controls, hooks, mediaSize }) {
  let settings = loadSettings();
  let enabled = true, open = false, phase = 'idle', mark = null, circle = null, frame = null, reader = null, readerFor = 0;
  let result = null, manual = null, abort = null, showPath = true, colorBySpeed = false, param = 'v', raf = 0, lastPos = null, restartTimer = 0, markPos = null;
  const history = createHistory();
  const wlHooks = (hooks.wl = { phase, open: false });

  const markLayer = createMarkLayer({ host: media, getMediaSize: mediaSize, onTap: tapAt, onPick: (i) => choose(wlHooks.suggestions[i]), onChange: (c) => { circle = c; paintMarkBox(); } });
  const overlay = createPathOverlay({ host: media, getMediaSize: mediaSize });
  const chart = createChart({ onSeek: seek });

  // --- Aufbau des Analysefelds ---
  const notice = h('p', { class: 'wl-notice', role: 'status' });
  const markText = h('p', {});
  const useBtn = h('button', { class: 'btn primary', 'data-act': 'wl-use', onclick: confirm }, 'Übernehmen');
  const boxMark = h('div', { class: 'wl-box', 'data-box': 'mark', hidden: true }, markText, h('div', { class: 'row left' }, useBtn, h('button', { class: 'btn', 'data-act': 'wl-cancel', onclick: close }, 'Abbrechen')));
  const bar = h('div', { class: 'wl-progress' }, h('div', {}));
  const trackText = h('p', {}, 'Scheibe wird verfolgt …');
  const boxTrack = h('div', { class: 'wl-box', 'data-box': 'track', hidden: true }, trackText, bar, h('div', { class: 'row left' }, h('button', { class: 'btn', 'data-act': 'wl-stop', onclick: () => { if (abort) abort.abort(); } }, 'Abbrechen')));
  const failText = h('p', {});
  const boxFail = h('div', { class: 'wl-box', 'data-box': 'fail', hidden: true }, failText, h('div', { class: 'row left' }, h('button', { class: 'btn primary', 'data-act': 'wl-remark', onclick: remark }, 'Neu markieren')));

  const weight = h('input', { type: 'text', inputmode: 'decimal', class: 'field', 'data-act': 'wl-weight', placeholder: '–', 'aria-label': 'Hantelgewicht in Kilogramm' });
  weight.addEventListener('change', () => { settings = saveSettings({ barKg: weight.value }); weight.value = settings.barKg == null ? '' : String(settings.barKg).replace('.', ','); compute(); });
  const tiles = h('div', { class: 'wl-tiles' });
  const select = h('select', { class: 'field wide', 'data-act': 'wl-param', 'aria-label': 'Wert der Kurve' });
  select.addEventListener('change', () => { param = select.value; paintChart(); });
  const legend = h('div', { class: 'wl-legend', hidden: true });
  const pathBtn = h('button', { class: 'btn', 'data-act': 'wl-path', onclick: () => { showPath = !showPath; paintOverlay(); paintToggles(); } });
  const colorBtn = h('button', { class: 'btn', 'data-act': 'wl-color', onclick: () => { colorBySpeed = !colorBySpeed; paintOverlay(); paintToggles(); } });
  const sectionInfo = h('span', { class: 'small', 'data-section': '' });
  const list = h('div', { class: 'wl-list' });
  const boxResult = h('div', { class: 'wl-box', 'data-box': 'result', hidden: true },
    h('label', { class: 'setting' }, h('span', {}, 'Hantelgewicht'), h('span', { class: 'with-unit' }, weight, 'kg')),
    tiles,
    h('p', { class: 'small' }, 'Schätzwerte aus dem Bild. Tippe auf einen Höchstwert, um an den Moment zu springen.'),
    select, chart.el,
    h('div', { class: 'row left' },
      h('button', { class: 'btn', 'data-act': 'wl-from', onclick: () => setBound('i0') }, 'Beginn hier'),
      h('button', { class: 'btn', 'data-act': 'wl-to', onclick: () => setBound('i1') }, 'Ende hier'),
      h('button', { class: 'btn', 'data-act': 'wl-auto', onclick: () => { manual = null; compute(); } }, 'Automatisch')),
    sectionInfo,
    h('div', { class: 'row left' }, pathBtn, colorBtn), legend,
    h('div', { class: 'row left' },
      h('button', { class: 'btn primary', 'data-act': 'wl-save', onclick: saveImage }, 'Bild speichern'),
      h('button', { class: 'btn', 'data-act': 'wl-remark', onclick: remark }, 'Scheibe neu markieren')),
  );
  const el = h('aside', { class: 'wl-panel', hidden: true, 'aria-label': 'Hantelbahn' },
    h('div', { class: 'head' }, h('h2', {}, 'Hantelbahn'), h('button', { class: 'btn', 'data-act': 'wl-close', onclick: close }, 'Schliessen')),
    notice, boxMark, boxTrack, boxFail, boxResult,
    h('h3', {}, 'Letzte Lifts'), list,
  );
  stage.append(el);

  function setPhase(p) {
    phase = p; wlHooks.phase = p; (wlHooks.phases = wlHooks.phases || []).push(p);
    boxMark.hidden = !(p === 'suggest' || p === 'adjust');
    boxTrack.hidden = !(p === 'locating' || p === 'tracking');
    boxFail.hidden = p !== 'failed';
    boxResult.hidden = p !== 'result';
    markLayer.setActive(p === 'suggest' || p === 'adjust');
    if (p !== 'result') overlay.set(null);
  }
  const say = (text) => { notice.textContent = text; notice.hidden = !text; wlHooks.notice = text; };

  function getReader() {
    if (!reader || readerFor !== delay.reviewId) { if (reader) reader.close(); reader = openFrames(delay); readerFor = delay.reviewId; }
    return reader;
  }

  // --- Markieren ---
  async function startMarking(text = '') {
    setPhase('suggest'); say(text);
    wlHooks.suggestions = null; circle = null; markLayer.showSuggestions([]); paintMarkBox();
    markPos = delay.reviewState().pos; // vor pause(): dessen Meldung darf kein neues Ansetzen ausloesen
    delay.pause();
    try { frame = (await frameAt(getReader(), markPos)).frame; } catch (_) { frame = null; }
    if (phase !== 'suggest' || !frame) return;
    const sugg = suggestIn(frame);
    wlHooks.suggestions = sugg;
    markLayer.showSuggestions(sugg);
    circle = null;
    paintMarkBox();
  }
  function paintMarkBox() {
    const n = (wlHooks.suggestions || []).length;
    if (phase === 'suggest') markText.textContent = n ? 'Tippe auf den Kreis um die Hantelscheibe. Stimmt keiner, tippe auf die Mitte der Scheibe.' : 'Tippe auf die Mitte der Hantelscheibe.';
    else if (phase === 'adjust') {
      const small = circle && circle.r * 2 < SMALL_PLATE;
      markText.textContent = (small ? 'Die Scheibe ist im Bild sehr klein, die Messung wird ungenau. Geh mit der Kamera näher heran. ' : '') + 'Liegt der Kreis auf dem Scheibenrand? Ziehe an der Mitte zum Verschieben, am Punkt rechts zum Vergrössern.';
      wlHooks.smallPlate = !!small;
    }
    useBtn.hidden = phase !== 'adjust';
    wlHooks.circle = circle;
  }
  function choose(c) { if (!c) return; circle = { x: c.x, y: c.y, r: c.r }; setPhase('adjust'); markLayer.showCircle(circle, true); say(''); paintMarkBox(); }
  function tapAt(n) {
    if (!frame || (phase !== 'suggest' && phase !== 'adjust')) return;
    const c = fitAtTap(frame, n.x, n.y);
    choose(c || { x: n.x, y: n.y, r: 0.05 });
    if (!c) say('Hier hat die App keinen Kreis gefunden. Passe den Kreis von Hand an.');
  }
  function confirm() {
    if (!circle || !frame) return;
    const hit = confirmAt(frame, circle);
    if (!hit) { say('An dieser Stelle findet die App keinen Kreis in dieser Grösse. Lege den Kreis genau auf den Scheibenrand.'); return; }
    mark = { x: hit.x, y: hit.y, r: circle.r, score: hit.score, t: frame.t, aspect: frame.w / frame.h };
    track(mark);
  }
  function remark() { mark = null; result = null; manual = null; startMarking(); }

  // --- Verfolgen ---
  async function track(at) {
    setPhase('tracking'); say(''); trackText.textContent = 'Scheibe wird verfolgt …';
    abort = new AbortController();
    const t0 = performance.now();
    try {
      const out = await runAnalysis({ reader: getReader(), mark: at, signal: abort.signal, onProgress: (f) => { bar.firstChild.style.width = `${Math.round(f * 100)}%`; wlHooks.progress = f; } });
      if (!open || delay.mode !== 'review') return;
      wlHooks.trackMs = Math.round(performance.now() - t0);
      result = { reviewId: delay.reviewId, samples: out.samples, w: out.w, h: out.h, r: out.r, kind: delay.kind, time: Date.now() };
      wlHooks.radius = { mark: at.r, used: out.r };
      manual = null;
      compute();
    } catch (e) {
      if (e && e.name === 'AbortError') { setPhase('idle'); say('Abgebrochen.'); close(); return; }
      if (e && e.code === 'mark') { mark = null; startMarking('Die Scheibe wurde an der Markierung nicht gefunden. Bitte neu markieren.'); return; }
      fail('Die Auswertung ist fehlgeschlagen. Bitte neu markieren.');
    } finally { abort = null; }
  }
  function fail(text) { setPhase('failed'); failText.textContent = text; wlHooks.fail = text; }

  // --- Rechnen und Anzeigen ---
  function compute() {
    if (!result) return;
    const a = analyze(result.samples, { plateCm: settings.plateCm, barKg: settings.barKg, w: result.w, h: result.h, r: result.r }, manual);
    result.analysis = a;
    if (!a.ok) return fail('Scheibe nicht sicher gefunden.');
    // Ohne erkannten Lift zaehlt der ganze Rueckblick, sonst der Auswertungsabschnitt.
    const lost = a.flags.noLift ? lostRatio(result.samples) : lostRatio(result.samples, a.section.i0, a.section.i1);
    wlHooks.lostRatio = lost;
    if (lost > 0.5) return fail('Scheibe nicht sicher gefunden. Achte darauf, dass sie nicht verdeckt wird, und markiere sie neu.');
    setPhase('result');
    const notes = [];
    if (a.flags.noLift) notes.push('Kein Lift erkannt (weniger als 20 cm Hub). Die Bahn wird gezeigt; setze Beginn und Ende von Hand.');
    if (lost > 0) notes.push('Scheibe zeitweise nicht gefunden: Dort hat die Bahn eine Lücke.');
    if (a.flags.implausible) notes.push('Unsichere Messung: Die berechnete Geschwindigkeit ist unplausibel hoch (über 6 m/s). Prüfe den Scheibendurchmesser und die Markierung.');
    if (result.kind === 'frames') notes.push('Dieser Browser liefert weniger Bilder pro Sekunde: geringere Genauigkeit.');
    say(notes.join(' '));
    if (a.metrics) history.add({ id: result.reviewId, time: result.time, barKg: settings.barKg, m: a.metrics, unsure: !!a.flags.implausible });
    paintResult();
  }

  function seek(t) { delay.pause(); delay.seekTo(t); }
  function tile(key, label, value, unit, at) {
    const b = h(at != null ? 'button' : 'div', { class: 'wl-tile', 'data-tile': key }, h('span', { class: 'k' }, label), h('span', { class: 'v' }, value, unit ? h('small', {}, ' ' + unit) : null));
    if (at != null) { b.addEventListener('click', () => seek(at)); b.setAttribute('aria-label', `${label}: ${value} ${unit}. Zum Moment springen.`); }
    return b;
  }
  function paintResult() {
    const a = result.analysis, m = a.metrics;
    weight.value = settings.barKg == null ? '' : String(settings.barKg).replace('.', ',');
    clear(tiles);
    tiles.classList.toggle('unsure', !!a.flags.implausible); // unplausible Werte nicht als Tatsache zeigen
    const need = settings.barKg == null;
    tiles.append(
      tile('height', 'Höhe', m ? num(m.maxHeightCm) : '–', 'cm', m ? m.at.maxHeight : null),
      tile('vmax', 'Höchstgeschwindigkeit', m ? num(m.vMax, 2) : '–', 'm/s', m ? m.at.vMax : null),
      tile('vmean', 'Ø aufwärts', m ? num(m.vMean, 2) : '–', 'm/s'),
      tile('fmax', 'Kraft max.', m && !need ? num(m.fMax) : '–', 'N', m && !need ? m.at.fMax : null),
      tile('pmax', 'Leistung max.', m && !need ? num(m.pMax) : '–', 'W', m && !need ? m.at.pMax : null),
      tile('pmean', 'Ø Leistung', m && !need ? num(m.pMean) : '–', 'W'),
      tile('dev', 'Abweichung vom Lot', m ? `← ${num(m.devLeftCm, 1)} · → ${num(m.devRightCm, 1)}` : '–', 'cm'),
    );
    if (need) tiles.append(h('p', { class: 'small wl-need' }, 'Für Kraft und Leistung das Hantelgewicht eintragen.'));
    clear(select);
    for (const [k, p] of Object.entries(PARAMS)) if (!p.needsWeight || !need) select.append(h('option', { value: k }, `${p.label} (${p.unit})`));
    if (PARAMS[param].needsWeight && need) param = 'v';
    select.value = param;
    const s = result.samples, sec = a.section;
    sectionInfo.textContent = `Auswertungsabschnitt: ${num((s[sec.i1].t - s[sec.i0].t) / 1000, 2)} s, ${sec.auto ? 'automatisch gewählt' : 'von Hand gesetzt'}.`;
    paintChart(); paintOverlay(); paintToggles(); paintList();
    wlHooks.result = { metrics: m, flags: a.flags, section: { t0: s[sec.i0].t, t1: s[sec.i1].t, auto: sec.auto }, count: s.length, barKg: settings.barKg, plateCm: settings.plateCm };
  }
  function paintChart() {
    const a = result.analysis, sec = a.section, pad = 30, p = PARAMS[param];
    const points = [];
    for (let i = Math.max(0, sec.i0 - pad); i <= Math.min(a.series.length - 1, sec.i1 + pad); i++) { const e = a.series[i]; if (e && e[param] != null) points.push({ t: e.t, s: e.s, y: e[param] }); }
    chart.set({ points, unit: p.unit, label: p.label, section: { s0: 0, s1: a.series[sec.i1] ? a.series[sec.i1].s : 0 } });
    wlHooks.chart = { param, points: points.length };
  }
  function paintOverlay() {
    const a = result.analysis, sec = a.section;
    let vMax = 0; const speeds = a.series.map((e) => (e ? e.v : 0));
    for (let i = sec.i0; i <= sec.i1; i++) vMax = Math.max(vMax, Math.abs(speeds[i] || 0));
    overlay.set({ samples: result.samples, path: a.path, section: sec, speeds, vMax, colorBySpeed, visible: showPath });
    legend.hidden = !(colorBySpeed && showPath);
    clear(legend);
    legend.append(h('span', {}, '0'), Object.assign(h('i', {}), { style: `background:${RAMP_CSS}` }), h('span', {}, `${num(vMax, 2)} m/s`), h('span', { class: 'small' }, 'langsam bis schnell'));
    lastPos = null;
  }
  function paintToggles() {
    pathBtn.textContent = showPath ? 'Bahn ausblenden' : 'Bahn einblenden';
    colorBtn.textContent = colorBySpeed ? 'Einfärbung aus' : 'Nach Tempo einfärben';
    colorBtn.disabled = !showPath;
    wlHooks.showPath = showPath; wlHooks.colorBySpeed = colorBySpeed;
  }
  function paintList() {
    clear(list);
    const items = history.list();
    wlHooks.history = items.map((e) => ({ id: e.id, barKg: e.barKg, ...e.m }));
    if (!items.length) { list.append(h('p', { class: 'small' }, 'Noch keine Auswertung in dieser Sitzung.')); return; }
    const table = h('table', { class: 'wl-table' }, h('tr', {}, ...['Zeit', 'kg', 'Höhe cm', '← / → cm', 'v max m/s', 'P max W', ''].map((t) => h('th', {}, t))));
    for (const e of items) {
      table.append(h('tr', { 'data-lift': e.id },
        h('td', {}, clock(e.time) + (e.unsure ? ' ?' : '')), h('td', {}, e.barKg == null ? '–' : num(e.barKg, e.barKg % 1 ? 1 : 0)), h('td', {}, num(e.m.maxHeightCm)),
        h('td', {}, `${num(e.m.devLeftCm, 1)} / ${num(e.m.devRightCm, 1)}`), h('td', {}, num(e.m.vMax, 2)), h('td', {}, e.m.pMax == null ? '–' : num(e.m.pMax)),
        h('td', {}, h('button', { class: 'link', 'data-act': 'wl-del', 'aria-label': 'Eintrag löschen', onclick: () => { history.remove(e.id); paintList(); } }, '✕'))));
    }
    list.append(table);
  }
  function setBound(which) {
    if (!result) return;
    const sec = result.analysis.section, i = indexAt(result.samples, delay.reviewState().pos);
    const next = { i0: sec.i0, i1: sec.i1, [which]: i };
    if (next.i1 - next.i0 < 3 || !result.samples[next.i0].ok || !result.samples[next.i1].ok) { say('Hier lässt sich keine Grenze setzen: Der Abschnitt wäre zu kurz oder die Scheibe ist dort nicht gefunden.'); return; }
    manual = next; compute();
  }
  async function saveImage() {
    if (!result) return;
    const a = result.analysis, m = a.metrics, d = new Date(), kg = (v) => num(v, v % 1 ? 1 : 0);
    const lines = [`Seitenspiegel · ${d.toLocaleDateString('de-CH')} ${clock(d.getTime()).slice(0, 5)}`, `${settings.barKg == null ? 'Gewicht –' : kg(settings.barKg) + ' kg'} · Scheibe ${kg(settings.plateCm)} cm`];
    if (m) {
      lines.push(`Höhe ${num(m.maxHeightCm)} cm`, `Lot ← ${num(m.devLeftCm, 1)} / → ${num(m.devRightCm, 1)} cm`, `v max ${num(m.vMax, 2)} m/s`, `Ø aufwärts ${num(m.vMean, 2)} m/s`);
      if (settings.barKg != null) lines.push(`Kraft max ${num(m.fMax)} N`, `Leistung max ${num(m.pMax)} W`);
    }
    lines.push('Schätzwerte');
    const start = a.path[a.section.i0] || result.samples[a.section.i0];
    const shot = await makeSnapshot({ frame: canvas, drawOverlay: (ctx, W, H) => overlay.drawTo(ctx, W, H), lines, avoidX: start && start.x != null ? start.x : 0 });
    wlHooks.snapshotBox = shot.box;
    wlHooks.saved = await saveBlob(shot.blob, `Seitenspiegel Hantelbahn ${stamp()}.png`, 'image/png');
  }

  // Punkt auf der Bahn und Marke in der Kurve folgen der Stelle des Rueckblicks.
  function tick() {
    raf = requestAnimationFrame(tick);
    if (!open || phase !== 'result' || delay.mode !== 'review') return;
    const pos = delay.reviewState().pos;
    if (pos === lastPos) return;
    lastPos = pos; overlay.setCursor(pos); chart.setCursor(pos);
  }

  async function begin() {
    if (delay.mode !== 'review') return;
    if (result && result.reviewId === delay.reviewId) { compute(); return; }
    result = null; manual = null;
    if (mark) {
      setPhase('locating'); say(''); trackText.textContent = 'Scheibe wird gesucht …'; bar.firstChild.style.width = '0%';
      let at = null;
      try { at = await locateMark(getReader(), mark); } catch (_) { at = null; }
      if (!open || delay.mode !== 'review') return;
      if (at) { mark = { ...mark, x: at.x, y: at.y, t: at.t, score: Math.max(at.score, mark.score * 0.8) }; return track({ ...at, r: mark.r }); }
      mark = null;
      return startMarking('Die Scheibe ist nicht mehr an der gemerkten Stelle. Bitte neu markieren.');
    }
    startMarking();
  }
  function show() {
    if (open || !enabled) return;
    open = true; wlHooks.open = true; el.hidden = false; fitBar(); stage.classList.add('wl-open'); controls.setWl({ active: true });
    if (!raf) raf = requestAnimationFrame(tick);
    begin();
  }
  function close() {
    if (abort) abort.abort();
    open = false; wlHooks.open = false; el.hidden = true; stage.classList.remove('wl-open'); controls.setWl({ active: false });
    markLayer.setActive(false); overlay.set(null);
    if (phase !== 'result') setPhase('idle');
    cancelAnimationFrame(raf); raf = 0; clearTimeout(restartTimer);
  }

  // Solange das Analysefeld offen ist, liegt das Bild ueber der Bedienleiste statt
  // darunter: Die Hantel steht am Boden, also am unteren Bildrand.
  const fitBar = () => stage.style.setProperty('--wl-bar', `${controls.el.offsetHeight}px`);
  const barWatch = typeof ResizeObserver === 'function' ? new ResizeObserver(fitBar) : null;
  if (barWatch) barWatch.observe(controls.el);

  setPhase('idle'); say(''); paintToggles(); paintList();
  Object.assign(wlHooks, {
    toScreen: (nx, ny) => markLayer.toScreen(nx, ny), path: () => overlay.screen(), chartX: (t) => chart.screenX(t), history: [],
    mark: () => mark, samples: () => (result ? result.samples : null), series: () => (result && result.analysis ? result.analysis.series : null),
  });

  return {
    toggle() { open ? close() : show(); },
    setEnabled(on) { enabled = on; if (!on) close(); },
    onSettings(s) { settings = s; if (open && result && phase === 'result') compute(); },
    // Rueckblick verlassen: Feld schliessen. Stelle geaendert waehrend des Markierens: neu ansetzen.
    onDelayChange() {
      if (delay.mode !== 'review') { if (reader) { reader.close(); reader = null; } if (open) close(); if (phase === 'result') setPhase('idle'); return; }
      if (open && (phase === 'suggest' || phase === 'adjust') && delay.reviewState().pos !== markPos) { clearTimeout(restartTimer); restartTimer = setTimeout(() => { if (open && (phase === 'suggest' || phase === 'adjust') && delay.mode === 'review' && delay.reviewState().pos !== markPos) startMarking(); }, 250); }
    },
    destroy() { close(); if (barWatch) barWatch.disconnect(); history.clear(); markLayer.destroy(); overlay.destroy(); el.remove(); if (reader) reader.close(); delete hooks.wl; },
  };
}
