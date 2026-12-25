// Bildspeicher mit WebCodecs: Das Bild wird fortlaufend neu kodiert und fuer
// einige Sekunden aufbewahrt (wenige MB). Daraus entstehen die verzoegerte
// Wiedergabe und der Rueckblick mit Zeitlupe, Standbild und Einzelbildern.
import { Timeline } from './timeline.js';
import { createCapture, webCodecsAvailable } from './capture.js';
import { scaledSize } from '../geometry.js';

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
    // Liest die Bilder des eingefrorenen Rueckblicks abschnittsweise (von
    // Schluesselbild zu Schluesselbild) in verkleinerter Groesse, mit eigenem
    // Dekoder. Die laufende Anzeige bleibt davon unberuehrt.
    openReader({ maxSide = 640, convert = (img) => img } = {}) {
      if (!timeline.frozen) throw new Error('Bilder lassen sich nur im Rückblick lesen');
      const items = timeline.items.slice(), keys = [];
      items.forEach((e, i) => { if (e.key) keys.push(i); });
      const gops = keys.map((k, n) => { const to = (n + 1 < keys.length ? keys[n + 1] : items.length) - 1; return { from: k, to, start: items[k].t, end: items[to].t, count: to - k + 1 }; });
      let cv = null, cctx = null;
      const ref = {};
      return {
        gops: gops.map(({ start, end, count }) => ({ start, end, count })),
        total: gops.reduce((a, g) => a + g.count, 0),
        async readGop(i) {
          const g = gops[i], out = [], byTs = new Map();
          for (let j = g.from; j <= g.to; j++) byTs.set(items[j].chunk.timestamp, items[j]);
          let err = null;
          const dec = new VideoDecoder({
            output: (frame) => {
              try {
                const e = byTs.get(frame.timestamp);
                if (!e) return;
                // Immer auf dieselbe Kantenlaenge bringen: Die Uebertragung wechselt die Aufloesung von sich aus.
                const { w, h } = scaledSize(frame.displayWidth, frame.displayHeight, maxSide, ref);
                if (!cv || cv.width !== w || cv.height !== h) {
                  cv = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
                  cctx = cv.getContext('2d', { willReadFrequently: true, alpha: false });
                }
                cctx.drawImage(frame, 0, 0, w, h);
                out.push({ t: e.t, mt: e.mt, w, h, image: convert(cctx.getImageData(0, 0, w, h)) });
              } catch (e2) { err = e2; } finally { frame.close(); }
            },
            error: (e) => { err = e; },
          });
          dec.configure({ ...items[g.from].config, optimizeForLatency: true });
          for (let j = g.from; j <= g.to; j++) dec.decode(items[j].chunk);
          await dec.flush();
          try { dec.close(); } catch (_) {}
          if (err) throw err;
          return out.sort((a, b) => a.t - b.t);
        },
        close() { cv = null; cctx = null; },
      };
    },
    stats: () => ({ kind: 'webcodecs', queued: timeline.length, shown, codec: capture.codec, spanMs: timeline.length ? Math.round(timeline.range().end - timeline.range().start) : 0 }),
  };
  return api;
}
