// Nimmt das Bild eines <video>-Elements fortlaufend auf und kodiert es
// (WebCodecs). Wird auf dem Wiedergabegeraet fuer Verzoegerung und Rueckblick
// und auf dem Handy fuer gespeicherte Aufnahmen verwendet.
export function webCodecsAvailable() {
  return typeof VideoEncoder === 'function' && typeof VideoDecoder === 'function' && typeof VideoFrame === 'function';
}

export function createCapture({ video, codecs, bitrate = 2_500_000, keyEvery = 30, avcFormat = null, onChunk, onConfig = () => {}, onError = () => {} }) {
  let running = false, encoder = null, encSize = '', configuring = false, failed = false;
  let frameCount = 0, needKey = true, handle = 0, usingRaf = false, lastConfig = null, codec = '';
  let scratch = null, sctx = null;

  const fail = (e) => { if (failed) return; failed = true; stop(); onError(e); };

  async function pickConfig(width, height) {
    for (const c of codecs) {
      const isAvc = c.startsWith('avc1');
      if (isAvc && (width % 2 || height % 2)) continue;
      const cfg = { codec: c, width, height, bitrate, framerate: 30, latencyMode: 'realtime' };
      if (isAvc && avcFormat) cfg.avc = { format: avcFormat };
      try { const r = await VideoEncoder.isConfigSupported(cfg); if (r && r.supported) return cfg; } catch (_) { /* naechster Codec */ }
    }
    return null;
  }

  async function configure(w, h) {
    configuring = true;
    try {
      const cfg = await pickConfig(w, h);
      if (!cfg) throw new Error('kein Codec');
      if (encoder && encoder.state !== 'closed') { try { encoder.close(); } catch (_) {} }
      lastConfig = null;
      encoder = new VideoEncoder({
        output: (chunk, meta) => {
          if (meta && meta.decoderConfig) { lastConfig = meta.decoderConfig; onConfig(lastConfig, { width: w, height: h, codec: cfg.codec }); }
          if (!lastConfig) return; // ohne Beschreibung laesst sich das Bild nicht dekodieren
          onChunk({ chunk, t: chunk.timestamp / 1000, key: chunk.type === 'key', config: lastConfig, width: w, height: h });
        },
        error: fail,
      });
      encoder.configure(cfg);
      encSize = `${w}x${h}`; codec = cfg.codec; needKey = true;
    } catch (e) { fail(e); } finally { configuring = false; }
  }

  function grab() {
    if (!running) return;
    schedule();
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || !h || video.readyState < 2 || configuring) return;
    if (encSize !== `${w}x${h}`) { configure(w, h); return; }
    if (!encoder || encoder.state !== 'configured') return;
    if (encoder.encodeQueueSize > 4) return; // Geraet kommt nicht nach: Bild auslassen
    let frame;
    try {
      // Das Bild zuerst aufrecht auf eine Zeichenflaeche bringen. Handykameras
      // liefern oft ein liegendes Bild mit dem Vermerk «gedreht»; direkt
      // uebernommen wuerde eine Hochformat-Aufnahme liegend und verzerrt kodiert.
      if (!scratch || scratch.width !== w || scratch.height !== h) {
        scratch = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
        sctx = scratch.getContext('2d', { alpha: false });
      }
      sctx.drawImage(video, 0, 0, w, h);
      frame = new VideoFrame(scratch, { timestamp: Math.round(performance.now() * 1000), duration: 33333 });
      encoder.encode(frame, { keyFrame: needKey || frameCount % keyEvery === 0 });
      needKey = false; frameCount++;
    } catch (e) { fail(e); } finally { if (frame) frame.close(); }
  }

  function schedule() {
    usingRaf = !video.requestVideoFrameCallback;
    handle = usingRaf ? requestAnimationFrame(grab) : video.requestVideoFrameCallback(grab);
  }

  function stop() {
    running = false;
    if (handle) { try { usingRaf ? cancelAnimationFrame(handle) : video.cancelVideoFrameCallback(handle); } catch (_) {} }
    try { if (encoder && encoder.state !== 'closed') encoder.close(); } catch (_) {}
    encoder = null; encSize = ''; frameCount = 0; lastConfig = null; scratch = null; sctx = null;
  }

  return {
    start() { if (running || failed) return; running = true; schedule(); },
    stop,
    requestKey() { needKey = true; }, // naechstes Bild als Schluesselbild kodieren
    get codec() { return codec; },
    get running() { return running; },
  };
}
