// Bildspeicher mit WebCodecs: Das Bild wird fortlaufend neu kodiert und fuer
// einige Sekunden aufbewahrt (wenige MB). Daraus entstehen die verzoegerte
// Wiedergabe und der Rueckblick mit Zeitlupe, Standbild und Einzelbildern.
import { Timeline } from './timeline.js';
import { createCapture, webCodecsAvailable } from './capture.js';

export { webCodecsAvailable };
const CODECS = ['vp8', 'avc1.42E01F', 'vp09.00.10.08'];
const JUMP_FRAMES = 45; // groessere Spruenge: beim naechsten Schluesselbild neu einsetzen

export function createWebCodecsEngine({ video, canvas, onError = () => {} }) {
  const ctx = canvas.getContext('2d');
  const timeline = new Timeline();
  let holdMs = 12000, decoder = null, decodedSeq = null, drawMinTs = 0, cfgRef = null, shown = 0, failed = false, started = false;

  const fail = (e) => { if (failed) return; failed = true; api.stop(); onError(e); };

  const capture = createCapture({
    video, codecs: CODECS, keyEvery: 30,
    onChunk: (entry) => { if (timeline.push(entry)) timeline.trimBefore(entry.t - holdMs); },
    onError: fail,
  });

  function ensureDecoder() {
    if (decoder && decoder.state !== 'closed') return;
    decoder = new VideoDecoder({
      output: (frame) => {
        if (frame.timestamp >= drawMinTs) {
          const w = frame.displayWidth, h = frame.displayHeight;
          if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
          ctx.drawImage(frame, 0, 0, w, h);
          shown++;
        }
        frame.close();
      },
      error: fail,
    });
    cfgRef = null;
  }

  // Wiedergabe an einer beliebigen Stelle aufsetzen: ab dem Schluesselbild davor dekodieren.
  function seek(t) {
    const items = timeline.items;
    if (!items.length) return false;
    let idx = Math.max(0, timeline.indexAtOrBefore(t));
    let k = timeline.keyIndexAtOrBefore(idx);
    if (k < 0) { k = timeline.firstKeyIndexFrom(idx); if (k < 0) return false; idx = k; }
    try {
      ensureDecoder();
      decoder.reset();
      cfgRef = items[k].config;
      decoder.configure({ ...cfgRef, optimizeForLatency: true });
      drawMinTs = items[idx].chunk.timestamp;
      for (let i = k; i <= idx; i++) decoder.decode(items[i].chunk);
      decodedSeq = items[idx].seq;
      return true;
    } catch (e) { fail(e); return false; }
  }

  // Wiedergabe bis zum Zeitpunkt t vorruecken (laufender Betrieb).
  function advanceTo(t) {
    const items = timeline.items;
    const idx = timeline.indexAtOrBefore(t);
    if (idx < 0) return false;
    if (decodedSeq === null) return seek(t);
    const cur = timeline.indexOfSeq(decodedSeq);
    if (cur < 0 || idx < cur || idx - cur > JUMP_FRAMES) return seek(t);
    try {
      for (let i = cur + 1; i <= idx; i++) {
        const e = items[i];
        if (e.config !== cfgRef) { if (!e.key) continue; cfgRef = e.config; decoder.configure({ ...cfgRef, optimizeForLatency: true }); }
        decoder.decode(e.chunk);
      }
      decodedSeq = items[idx].seq;
      return true;
    } catch (e) { fail(e); return false; }
  }

  const api = {
    kind: 'webcodecs',
    start() { if (started || failed) return; started = true; capture.start(); },
    stop() {
      started = false; capture.stop();
      try { if (decoder && decoder.state !== 'closed') decoder.close(); } catch (_) {}
      decoder = null; decodedSeq = null; timeline.frozen = false; timeline.clear();
    },
    setHoldMs(ms) { holdMs = ms; },
    get holdMs() { return holdMs; },
    range: () => timeline.range(),
    advanceTo, seek,
    // Zeitpunkt des Nachbarbildes (dir = +1 / -1) zur aktuellen Wiedergabestelle.
    neighborTime(dir) {
      const cur = decodedSeq === null ? -1 : timeline.indexOfSeq(decodedSeq);
      const n = Math.min(timeline.length - 1, Math.max(0, cur + dir));
      return timeline.length ? timeline.items[n].t : null;
    },
    currentTime() { const i = decodedSeq === null ? -1 : timeline.indexOfSeq(decodedSeq); return i < 0 ? null : timeline.items[i].t; },
    // Einfrieren fuer den Rueckblick; beim Auftauen beginnt der Speicher neu.
    freeze(on) {
      if (on) { timeline.frozen = true; return; }
      timeline.frozen = false; timeline.clear(); decodedSeq = null; capture.requestKey();
    },
    stats: () => ({ kind: 'webcodecs', queued: timeline.length, shown, codec: capture.codec, spanMs: timeline.length ? Math.round(timeline.range().end - timeline.range().start) : 0 }),
  };
  return api;
}
