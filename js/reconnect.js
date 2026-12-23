// Wiederholt einen Verbindungsversuch mit wachsendem Abstand, bis er gelingt
// oder abgebrochen wird.
export function backoffMs(attempt) {
  return Math.min(8000, 500 * 2 ** attempt);
}

export function createRetry(fn, { onAttempt = () => {} } = {}) {
  let stopped = false, running = false, timer = 0;
  async function loop() {
    if (running) return;
    running = true;
    for (let attempt = 0; !stopped; attempt++) {
      onAttempt(attempt);
      try { await fn(); running = false; return true; } catch (_) { /* weiter versuchen */ }
      await new Promise((r) => { timer = setTimeout(r, backoffMs(attempt)); });
    }
    running = false;
    return false;
  }
  return { start: loop, stop() { stopped = true; clearTimeout(timer); }, get running() { return running; } };
}
