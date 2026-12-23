// Grenzen und Anzeige der Verzoegerung.
export const DELAY_MIN = 0;
export const DELAY_MAX = 10;
export function clampDelay(sec) {
  const n = Math.round(Number(sec));
  if (!Number.isFinite(n)) return 0;
  return Math.min(DELAY_MAX, Math.max(DELAY_MIN, n));
}
export function delayLabel(sec) {
  return sec > 0 ? `\u2212${sec} s` : 'LIVE';
}
