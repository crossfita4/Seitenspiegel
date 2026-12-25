// Ersatz ohne WebCodecs: verkleinerte Einzelbilder mit tieferer Bildrate
// aufbewahren. Mehr Speicher, weniger Schaerfe, kuerzerer Rueckblick.
import { Timeline } from './timeline.js';
import { scaledSize } from '../geometry.js';

const MAX_SIDE = 480;
const FPS = 12;
export const FRAMES_MAX_HOLD_MS = 12000;

export function createFramesEngine({ video, canvas, onError = () => {} }) {
  const ctx = canvas.getContext('2d');
  const scratch = document.createElement('canvas');
  const sctx = scratch.getContext('2d', { alpha: false });
  const timeline = new Timeline();
  let holdMs = FRAMES_MAX_HOLD_MS, running = false, last = 0, busy = false, raf = 0, shown = 0, drawnSeq = null;

  async function grab() {
    if (!running) return;
    raf = requestAnimationFrame(grab);
    const now = performance.now();
    const w = video.videoWidth, h = video.videoHeight;
    if (busy || timeline.frozen || !w || !h || now - last < 1000 / FPS) return;
    last = now; busy = true;
    try {
      const k = Math.min(1, MAX_SIDE / Math.max(w, h));
      const tw = Math.round(w * k), th = Math.round(h * k);
      // Ueber eine Zeichenflaeche, damit ein gedrehtes Kamerabild aufrecht ankommt.
      if (scratch.width !== tw || scratch.height !== th) { scratch.width = tw; scratch.height = th; }
      sctx.drawImage(video, 0, 0, tw, th);
      const bmp = await createImageBitmap(scratch);
      if (running && timeline.push({ t: now, mt: now, key: true, bmp })) timeline.trimBefore(now - holdMs).forEach((e) => e.bmp.close());
      else bmp.close();
    } catch (e) { onError(e); } finally { busy = false; }
  }

  function show(idx) {
    const e = timeline.items[idx];
    if (!e || e.seq === drawnSeq) return !!e;
    if (canvas.width !== e.bmp.width || canvas.height !== e.bmp.height) { canvas.width = e.bmp.width; canvas.height = e.bmp.height; }
    ctx.drawImage(e.bmp, 0, 0);
    drawnSeq = e.seq; shown++;
    return true;
  }
  const at = (t) => { const i = timeline.indexAtOrBefore(t); return i < 0 ? (timeline.length ? show(0) : false) : show(i); };

  return {
    kind: 'frames',
    start() { if (running) return; running = true; raf = requestAnimationFrame(grab); },
    stop() { running = false; cancelAnimationFrame(raf); timeline.frozen = false; timeline.clear().forEach((e) => e.bmp.close()); drawnSeq = null; },
    setHoldMs(ms) { holdMs = Math.min(ms, FRAMES_MAX_HOLD_MS); },
    get holdMs() { return holdMs; },
    range: () => timeline.range(),
    advanceTo: (t) => (timeline.indexAtOrBefore(t) < 0 ? false : at(t)),
    seek: at,
    neighborTime(dir) {
      const cur = drawnSeq === null ? -1 : timeline.indexOfSeq(drawnSeq);
      const n = Math.min(timeline.length - 1, Math.max(0, cur + dir));
      return timeline.length ? timeline.items[n].t : null;
    },
    currentTime() { const i = drawnSeq === null ? -1 : timeline.indexOfSeq(drawnSeq); return i < 0 ? null : timeline.items[i].t; },
    freeze(on) {
      if (on) { timeline.frozen = true; return; }
      timeline.frozen = false; timeline.clear().forEach((e) => e.bmp.close()); drawnSeq = null;
    },
    // Bilder des eingefrorenen Rueckblicks in Bloecken lesen (gleiche Schnittstelle wie bei WebCodecs).
    openReader({ maxSide = 640, convert = (img) => img } = {}) {
      if (!timeline.frozen) throw new Error('Bilder lassen sich nur im Rückblick lesen');
      const items = timeline.items.slice(), gops = [];
      for (let i = 0; i < items.length; i += 12) { const to = Math.min(items.length, i + 12) - 1; gops.push({ from: i, to, start: items[i].t, end: items[to].t, count: to - i + 1 }); }
      const cv = document.createElement('canvas'), cctx = cv.getContext('2d', { willReadFrequently: true, alpha: false });
      const ref = {};
      return {
        gops: gops.map(({ start, end, count }) => ({ start, end, count })),
        total: items.length,
        async readGop(i) {
          const g = gops[i], out = [];
          for (let j = g.from; j <= g.to; j++) {
            const e = items[j], { w, h } = scaledSize(e.bmp.width, e.bmp.height, maxSide, ref);
            if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
            cctx.drawImage(e.bmp, 0, 0, w, h);
            out.push({ t: e.t, mt: e.mt, w, h, image: convert(cctx.getImageData(0, 0, w, h)) });
          }
          return out;
        },
        close() {},
      };
    },
    stats: () => ({ kind: 'frames', queued: timeline.length, shown, spanMs: timeline.length ? Math.round(timeline.range().end - timeline.range().start) : 0 }),
  };
}
