// Steuert, was das Wiedergabegeraet zeigt:
//   live      das Bild direkt
//   delay     das Bild 1 bis 10 Sekunden verzoegert
//   review    Rueckblick auf die letzten Sekunden: Standbild, Zeitlupe, Einzelbilder
// Der Bildspeicher laeuft dafuer staendig mit.
import { clampDelay } from './queue.js';
import { createWebCodecsEngine, webCodecsAvailable } from './webcodecs.js';
import { createFramesEngine } from './frames.js';

export const REVIEW_WINDOW_S = 20;
export const SPEEDS = [1, 0.5, 0.25];
const TICK_MS = 8;

export function createDelay({ video, canvas, force = null, onChange = () => {} }) {
  let seconds = 0, mode = 'live', engine = null, timer = 0, lastTick = 0;
  const review = { pos: 0, speed: 0.25, paused: true };
  let reviewId = 0; // zaehlt die Rueckblicke, damit sich Auswertungen zuordnen lassen

  const wantHold = () => (Math.max(seconds, REVIEW_WINDOW_S) + 2) * 1000;

  function makeEngine() {
    const useCodecs = force ? force === 'webcodecs' : webCodecsAvailable();
    if (!useCodecs) return createFramesEngine({ video, canvas });
    return createWebCodecsEngine({
      video, canvas,
      onError: () => { // WebCodecs traegt nicht: auf das Ersatzverfahren wechseln
        if (mode === 'review') { mode = seconds > 0 ? 'delay' : 'live'; canvas.hidden = mode === 'live'; }
        engine = createFramesEngine({ video, canvas });
        engine.setHoldMs(wantHold());
        engine.start();
        onChange(api.state());
      },
    });
  }

  function tick() {
    const now = performance.now();
    const dt = now - lastTick; lastTick = now;
    if (!engine) return;
    if (mode === 'delay') engine.advanceTo(now - seconds * 1000);
    else if (mode === 'review' && !review.paused) {
      const r = engine.range();
      if (!r) return;
      review.pos += dt * review.speed;
      if (review.pos >= r.end) { review.pos = r.end; review.paused = true; engine.advanceTo(review.pos); onChange(api.state()); return; }
      engine.advanceTo(review.pos);
    }
  }

  const api = {
    get seconds() { return seconds; },
    get mode() { return mode; },
    // Bildspeicher starten (sobald ein Bild da ist), damit der Rueckblick sofort bereitsteht.
    start() {
      if (!engine) engine = makeEngine();
      engine.setHoldMs(wantHold());
      engine.start();
      if (!timer) { lastTick = performance.now(); timer = setInterval(tick, TICK_MS); }
    },
    setDelay(sec) {
      if (mode === 'review') api.exitReview();
      seconds = clampDelay(sec);
      mode = seconds > 0 ? 'delay' : 'live';
      api.start();
      canvas.hidden = mode === 'live';
      onChange(api.state());
      return seconds;
    },
    // Zeit, bis genug Bild fuer die gewaehlte Verzoegerung gespeichert ist.
    fillingMs() {
      if (mode !== 'delay' || !engine) return 0;
      const r = engine.range();
      return Math.max(0, seconds * 1000 - (r ? performance.now() - r.start : 0));
    },

    // --- Rueckblick ---
    enterReview() {
      if (!engine || mode === 'review') return mode === 'review';
      const r = engine.range();
      if (!r || r.end - r.start < 200) return false;
      engine.freeze(true);
      mode = 'review'; reviewId++;
      review.pos = r.end; review.paused = true;
      canvas.hidden = false;
      engine.seek(review.pos);
      onChange(api.state());
      return true;
    },
    exitReview() {
      if (mode !== 'review') return;
      engine.freeze(false);
      mode = seconds > 0 ? 'delay' : 'live';
      canvas.hidden = mode === 'live';
      onChange(api.state());
    },
    play() {
      if (mode !== 'review') return;
      const r = engine.range();
      if (r && review.pos >= r.end - 60) { review.pos = r.start; engine.seek(review.pos); } // am Ende: von vorn
      review.paused = false; lastTick = performance.now();
      onChange(api.state());
    },
    pause() { if (mode !== 'review') return; review.paused = true; onChange(api.state()); },
    toggle() { review.paused ? api.play() : api.pause(); },
    setSpeed(s) { review.speed = SPEEDS.includes(s) ? s : 0.25; onChange(api.state()); },
    seekTo(pos) {
      if (mode !== 'review') return;
      const r = engine.range(); if (!r) return;
      review.pos = Math.min(r.end, Math.max(r.start, pos));
      engine.seek(review.pos);
      onChange(api.state());
    },
    // Ein Bild vor oder zurueck (haelt die Wiedergabe an).
    step(dir) {
      if (mode !== 'review') return;
      review.paused = true;
      const t = engine.neighborTime(dir);
      if (t === null) return;
      review.pos = t;
      if (dir > 0) engine.advanceTo(t); else engine.seek(t);
      onChange(api.state());
    },
    reviewState() {
      const r = engine ? engine.range() : null;
      return { pos: review.pos, start: r ? r.start : 0, end: r ? r.end : 0, paused: review.paused, speed: review.speed };
    },

    // Zugriff auf alle Bilder des Rueckblicks (fuer die Weightlifting-Analyse).
    frames(opts) {
      if (mode !== 'review' || !engine) throw new Error('Bilder lassen sich nur im Rückblick lesen');
      return engine.openReader(opts);
    },
    get kind() { return engine ? engine.kind : 'none'; },
    get reviewId() { return reviewId; },
    state: () => ({ seconds, mode, kind: engine ? engine.kind : 'none', paused: review.paused, speed: review.speed }),
    stats: () => (engine ? engine.stats() : { kind: 'none', queued: 0, shown: 0, spanMs: 0 }),
    stop() {
      clearInterval(timer); timer = 0;
      if (engine) engine.stop();
      engine = null; seconds = 0; mode = 'live'; canvas.hidden = true;
    },
  };
  return api;
}
