// Wiedergabegeraet: eroeffnet die Sitzung, zeigt Kopplung, dann das Bild.
import { h, clear } from '../dom.js';
import { Session } from '../session.js';
import { createSignal } from '../signal/index.js';
import { PlayerLink } from '../rtc.js';
import { iceConfig } from '../ice.js';
import { joinUrl } from '../router.js';
import { createDelay } from '../delay/index.js';
import { clampDelay, delayLabel } from '../delay/queue.js';
import { createDrawLayer } from '../draw.js';
import { createStatus, NO_CONNECTION_TEXT } from '../status.js';
import { createWakeLock } from '../wakelock.js';
import { createControls } from './player-controls.js';
import { renderPair, renderPairBusy, renderPairError } from './player-pair.js';
import { waitBrightness } from '../probe.js';

const DELAY_KEY = 'seitenspiegel.delay';
function wlEnabled() { try { return JSON.parse(localStorage.getItem('seitenspiegel.wl') || '{}').enabled === true; } catch (_) { return false; } }
function loadDelay() { try { return clampDelay(localStorage.getItem(DELAY_KEY)); } catch (_) { return 0; } }
function saveDelay(s) { try { localStorage.setItem(DELAY_KEY, String(s)); } catch (_) {} }

export function mountPlayer(root, route, { goHome }) {
  const wake = createWakeLock();
  let session = null, signal = null, link = null, delay = null, status = null, controls = null, draw = null, wl = null, ackTimer = 0;
  let expiry = 0, fillTimer = 0, disposed = false, stageEls = null;
  const hooks = (window.__ssp = { role: 'player', view: 'start', state: '', wake, ended: null });

  async function openSession() {
    clearInterval(expiry);
    if (signal) signal.close();
    session = new Session();
    hooks.session = session;
    renderPairBusy(root, 'Sitzung wird vorbereitet …');
    hooks.view = 'pair-wait';
    for (let attempt = 0; attempt < 6 && !disposed; attempt++) {
      signal = createSignal(route.signal, { peerServer: route.peer });
      try {
        await signal.open(session.code, 'player');
        if (disposed) { signal.close(); return; }
        listen();
        return;
      } catch (e) {
        if (e.reason === 'code-taken') { session.rotate(); continue; } // Code schon vergeben: naechsten nehmen
        break;
      }
    }
    if (disposed) return;
    hooks.view = 'pair-error';
    renderPairError(root, {
      text: 'Der Kopplungsdienst ist gerade nicht erreichbar. Prüfe die Internetverbindung und versuche es erneut.',
      onRetry: openSession, onBack: goHome,
    });
  }

  function listen() {
    link = new PlayerLink({
      signal, session, config: iceConfig(route),
      onJoined: showStage,
      onStream: (stream) => { if (stageEls) { stageEls.video.srcObject = stream; stageEls.video.play().catch(() => {}); } },
      onState: (s) => { hooks.state = s; if (status) status.set(s); },
      onEnded: () => showEnded('Das Aufnahmegerät hat die Sitzung beendet.'),
      onControl: onRecMessage,
    });
    link.start();
    hooks.link = link;
    showPair();
    // Ein offener Code ohne Beitritt verfaellt nach 10 Minuten.
    expiry = setInterval(() => { if (session.state === 'offen' && session.msUntilExpiry() === 0) openSession(); }, 1000);
  }

  // Rueckmeldung des Handys: Stand der Aufnahme und Ergebnis eines Befehls.
  function onRecMessage(m) {
    clearTimeout(ackTimer);
    hooks.rec = m.state || hooks.rec;
    if (!controls) return;
    if (m.state) controls.setRecState(m.state);
    const e = m.event;
    if (!e) return;
    hooks.recEvent = e;
    if (e.type === 'saved') controls.toast(`Auf dem Handy gespeichert: ${e.sec} s`);
    else if (e.type === 'started') controls.toast('Aufnahme läuft auf dem Handy.');
    else if (e.type === 'error') controls.toast(e.text, 5000);
  }

  // Befehl an das Handy schicken; ohne Antwort einen Hinweis zeigen.
  function command(cmd, extra = {}, { expectReply = true, pending = '' } = {}) {
    if (!link) return;
    link.sendControl({ t: 'ctl', cmd, ...extra });
    if (pending && controls) controls.toast(pending, 6000);
    if (!expectReply) return;
    clearTimeout(ackTimer);
    ackTimer = setTimeout(() => { if (controls) controls.toast('Keine Antwort vom Handy. Ist es noch verbunden?', 5000); }, 5000);
  }
  const rec = {
    toggle: () => command(hooks.rec && hooks.rec.recording ? 'rec-stop' : 'rec-start', {}, { pending: hooks.rec && hooks.rec.recording ? 'Aufnahme wird gespeichert …' : '' }),
    saveLast: (sec) => command('save-last', { sec }, { pending: `Letzte ${sec} s werden gespeichert …` }),
    saveHeld: () => command('save-held', {}, { pending: 'Rückblick wird gespeichert …' }),
    hold: () => command('hold', {}, { expectReply: false }),
    release: () => command('release', {}, { expectReply: false }),
  };

  function showPair() {
    hooks.view = 'pair';
    hooks.code = session.code;
    hooks.joinUrl = joinUrl(location.origin, location.pathname, location.search, session.code);
    renderPair(root, { code: session.code, url: hooks.joinUrl, onBack: goHome });
  }

  function showStage() {
    clearInterval(expiry);
    clear(root);
    const video = h('video', { autoplay: true, playsInline: true, muted: true, 'aria-label': 'Bild vom Aufnahmegerät' });
    video.setAttribute('playsinline', ''); video.muted = true;
    const canvas = h('canvas', { hidden: true, 'aria-label': 'Verzögertes Bild' });
    const pill = h('div', { class: 'pill', role: 'status' });
    const badge = h('div', { class: 'badge', 'data-badge': '' });
    const note = h('div', { class: 'center-note', hidden: true }, h('div', {}));
    const media = h('div', { class: 'media' }, video, canvas); // Bildflaeche; Zeichnungen und Hantelbahn liegen darin
    const gear = h('button', { class: 'gear', 'data-act': 'settings', 'aria-label': 'Einstellungen', onclick: openSettingsDialog }, '⚙');
    const stage = h('section', { class: 'stage', 'data-view': 'stage' }, media, h('div', { class: 'hud' }, h('div', { class: 'hud-left' }, pill, gear), badge), note);
    stageEls = { video, canvas, note, badge };
    let stuck = false;
    const paintNote = () => {
      const fill = delay ? delay.fillingMs() : 0;
      let text = '';
      if (stuck) text = NO_CONNECTION_TEXT;
      else if (status && status.state === 'verbinde') text = 'Warte auf das Bild vom Aufnahmegerät …';
      else if (delay && delay.mode === 'review') text = '';
      else if (fill > 0) text = `Verzögertes Bild in ${Math.ceil(fill / 1000)} …`;
      note.firstChild.textContent = text;
      note.hidden = !text;
      hooks.note = text;
    };
    status = createStatus(pill, { onStuck: () => { stuck = true; paintNote(); }, onUnstuck: () => { stuck = false; paintNote(); } });
    const visible = () => (canvas.hidden ? video : canvas);
    const mediaSize = () => { const el = visible(); return { w: el.videoWidth || el.width, h: el.videoHeight || el.height }; };
    draw = createDrawLayer({ host: media, getMediaSize: mediaSize, onChange: () => { if (controls) controls.update(); } });
    const paintBadge = () => {
      const st = delay.state();
      let text = delayLabel(st.seconds);
      if (st.mode === 'review') text = st.paused ? 'STANDBILD' : st.speed === 1 ? 'RÜCKBLICK' : `ZEITLUPE ${st.speed === 0.5 ? '½' : '¼'}×`;
      badge.textContent = text;
      badge.dataset.live = String(st.mode === 'live');
      badge.dataset.mode = st.mode;
      hooks.mode = st.mode;
    };
    delay = createDelay({ video, canvas, force: route.engine === 'frames' ? 'frames' : null, onChange: () => { paintBadge(); if (controls) controls.update(); draw.refresh(); paintNote(); if (wl) wl.onDelayChange(); } });
    const applyDelay = (sec) => {
      const s = delay.setDelay(sec);
      saveDelay(s);
      hooks.delay = s;
      paintNote();
    };
    controls = createControls({ stage, delay, draw, setDelay: applyDelay, rec, onEnd: () => { link.end(); showEnded('Sitzung beendet.'); } });
    stage.append(controls.el);
    video.addEventListener('resize', () => draw.refresh());

    // Weightlifting-Analyse: wird nur geladen, wenn sie eingeschaltet ist.
    async function applyWl(on) {
      hooks.wlEnabled = on;
      if (on && !wl) {
        const { createWlPanel } = await import('./wl-panel.js');
        if (!stageEls || wl) return;
        wl = createWlPanel({ stage, media, video, canvas, delay, controls, hooks, mediaSize });
      }
      if (wl) wl.setEnabled(on);
      controls.setWl({ enabled: on, onToggle: () => wl && wl.toggle() });
    }
    async function openSettingsDialog() {
      const { openSettings } = await import('./settings.js');
      openSettings(stage, { onChange: (s) => { applyWl(s.enabled); if (wl) wl.onSettings(s); } });
    }
    if (wlEnabled()) applyWl(true);
    root.append(stage);
    applyDelay(loadDelay());
    fillTimer = setInterval(paintNote, 250);
    const origSet = status.set;
    status.set = (s) => { origSet(s); paintNote(); };
    status.set(hooks.state || 'verbinde');
    wake.on();
    hooks.view = 'stage';
    command('state', {}, { expectReply: false }); // Stand der Aufnahme beim Handy abholen
    Object.assign(hooks, {
      video, canvas, setDelay: applyDelay, stats: () => delay.stats(), review: delay, draw,
      toast: () => { const t = stage.querySelector('.toast'); return t && !t.hidden ? t.textContent : ''; },
      visible,
      waitBright: (bright = true, timeoutMs = 20000) => waitBrightness(() => (canvas.hidden ? video : canvas), { bright, timeoutMs }),
      box: () => { const el = canvas.hidden ? video : canvas; const r = el.getBoundingClientRect(); return { w: r.width, h: r.height, vw: el.videoWidth || el.width, vh: el.videoHeight || el.height, sw: innerWidth, sh: innerHeight }; },
      audioTracks: () => (video.srcObject ? video.srcObject.getAudioTracks().length : 0),
    });
  }

  function teardownStage() {
    clearInterval(fillTimer);
    if (status) status.stop();
    if (delay) delay.stop();
    if (controls) controls.destroy();
    if (wl) { wl.destroy(); wl = null; }
    if (draw) draw.destroy();
    clearTimeout(ackTimer);
    if (stageEls && stageEls.video) stageEls.video.srcObject = null;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    wake.off();
    stageEls = null; delay = null; status = null; controls = null; draw = null;
  }

  function showEnded(text) {
    if (link && !link.ended) link._finish();
    teardownStage();
    hooks.view = 'ended'; hooks.ended = text; hooks.state = 'getrennt';
    clear(root);
    root.append(
      h('section', { class: 'page center', 'data-view': 'ended' },
        h('h2', {}, text),
        h('p', { class: 'lead' }, 'Der Kurzcode ist nicht mehr gültig. Für eine neue Sitzung entsteht ein neuer Code.'),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', onclick: openSession }, 'Neue Sitzung'),
          h('button', { class: 'btn', onclick: goHome }, 'Zur Startseite'),
        ),
      ),
    );
  }

  openSession();

  return function unmount() {
    disposed = true;
    clearInterval(expiry);
    if (link && !link.ended) link.end(); else if (signal) signal.close();
    teardownStage();
  };
}
