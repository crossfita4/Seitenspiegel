// Verfolgt die Scheibe von Bild zu Bild. Gesucht wird nur in der Umgebung
// der erwarteten Lage, mit dem bekannten Radius. Faellt die Trefferstaerke
// unter einen Anteil des Ausgangswerts, gilt die Scheibe als verloren:
// Dann wird keine Lage geraten, sondern mit groesserem Suchfeld weitergesucht.
import { findCircleNear } from './circle.js';

export const LOST_BELOW = 0.38;   // Anteil der Ausgangsstaerke
// In schneller Bewegung ist die Scheibe verwischt und der Treffer schwaecher. Ein
// schwaecherer Treffer zaehlt deshalb, wenn die Hantel in Bewegung ist und er dort
// liegt, wo sie nach ihrer bisherigen Bewegung sein muss. In Ruhe gilt das nicht:
// Dort bedeutet ein schwacher Treffer, dass die Scheibe verdeckt ist.
export const WEAK_BELOW = 0.28;   // Anteil der Ausgangsstaerke
const WEAK_DIST = 0.3;            // erlaubter Abstand zur erwarteten Lage, in Scheibenradien
const WEAK_SPEED = 3;             // ab dieser Bewegung in Pixeln je Bild
const WEAK_MAX_LOST = 3;          // nicht mehr nach laengerem Verlust
const REACH_MIN = 10;             // Suchfeld in Pixeln der Analysegroesse
const REACH_LOST_STEP = 10;
const REACH_LOST_MAX = 90;
const V_KEEP = 0.95;              // ohne Sicht laeuft die erwartete Lage mit fast gleichem Tempo weiter
const V_MIX = 0.7, V_MIX_WEAK = 0.4; // Anteil der neu gemessenen Bewegung
const FAST_KEEP = 0.85;
// Wiederfinden nach laengerem Verlust (z. B. fallen gelassene Hantel, unscharf im Fall):
// Die Hantel bewegt sich in der Seitenansicht fast nur senkrecht. Deshalb wird in
// einem senkrechten Streifen um die letzte sichere Lage ueber die ganze Bildhoehe
// gesucht, mit strengerer Schwelle, damit die Verfolgung nicht auf etwas anderes springt.
const REACQ_AFTER = 5;            // verlorene Bilder bis zur ersten Streifensuche
const REACQ_EVERY = 3;
export const REACQ_BAND = 3.5;    // halbe Streifenbreite in Scheibenradien
export const REACQ_SCORE = 0.6;   // Anteil der Ausgangsstaerke

const DRIFT_FRAMES = 6;            // so lange laeuft die erwartete Lage ohne Sicht weiter

export function createTracker({ x, y, r, score }) {
  let cx = x, cy = y;               // erwartete Lage (ohne Sicht laeuft sie kurz weiter)
  let kx = x, ky = y, since = 0;    // letzte sichere Lage und Bilder seither
  let vx = 0, vy = 0, lost = 0;
  let fast = 0;                     // juengstes Tempo, klingt langsam ab: haelt das Suchfeld gross genug
  const r0 = r, ref = score;
  return {
    get lost() { return lost; },
    // Naechstes Bild; `gap` = Anzahl Bildabstaende seit dem letzten Aufruf (meist 1).
    step(gray, w, h, gap = 1) {
      const px = cx + vx * gap, py = cy + vy * gap, sp = Math.hypot(vx, vy) * gap;
      fast = Math.max(sp, fast * FAST_KEEP);
      const reach = Math.min(REACH_LOST_MAX, Math.max(REACH_MIN, 2 * fast + 8) + lost * REACH_LOST_STEP);
      const c = findCircleNear(gray, w, h, { x: px, y: py, r: r0, reach });
      const strong = !!c && c.score >= LOST_BELOW * ref;
      const weak = !strong && !!c && c.score >= WEAK_BELOW * ref && sp >= WEAK_SPEED && lost <= WEAK_MAX_LOST && Math.hypot(c.x - px, c.y - py) <= WEAK_DIST * r0;
      since += gap;
      if (!strong && !weak) {
        lost++;
        // Die erwartete Lage laeuft kurz mit der letzten Bewegung weiter, damit das Suchfeld der Hantel folgt.
        if (lost <= DRIFT_FRAMES) { cx = Math.min(w - 1, Math.max(0, px)); cy = Math.min(h - 1, Math.max(0, py)); vx *= V_KEEP; vy *= V_KEEP; } else { vx = 0; vy = 0; }
        if (lost >= REACQ_AFTER && (lost - REACQ_AFTER) % REACQ_EVERY === 0) {
          const g = findCircleNear(gray, w, h, { x: kx, y: h / 2, r: r0, reach: REACQ_BAND * r0, reachY: h / 2, tol: 0.05, step: Math.max(0.5, r0 * 0.025) });
          if (g && g.score >= REACQ_SCORE * ref) { cx = kx = g.x; cy = ky = g.y; vx = 0; vy = 0; lost = 0; since = 0; return { x: cx, y: cy, r: g.r, score: g.score, ok: true, reacquired: true }; }
        }
        return { x: null, y: null, r: r0, score: c ? c.score : 0, ok: false };
      }
      // Bewegung je Bild seit der letzten sicheren Lage, mit der bisherigen gemittelt: Ein einzelner
      // ungenauer Treffer (verwischtes Bild) darf die erwartete Bewegung nicht auf null setzen.
      const mix = weak ? V_MIX_WEAK : V_MIX;
      vx += mix * ((c.x - kx) / since - vx); vy += mix * ((c.y - ky) / since - vy);
      cx = kx = c.x; cy = ky = c.y; lost = 0; since = 0;
      return { x: cx, y: cy, r: c.r, score: c.score, ok: true, weak };
    },
  };
}

// Kurze Luecken (bis maxGapMs) zwischen zwei sicheren Lagen geradlinig ueberbruecken.
// samples: nach Zeit sortiert, je { t, x, y, ok }. Ueberbrueckte bekommen bridged: true.
export function bridgeGaps(samples, maxGapMs = 300) {
  let i = 0;
  while (i < samples.length) {
    if (samples[i].ok) { i++; continue; }
    let j = i;
    while (j < samples.length && !samples[j].ok) j++;
    const a = samples[i - 1], b = samples[j];
    if (a && b && b.t - a.t <= maxGapMs) {
      for (let k = i; k < j; k++) {
        const f = (samples[k].t - a.t) / (b.t - a.t);
        Object.assign(samples[k], { x: a.x + f * (b.x - a.x), y: a.y + f * (b.y - a.y), ok: true, bridged: true });
      }
    }
    i = j;
  }
  return samples;
}

export function lostRatio(samples, i0 = 0, i1 = samples.length - 1) {
  let n = 0, bad = 0;
  for (let i = i0; i <= i1; i++) { n++; if (!samples[i].ok) bad++; }
  return n ? bad / n : 1;
}
