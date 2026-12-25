// Aufnahmegeraet: Code eingeben oder aus dem QR-Code uebernehmen, Kamera starten,
// Bild an das Wiedergabegeraet schicken.
import { h, clear } from '../dom.js';
import { createSignal } from '../signal/index.js';
import { RecorderLink } from '../rtc.js';
import { iceConfig } from '../ice.js';
import { openCamera, openSyntheticCamera, stopStream, cameraErrorText } from '../camera.js';
import { createStatus, NO_CONNECTION_TEXT } from '../status.js';
import { createWakeLock } from '../wakelock.js';
import { createClipRecorder } from '../rec/recorder.js';
import { renderClips } from './clips.js';

const LAST_SEC = 15;
function fmtClock(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

function recorderIdFor(code) {
  const key = 'seitenspiegel.rec.' + code;
  try {
    let id = sessionStorage.getItem(key);
    if (!id) { id = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2); sessionStorage.setItem(key, id); }
    return id;
  } catch (_) { return recorderIdFor._id || (recorderIdFor._id = String(Math.random()).slice(2)); }
}

export function mountRecorder(root, route, { goHome, go }) {
  const wake = createWakeLock();
  let signal = null, link = null, stream = null, status = null, disposed = false;
  let clipRec = null, recUi = null, recTick = 0, toastTimer = 0;
  let facing = 'environment', portrait = false, synthetic = null;
  const hooks = (window.__ssp = { role: 'recorder', view: 'start', state: '', wake, message: '' });

  function showCodeEntry(message = '') {
    hooks.view = 'code'; hooks.message = message;
    clear(root);
    const input = h('input', { class: 'code-input', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', placeholder: '0000', 'aria-label': 'Vierstelliger Kurzcode' });
    const submit = () => { const v = input.value.replace(/\D/g, ''); if (v.length === 4) go('#/a/' + v); else input.focus(); };
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 4); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    root.append(
      h('section', { class: 'page center', 'data-view': 'code' },
        h('h2', {}, 'Kurzcode eingeben'),
        h('p', { class: 'lead' }, 'Der vierstellige Code steht auf dem Wiedergabegerät.'),
        message ? h('div', { class: 'notice bad', role: 'alert' }, message) : null,
        input,
        h('button', { class: 'btn primary', 'data-act': 'join', onclick: submit }, 'Verbinden'),
        h('button', { class: 'link', onclick: goHome }, 'Zurück'),
      ),
    );
    input.focus();
  }

  function showMessage(view, text, actions) {
    hooks.view = view; hooks.message = text;
    clear(root);
    root.append(h('section', { class: 'page center', 'data-view': view }, h('h2', {}, text), h('div', { class: 'row' }, actions)));
  }

  function showWait(text) {
    hooks.view = 'wait';
    clear(root);
    root.append(h('section', { class: 'page center', 'data-view': 'wait' }, h('p', { class: 'lead' }, text)));
  }

  async function getCamera() {
    if (route.cam === 'synthetic') {
      // Lift-Szene (Hochformat); «Kamera wechseln» schaltet in Tests auf das einfache Testbild im Querformat.
      synthetic = route.scene === 'lift' && !portrait ? (await import('../wl/scene.js')).createLiftScene() : openSyntheticCamera({ portrait: route.scene === 'lift' ? false : portrait });
      hooks.control = synthetic.control; return synthetic.stream;
    }
    return openCamera(facing);
  }

  async function connect() {
    showWait('Verbinde mit dem Wiedergabegerät …');
    signal = createSignal(route.signal, { peerServer: route.peer });
    try {
      await signal.open(route.code, 'recorder');
    } catch (e) {
      if (disposed) return;
      signal = null;
      if (e.reason === 'not-found') {
        if (location.hash !== '#/a') history.replaceState(null, '', location.pathname + location.search + '#/a');
        return showCodeEntry('Dieser Code ist nicht gültig oder abgelaufen. Prüfe den Code auf dem Wiedergabegerät.');
      }
      return showMessage('error', 'Der Kopplungsdienst ist gerade nicht erreichbar.', [
        h('button', { class: 'btn primary', onclick: connect }, 'Erneut versuchen'),
        h('button', { class: 'btn', onclick: goHome }, 'Zurück'),
      ]);
    }
    if (disposed) { signal.close(); return; }
    startCamera();
  }

  async function startCamera() {
    showWait('Kamera wird gestartet …');
    try {
      stream = await getCamera();
    } catch (e) {
      if (disposed) return;
      hooks.view = 'camera-error'; hooks.message = cameraErrorText(e);
      clear(root);
      root.append(
        h('section', { class: 'page center', 'data-view': 'camera-error' },
          h('h2', {}, 'Kamera nicht verfügbar'),
          h('div', { class: 'notice bad', role: 'alert' }, hooks.message),
          h('div', { class: 'row' },
            h('button', { class: 'btn primary', 'data-act': 'retry', onclick: startCamera }, 'Erneut versuchen'),
            h('button', { class: 'btn', onclick: leave }, 'Abbrechen'),
          ),
        ),
      );
      return;
    }
    if (disposed) { stopStream(stream); return; }
    showLive();
  }

  function showLive() {
    hooks.view = 'live';
    clear(root);
    const video = h('video', { autoplay: true, playsInline: true, muted: true, 'aria-label': 'Vorschau der Kamera' });
    video.setAttribute('playsinline', ''); video.muted = true;
    video.srcObject = stream;
    const pill = h('div', { class: 'pill', role: 'status' });
    const note = h('div', { class: 'center-note', hidden: true }, h('div', {}, NO_CONNECTION_TEXT));
    status = createStatus(pill, {
      onStuck: () => { note.hidden = false; hooks.message = NO_CONNECTION_TEXT; },
      onUnstuck: () => { note.hidden = true; hooks.message = ''; },
    });
    const recPill = h('div', { class: 'tag rec-pill', hidden: true });
    const toastEl = h('div', { class: 'toast', role: 'status', hidden: true });
    const recBtn = h('button', { class: 'btn recbtn', 'data-act': 'rec', onclick: () => (clipRec.state().recording ? clipRec.stop() : clipRec.start()) }, '● Aufnahme');
    const lastBtn = h('button', { class: 'btn', 'data-act': 'last', onclick: () => clipRec.saveLast(LAST_SEC) }, `Letzte ${LAST_SEC} s`);
    const clipsBtn = h('button', { class: 'btn', 'data-act': 'clips', onclick: openClips }, 'Aufnahmen');
    const overlay = h('div', { class: 'overlay', hidden: true });
    root.append(
      h('section', { class: 'rec', 'data-view': 'live' },
        h('div', { class: 'view' }, video, h('div', { class: 'hud' }, pill, recPill), note, toastEl,
          h('div', { class: 'hint' }, h('span', {}, 'Richte das Handy so aus, dass du ganz im Bild bist.'))),
        h('div', { class: 'bar' },
          recBtn, lastBtn, clipsBtn,
          h('button', { class: 'btn', 'data-act': 'switch', onclick: switchCamera }, 'Kamera wechseln'),
          h('button', { class: 'btn danger', 'data-act': 'end', onclick: () => { link.end(); ended('Sitzung beendet.'); } }, 'Beenden'),
        ),
        overlay,
      ),
    );
    const toast = (text, ms = 3500) => { toastEl.textContent = text; toastEl.hidden = false; hooks.toast = text; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms); };
    recUi = { overlay };
    const paintRec = (st) => {
      recBtn.textContent = st.recording ? '■ Stopp' : '● Aufnahme';
      recBtn.classList.toggle('on', st.recording);
      recBtn.disabled = !st.canRec;
      lastBtn.disabled = !st.canLast;
      clipsBtn.textContent = st.clips ? `Aufnahmen (${st.clips})` : 'Aufnahmen';
      recPill.hidden = !st.recording;
      if (st.recording) recPill.textContent = `Aufnahme ${fmtClock(Date.now() - st.startedAt)}`;
    };
    clipRec = createClipRecorder({
      video,
      onState: (st, event) => {
        hooks.rec = st;
        paintRec(st);
        if (event) {
          hooks.recEvent = event;
          if (event.type === 'saved') toast(`Gespeichert: ${event.sec} s`);
          else if (event.type === 'error') toast(event.text, 5000);
        }
        if (link) link.sendControl({ t: 'rec', state: st, event: event || null });
      },
    });
    hooks.clipRec = clipRec;
    recTick = setInterval(() => paintRec(clipRec.state()), 500);
    function openClips() {
      overlay.hidden = false;
      hooks.view = 'live-clips';
      renderClips(overlay, { closeLabel: 'Schliessen', onClose: () => { overlay.hidden = true; clear(overlay); hooks.view = 'live'; clipRec.refreshCount(); } });
    }
    hooks.preview = video;
    link = new RecorderLink({
      signal, recorderId: recorderIdFor(route.code), config: iceConfig(route),
      onState: (s) => { hooks.state = s; status.set(s); if (s === 'verbunden' && clipRec) link.sendControl({ t: 'rec', state: clipRec.state(), event: null }); },
      onBusy: () => { cleanup(); showMessage('busy', 'Diese Sitzung ist schon mit einem anderen Aufnahmegerät verbunden.', [h('button', { class: 'btn', onclick: goHome }, 'Zur Startseite')]); },
      onEnded: () => ended('Sitzung beendet.'),
      onControl: onCommand,
    });
    hooks.link = link;
    hooks.stream = () => stream;
    link.start(stream);
    clipRec.init();
    wake.on();
  }

  // Befehle vom Wiedergabegeraet: Aufnahme starten, stoppen, speichern.
  function onCommand(m) {
    if (!clipRec) return;
    if (m.cmd === 'rec-start') { if (!clipRec.start()) link.sendControl({ t: 'rec', state: clipRec.state(), event: { type: 'error', text: 'Aufnahme ist auf diesem Handy nicht möglich.' } }); }
    else if (m.cmd === 'rec-stop') clipRec.stop();
    else if (m.cmd === 'save-last') clipRec.saveLast(Number(m.sec) || LAST_SEC);
    else if (m.cmd === 'save-held') clipRec.saveHeld();
    else if (m.cmd === 'hold') clipRec.hold();
    else if (m.cmd === 'release') clipRec.release();
    else if (m.cmd === 'state') link.sendControl({ t: 'rec', state: clipRec.state(), event: null });
  }

  async function switchCamera() {
    if (clipRec && clipRec.state().recording) await clipRec.stop(); // laufende Aufnahme zuerst sichern
    const old = stream;
    try {
      if (route.cam === 'synthetic') portrait = !portrait; else facing = facing === 'environment' ? 'user' : 'environment';
      // Manche Handys geben die zweite Kamera erst frei, wenn die erste gestoppt ist.
      if (route.cam !== 'synthetic') stopStream(old);
      stream = await getCamera();
      if (route.cam === 'synthetic') stopStream(old);
      hooks.preview.srcObject = stream;
      await link.replaceTrack(stream.getVideoTracks()[0]);
      link.stream = stream;
      hooks.facing = route.cam === 'synthetic' ? (portrait ? 'portrait' : 'landscape') : facing;
    } catch (e) {
      hooks.message = cameraErrorText(e);
      try { stream = await getCamera(); hooks.preview.srcObject = stream; await link.replaceTrack(stream.getVideoTracks()[0]); link.stream = stream; } catch (_) {}
    }
  }

  // Kommt das Handy aus dem Hintergrund oder der Sperre zurueck, kann die Kamera
  // beendet sein: neu starten und die Verbindung wieder aufbauen.
  async function onVisible() {
    if (document.visibilityState !== 'visible' || !link || link.ended || !stream) return;
    const track = stream.getVideoTracks()[0];
    if (!track || track.readyState === 'ended') {
      try {
        stream = await getCamera();
        hooks.preview.srcObject = stream;
        link.stream = stream;
        await link.replaceTrack(stream.getVideoTracks()[0]);
      } catch (e) { hooks.message = cameraErrorText(e); }
    }
    if (!link.pc || link.pc.connectionState !== 'connected') link._recover();
  }
  document.addEventListener('visibilitychange', onVisible);

  // silent: Seite wird geschlossen oder neu geladen. Dann bleibt die Sitzung
  // bestehen, damit dasselbe Handy ohne neues Scannen zurueckkommen kann.
  function cleanup({ silent = false } = {}) {
    document.removeEventListener('visibilitychange', onVisible);
    clearInterval(recTick); clearTimeout(toastTimer);
    if (clipRec) { clipRec.destroy(); clipRec = null; }
    if (status) status.stop();
    stopStream(stream); stream = null;
    if (link && !link.ended) { if (silent) link._finish(); else link.end(); }
    if (signal) { const s = signal; setTimeout(() => s.close(), 200); signal = null; }
    wake.off();
  }

  function ended(text) {
    cleanup();
    hooks.state = 'getrennt';
    showMessage('ended', text, [h('button', { class: 'btn primary', onclick: goHome }, 'Zur Startseite')]);
  }

  function leave() { cleanup(); goHome(); }

  if (route.code) connect(); else showCodeEntry();

  return function unmount(opts) { disposed = true; cleanup(opts); };
}
