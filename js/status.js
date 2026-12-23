// Zustandsanzeige und Ueberwachung "keine Verbindung moeglich".
export const STATUS_TEXT = {
  verbinde: 'Verbinde …',
  verbunden: 'Verbunden',
  neu: 'Verbinde neu …',
  getrennt: 'Getrennt',
};
export const NO_CONNECTION_MS = 20000;
export const NO_CONNECTION_TEXT = 'Keine Verbindung möglich. Bringe beide Geräte ins gleiche WLAN und versuche es erneut.';

export function createStatus(el, { onStuck = () => {}, onUnstuck = () => {}, stuckMs = NO_CONNECTION_MS } = {}) {
  let state = '', timer = 0, stuck = false;
  return {
    get state() { return state; },
    set(next) {
      if (next === state) return;
      state = next;
      el.textContent = STATUS_TEXT[next] || '';
      el.dataset.state = next;
      clearTimeout(timer);
      if (next === 'verbinde' || next === 'neu') {
        timer = setTimeout(() => { stuck = true; onStuck(); }, stuckMs);
      } else if (stuck) { stuck = false; onUnstuck(); }
    },
    stop() { clearTimeout(timer); },
  };
}
