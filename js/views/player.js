// Wiedergabegeraet: eroeffnet die Sitzung, zeigt Kopplung, dann das Bild.
import { h, clear } from '../dom.js';
import { Session } from '../session.js';
import { createSignal } from '../signal/index.js';
import { PlayerLink } from '../rtc.js';
import { iceConfig } from '../ice.js';
import { joinUrl } from '../router.js';
import { createDelay } from '../delay/index.js';
import { clampDelay, delayLabel } from '../delay/queue.js';
import { createStatus, NO_CONNECTION_TEXT } from '../status.js';
import { createWakeLock } from '../wakelock.js';
import { createControls } from './player-controls.js';
import { renderPair, renderPairBusy, renderPairError } from './player-pair.js';
import { waitBrightness } from '../probe.js';

const DELAY_KEY = 'seitenspiegel.delay';
function loadDelay() { try { return clampDelay(localStorage.getItem(DELAY_KEY)); } catch (_) { return 0; } }
function saveDelay(s) { try { localStorage.setItem(DELAY_KEY, String(s)); } catch (_) {} }

export function mountPlayer(root, route, { goHome }) {
  const wake = createWakeLock();
  let session = null, signal = null, link = null, delay = null, status = null, controls = null;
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
    });
    link.start();
    hooks.link = link;
    showPair();
    // Ein offener Code ohne Beitritt verfaellt nach 10 Minuten.
    expiry = setInterval(() => { if (session.state === 'offen' && session.msUntilExpiry() === 0) openSession(); }, 1000);
  }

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
    const stage = h('section', { class: 'stage', 'data-view': 'stage' }, video, canvas, h('div', { class: 'hud' }, pill, badge), note);
    stageEls = { video, canvas, note, badge };
    let stuck = false;
    const paintNote = () => {
      const fill = delay ? delay.fillingMs() : 0;
      let text = '';
      if (stuck) text = NO_CONNECTION_TEXT;
      else if (status && status.state === 'verbinde') text = 'Warte auf das Bild vom Aufnahmegerät …';
      else if (fill > 0) text = `Verzögertes Bild in ${Math.ceil(fill / 1000)} …`;
      note.firstChild.textContent = text;
      note.hidden = !text;
      hooks.note = text;
    };
    status = createStatus(pill, { onStuck: () => { stuck = true; paintNote(); }, onUnstuck: () => { stuck = false; paintNote(); } });
    delay = createDelay({ video, canvas });
    const applyDelay = (sec) => {
      const s = delay.setDelay(sec);
      saveDelay(s);
      badge.textContent = delayLabel(s);
      badge.dataset.live = String(s === 0);
      controls.update(s);
      hooks.delay = s;
      paintNote();
    };
    controls = createControls({ stage, getDelay: () => delay.seconds, setDelay: applyDelay, onEnd: () => { link.end(); showEnded('Sitzung beendet.'); } });
    stage.append(controls.el);
    root.append(stage);
    applyDelay(loadDelay());
    fillTimer = setInterval(paintNote, 250);
    const origSet = status.set;
    status.set = (s) => { origSet(s); paintNote(); };
    status.set(hooks.state || 'verbinde');
    wake.on();
    hooks.view = 'stage';
    Object.assign(hooks, {
      video, canvas, setDelay: applyDelay, stats: () => delay.stats(),
      visible: () => (canvas.hidden ? video : canvas),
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
    if (stageEls && stageEls.video) stageEls.video.srcObject = null;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    wake.off();
    stageEls = null; delay = null; status = null; controls = null;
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
