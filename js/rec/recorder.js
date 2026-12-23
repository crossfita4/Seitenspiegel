// Aufnahmen auf dem Aufnahmegeraet (Handy). Das Kamerabild wird fortlaufend
// kodiert und die letzten 30 Sekunden bleiben im Arbeitsspeicher. Daraus
// entstehen «letzte Sekunden speichern» und Start/Stopp-Aufnahmen als MP4.
// Wo der Browser das nicht kann, bleibt Start/Stopp ueber MediaRecorder.
import { Timeline } from '../delay/timeline.js';
import { createCapture, webCodecsAvailable } from '../delay/capture.js';
import { muxMp4 } from './mp4.js';
import { addClip, countClips } from './store.js';

export const RETRO_MS = 30000;      // so weit reicht «letzte Sekunden» zurueck
export const HELD_MS = 20000;       // Laenge des Rueckblicks auf dem Wiedergabegeraet
export const MAX_REC_MS = 120000;   // laengste Start/Stopp-Aufnahme
const AVC = ['avc1.640028', 'avc1.4d0028', 'avc1.42E01F'];

function pickRecorderMime() {
  if (typeof MediaRecorder !== 'function') return null;
  for (const m of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (_) {}
  }
  return null;
}

export function createClipRecorder({ video, onState = () => {} }) {
  const timeline = new Timeline();
  let mode = 'none';            // 'webcodecs' | 'mediarecorder' | 'none'
  let capture = null, recording = false, recStartT = 0, recStartedAt = 0, autoStop = 0, held = null, heldTimer = 0, clips = 0;
  let mr = null, mrChunks = [], mrMime = null;

  const state = () => ({ mode, recording, startedAt: recording ? recStartedAt : 0, canLast: mode === 'webcodecs', canRec: mode !== 'none', clips, bufferedMs: timeline.length ? Math.round(timeline.range().end - timeline.range().start) : 0 });
  const emit = (event) => onState(state(), event);

  function useMediaRecorder() {
    if (capture) { capture.stop(); capture = null; }
    timeline.clear();
    mrMime = pickRecorderMime();
    mode = mrMime ? 'mediarecorder' : 'none';
    if (recording) { recording = false; clearTimeout(autoStop); }
    emit();
  }

  function init() {
    countClips().then((n) => { clips = n; emit(); });
    if (!webCodecsAvailable()) return useMediaRecorder();
    mode = 'webcodecs';
    capture = createCapture({
      video, codecs: AVC, bitrate: 3_000_000, keyEvery: 30, avcFormat: 'avc',
      onChunk: (entry) => {
        timeline.push(entry);
        const keepFrom = recording ? Math.min(recStartT - 1500, entry.t - RETRO_MS) : entry.t - RETRO_MS;
        timeline.trimBefore(keepFrom);
      },
      onError: useMediaRecorder, // H.264 nicht verfuegbar: auf MediaRecorder ausweichen
    });
    capture.start();
    emit();
  }

  async function store(entries, kind) {
    const { blob, durationMs, width, height } = muxMp4(entries);
    const meta = await addClip({ blob, durationMs, width, height });
    clips++;
    emit({ type: 'saved', kind, sec: Math.round(durationMs / 1000), bytes: blob.size, id: meta.id });
    return meta;
  }
  const fail = (text) => { emit({ type: 'error', text }); return null; };

  const api = {
    init, state,
    async saveLast(sec) {
      if (mode !== 'webcodecs') return fail('«Letzte Sekunden» geht in diesem Browser nicht. Nutze Start und Stopp.');
      const r = timeline.range();
      if (!r) return fail('Noch kein Bild aufgenommen.');
      const want = Math.min(RETRO_MS, Math.max(1, sec) * 1000);
      try { return await store(timeline.sliceFrom(r.end - want), 'last'); } catch (e) { return fail('Speichern fehlgeschlagen.'); }
    },
    // Rueckblick festhalten: Was jetzt die letzten Sekunden sind, bleibt speicherbar.
    hold() {
      if (mode !== 'webcodecs') return;
      const r = timeline.range();
      held = r ? timeline.sliceFrom(r.end - HELD_MS) : null;
      clearTimeout(heldTimer);
      heldTimer = setTimeout(() => { held = null; }, 5 * 60 * 1000);
    },
    release() { held = null; clearTimeout(heldTimer); },
    async saveHeld() {
      if (!held || !held.length) return api.saveLast(HELD_MS / 1000);
      try { return await store(held, 'review'); } catch (e) { return fail('Speichern fehlgeschlagen.'); }
    },
    start() {
      if (recording || mode === 'none') return mode !== 'none';
      recStartedAt = Date.now();
      if (mode === 'webcodecs') { recStartT = performance.now(); capture.requestKey(); }
      else {
        try {
          mrChunks = [];
          mr = new MediaRecorder(video.srcObject, { mimeType: mrMime, videoBitsPerSecond: 3_000_000 });
          mr.ondataavailable = (e) => { if (e.data && e.data.size) mrChunks.push(e.data); };
          mr.start(1000);
        } catch (e) { fail('Aufnahme konnte nicht gestartet werden.'); return false; }
      }
      recording = true;
      autoStop = setTimeout(() => api.stop(), MAX_REC_MS); // Schutz vor vollem Speicher
      emit({ type: 'started' });
      return true;
    },
    async stop() {
      if (!recording) return null;
      recording = false; clearTimeout(autoStop);
      const durationMs = Date.now() - recStartedAt;
      try {
        if (mode === 'webcodecs') return await store(timeline.sliceFrom(recStartT, { preferEarlier: false }), 'rec');
        const blob = await new Promise((resolve) => { mr.onstop = () => resolve(new Blob(mrChunks, { type: mrMime.split(';')[0] })); mr.stop(); });
        mr = null; mrChunks = [];
        const meta = await addClip({ blob, durationMs, width: video.videoWidth, height: video.videoHeight });
        clips++;
        emit({ type: 'saved', kind: 'rec', sec: Math.round(durationMs / 1000), bytes: blob.size, id: meta.id });
        return meta;
      } catch (e) { return fail('Speichern fehlgeschlagen.'); }
    },
    refreshCount() { return countClips().then((n) => { clips = n; emit(); }); },
    destroy() {
      clearTimeout(autoStop); clearTimeout(heldTimer);
      if (capture) capture.stop();
      if (mr && mr.state !== 'inactive') { try { mr.stop(); } catch (_) {} }
      timeline.clear(); held = null; recording = false;
    },
  };
  return api;
}
