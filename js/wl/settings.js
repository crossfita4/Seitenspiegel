// Einstellungen der Weightlifting-Analyse, auf dem Geraet gemerkt.
export const KEY = 'seitenspiegel.wl';
export const DEFAULTS = Object.freeze({ enabled: false, plateCm: 45, barKg: null, hintsSeen: false });
export const PLATE_MIN = 15, PLATE_MAX = 60, BAR_MIN = 1, BAR_MAX = 400;

function num(v) { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v); return Number.isFinite(n) ? n : null; }

// Beliebige Eingaben auf gueltige Werte bringen.
export function normalize(raw = {}) {
  const plate = num(raw.plateCm), bar = raw.barKg === '' || raw.barKg == null ? null : num(raw.barKg);
  return {
    enabled: raw.enabled === true,
    plateCm: plate === null ? DEFAULTS.plateCm : Math.min(PLATE_MAX, Math.max(PLATE_MIN, Math.round(plate * 10) / 10)),
    barKg: bar === null ? null : Math.min(BAR_MAX, Math.max(BAR_MIN, Math.round(bar * 10) / 10)),
    hintsSeen: raw.hintsSeen === true,
  };
}

function storageOrNull() { try { return globalThis.localStorage || null; } catch (_) { return null; } }

export function loadSettings(storage = storageOrNull()) {
  try { return normalize(JSON.parse((storage && storage.getItem(KEY)) || '{}') || {}); } catch (_) { return normalize(); }
}

export function saveSettings(patch, storage = storageOrNull()) {
  const next = normalize({ ...loadSettings(storage), ...patch });
  try { if (storage) storage.setItem(KEY, JSON.stringify(next)); } catch (_) { /* privater Modus: gilt nur fuer diese Sitzung */ }
  return next;
}
