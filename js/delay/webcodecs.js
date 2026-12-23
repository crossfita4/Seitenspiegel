// Verzoegerung mit WebCodecs: Das Bild wird fortlaufend neu kodiert, die
// kodierten Bilder warten in einer Warteschlange und werden nach Ablauf der
// Verzoegerung dekodiert und gezeichnet. Braucht wenig Speicher (einige MB).
import { DelayQueue } from './queue.js';

const CODECS = ['vp8', 'avc1.42E01F', 'vp09.00.10.08'];
const KEY_EVERY = 60; // Bilder
const MAX_HOLD_MS = 13000;

export function webCodecsAvailable() {
  return typeof VideoEncoder === 'function' && typeof VideoDecoder === 'function' && typeof VideoFrame === 'function';
}

async function pickConfig(width, height) {
  for (const codec of CODECS) {
    if (codec.startsWith('avc1') && (width % 2 || height % 2)) continue;
    const cfg = { codec, width, height, bitrate: 2_500_000, framerate: 30, latencyMode: 'realtime' };
    try {
      const r = await VideoEncoder.isConfigSupported(cfg);
      if (r && r.supported) return cfg;
    } catch (_) { /* naechster Codec */ }
  }
  return null;
}

export function createWebCodecsDelay({ video, canvas, onError }) {
  const ctx = canvas.getContext('2d');
  const queue = new DelayQueue();
  let delayMs = 0;
  let running = false;
  let encoder = null;
  let decoder = null;
  let encSize = '';
  let configuring = false;
  let frameCount = 0;
  let needKey = true;
  let decoderReady = false;
  let captureHandle = 0;
  let drawTimer = 0;
  let shown = 0;
  let failed = false;

  const fail = (e) => {
    if (failed) return;
    failed = true;
    stop();
    if (onError) onError(e);
  };

  function makeDecoder() {
    decoder = new VideoDecoder({
      output: (frame) => {
        const w = frame.displayWidth, h = frame.displayHeight;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        ctx.drawImage(frame, 0, 0, w, h);
        frame.close();
        shown++;
      },
      error: fail,
    });
    decoderReady = false;
  }

  async function configureEncoder(w, h) {
    configuring = true;
    try {
      const cfg = await pickConfig(w, h);
      if (!cfg) throw new Error('kein Codec');
      if (encoder && encoder.state !== 'closed') { try { await encoder.flush(); encoder.close(); } catch (_) {} }
      encoder = new VideoEncoder({
        output: (chunk, meta) => {
          queue.push({ chunk, config: meta && meta.decoderConfig ? meta.decoderConfig : null }, chunk.timestamp / 1000);
        },
        error: fail,
      });
      encoder.configure(cfg);
      encSize = `${w}x${h}`;
      needKey = true;
    } catch (e) { fail(e); } finally { configuring = false; }
  }

  function capture() {
    if (!running) return;
    schedule();
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || !h || video.readyState < 2 || configuring) return;
    if (encSize !== `${w}x${h}`) { configureEncoder(w, h); return; }
    if (!encoder || encoder.state !== 'configured') return;
    if (encoder.encodeQueueSize > 4) return; // Geraet kommt nicht nach: Bild auslassen
    let frame;
    try {
      frame = new VideoFrame(video, { timestamp: Math.round(performance.now() * 1000) });
      const keyFrame = needKey || frameCount % KEY_EVERY === 0;
      encoder.encode(frame, { keyFrame });
      needKey = false;
      frameCount++;
    } catch (e) { fail(e); } finally { if (frame) frame.close(); }
  }

  function schedule() {
    if (video.requestVideoFrameCallback) captureHandle = video.requestVideoFrameCallback(capture);
    else captureHandle = requestAnimationFrame(capture);
  }

  function draw() {
    if (!running) return;
    const now = performance.now();
    // Sicherung: staut sich die Warteschlange, neu aufsetzen statt Speicher fuellen.
    if (queue.oldestAgeMs(now) > MAX_HOLD_MS) { queue.clear(); needKey = true; decoderReady = false; }
    for (const { chunk, config } of queue.due(now, delayMs)) {
      try {
        if (config) { decoder.configure(config); decoderReady = true; }
        if (!decoderReady) continue;           // bis zum naechsten Schluesselbild warten
        decoder.decode(chunk);
      } catch (e) { fail(e); return; }
    }
  }

  function start() {
    if (running || failed) return;
    running = true;
    makeDecoder();
    schedule();
    drawTimer = setInterval(draw, 8);
  }

  function stop() {
    running = false;
    clearInterval(drawTimer);
    if (video.cancelVideoFrameCallback && captureHandle) { try { video.cancelVideoFrameCallback(captureHandle); } catch (_) {} }
    queue.clear();
    for (const c of [encoder, decoder]) { try { if (c && c.state !== 'closed') c.close(); } catch (_) {} }
    encoder = decoder = null;
    encSize = '';
    frameCount = 0;
  }

  return {
    kind: 'webcodecs',
    start, stop,
    setDelayMs(ms) { delayMs = ms; },
    stats: () => ({ kind: 'webcodecs', queued: queue.length, shown, oldestAgeMs: Math.round(queue.oldestAgeMs(performance.now())) }),
  };
}
