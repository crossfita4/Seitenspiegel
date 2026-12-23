// Warteschlange fuer die Verzoegerung: Eintraege werden mit ihrer Aufnahmezeit
// abgelegt und erst herausgegeben, wenn sie mindestens `delayMs` alt sind.
export class DelayQueue {
  constructor() {
    this.items = [];
  }
  get length() {
    return this.items.length;
  }
  push(item, t) {
    this.items.push({ item, t });
  }
  // Alle Eintraege, die jetzt faellig sind, in Aufnahmereihenfolge.
  due(now, delayMs) {
    const limit = now - delayMs;
    let n = 0;
    while (n < this.items.length && this.items[n].t <= limit) n++;
    return n ? this.items.splice(0, n).map((e) => e.item) : [];
  }
  // Zeit bis der aelteste Eintrag faellig ist (0 = sofort, null = leer).
  msUntilNext(now, delayMs) {
    if (!this.items.length) return null;
    return Math.max(0, this.items[0].t + delayMs - now);
  }
  oldestAgeMs(now) {
    return this.items.length ? now - this.items[0].t : 0;
  }
  clear() {
    const all = this.items.map((e) => e.item);
    this.items = [];
    return all;
  }
}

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
