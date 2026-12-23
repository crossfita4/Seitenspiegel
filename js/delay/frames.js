// Ersatzverfahren ohne WebCodecs: verkleinerte Einzelbilder mit tieferer
// Bildrate in einer Warteschlange halten. Mehr Speicher, weniger Schaerfe.
import { DelayQueue } from './queue.js';

const MAX_SIDE = 480;
const FPS = 12;
const MAX_HOLD_MS = 13000;

export function createFramesDelay({ video, canvas, onError }) {
  const ctx = canvas.getContext('2d');
  const queue = new DelayQueue();
  let delayMs = 0, running = false, last = 0, busy = false, timer = 0, raf = 0, shown = 0;

  async function capture() {
    if (!running) return;
    raf = requestAnimationFrame(capture);
    const now = performance.now();
    const w = video.videoWidth, h = video.videoHeight;
    if (busy || !w || !h || now - last < 1000 / FPS) return;
    last = now; busy = true;
    try {
      const k = Math.min(1, MAX_SIDE / Math.max(w, h));
      const bmp = await createImageBitmap(video, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k) });
      if (running) queue.push(bmp, now); else bmp.close();
    } catch (e) { if (onError) onError(e); } finally { busy = false; }
  }

  function draw() {
    const now = performance.now();
    if (queue.oldestAgeMs(now) > MAX_HOLD_MS) queue.clear().forEach((b) => b.close());
    const due = queue.due(now, delayMs);
    if (!due.length) return;
    const bmp = due[due.length - 1];
    if (canvas.width !== bmp.width || canvas.height !== bmp.height) { canvas.width = bmp.width; canvas.height = bmp.height; }
    ctx.drawImage(bmp, 0, 0);
    shown++;
    due.forEach((b) => b.close());
  }

  return {
    kind: 'frames',
    start() { if (running) return; running = true; raf = requestAnimationFrame(capture); timer = setInterval(draw, 16); },
    stop() { running = false; cancelAnimationFrame(raf); clearInterval(timer); queue.clear().forEach((b) => b.close()); },
    setDelayMs(ms) { delayMs = ms; },
    stats: () => ({ kind: 'frames', queued: queue.length, shown, oldestAgeMs: Math.round(queue.oldestAgeMs(performance.now())) }),
  };
}
