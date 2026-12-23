// Haelt den Bildschirm waehrend einer Sitzung wach, soweit der Browser es zulaesst.
export function createWakeLock() {
  let lock = null, wanted = false, state = 'aus';
  async function acquire() {
    if (!wanted) return;
    if (!('wakeLock' in navigator)) { state = 'nicht unterstützt'; return; }
    try {
      lock = await navigator.wakeLock.request('screen');
      state = 'aktiv';
      lock.addEventListener('release', () => { if (wanted) state = 'freigegeben'; });
    } catch (_) { state = 'abgelehnt'; }
  }
  // Nach einem Wechsel in den Hintergrund gibt der Browser die Sperre frei.
  const onVisible = () => { if (document.visibilityState === 'visible') acquire(); };
  return {
    on() { wanted = true; document.addEventListener('visibilitychange', onVisible); return acquire(); },
    off() { wanted = false; state = 'aus'; document.removeEventListener('visibilitychange', onVisible); if (lock) { lock.release().catch(() => {}); lock = null; } },
    get state() { return state; },
  };
}
