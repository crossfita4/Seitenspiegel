// Schaltet zwischen Live (Video direkt) und verzoegert (Zeichenflaeche) um.
import { clampDelay } from './queue.js';
import { createWebCodecsDelay, webCodecsAvailable } from './webcodecs.js';
import { createFramesDelay } from './frames.js';

export function createDelay({ video, canvas, force = null, onChange = () => {} }) {
  let seconds = 0;
  let engine = null;
  let since = 0;

  function makeEngine() {
    const useCodecs = force ? force === 'webcodecs' : webCodecsAvailable();
    if (useCodecs) {
      return createWebCodecsDelay({
        video, canvas,
        onError: () => {              // WebCodecs traegt nicht: auf Ersatzverfahren wechseln
          engine = createFramesDelay({ video, canvas });
          engine.setDelayMs(seconds * 1000);
          since = performance.now();
          if (seconds > 0) engine.start();
          onChange(api.state());
        },
      });
    }
    return createFramesDelay({ video, canvas });
  }

  const api = {
    get seconds() { return seconds; },
    setDelay(sec) {
      const next = clampDelay(sec);
      const was = seconds;
      seconds = next;
      if (next === 0) {
        if (engine) engine.stop();
        canvas.hidden = true;
      } else {
        if (!engine) engine = makeEngine();
        engine.setDelayMs(next * 1000);
        if (was === 0) { since = performance.now(); engine.start(); }
        canvas.hidden = false;
      }
      onChange(api.state());
      return next;
    },
    // Solange der Puffer noch nicht gefuellt ist, gibt es noch kein verzoegertes Bild.
    fillingMs() {
      if (seconds === 0) return 0;
      return Math.max(0, seconds * 1000 - (performance.now() - since));
    },
    state: () => ({ seconds, kind: engine ? engine.kind : 'none' }),
    stats: () => (engine ? engine.stats() : { kind: 'none', queued: 0, shown: 0, oldestAgeMs: 0 }),
    stop() { if (engine) engine.stop(); seconds = 0; canvas.hidden = true; },
  };
  return api;
}
