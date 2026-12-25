// Verfolgt die Scheibe von Bild zu Bild. Gesucht wird nur in der Umgebung
// der erwarteten Lage, mit dem bekannten Radius. Faellt die Trefferstaerke
// unter einen Anteil des Ausgangswerts, gilt die Scheibe als verloren:
// Dann wird keine Lage geraten, sondern mit groesserem Suchfeld weitergesucht.
import { findCircleNear } from './circle.js';

export const LOST_BELOW = 0.38;   // Anteil der Ausgangsstaerke
const REACH_MIN = 10;             // Suchfeld in Pixeln der Analysegroesse
const REACH_LOST_STEP = 6;
const REACH_LOST_MAX = 60;
// Wiederfinden nach laengerem Verlust (z. B. fallen gelassene Hantel, unscharf im Fall):
// Die Hantel bewegt sich in der Seitenansicht fast nur senkrecht. Deshalb wird in
// einem senkrechten Streifen um die letzte sichere Lage ueber die ganze Bildhoehe
// gesucht, mit strengerer Schwelle, damit die Verfolgung nicht auf etwas anderes springt.
const REACQ_AFTER = 5;            // verlorene Bilder bis zur ersten Streifensuche
const REACQ_EVERY = 3;
export const REACQ_BAND = 3.5;    // halbe Streifenbreite in Scheibenradien
export const REACQ_SCORE = 0.6;   // Anteil der Ausgangsstaerke

export function createTracker({ x, y, r, score }) {
  let cx = x, cy = y, vx = 0, vy = 0, lost = 0;
  const r0 = r, ref = score;
  return {
    get lost() { return lost; },
    // Naechstes Bild; `gap` = Anzahl Bildabstaende seit dem letzten Aufruf (meist 1).
    step(gray, w, h, gap = 1) {
      const px = cx + vx * gap, py = cy + vy * gap;
      const reach = Math.min(REACH_LOST_MAX, Math.max(REACH_MIN, 2 * Math.hypot(vx, vy) * gap + 8) + lost * REACH_LOST_STEP);
      const c = findCircleNear(gray, w, h, { x: px, y: py, r: r0, reach });
      if (!c || c.score < LOST_BELOW * ref) {
        lost++;
        vx *= 0.7; vy *= 0.7; // ohne Sicht nicht weiterlaufen lassen
        if (lost >= REACQ_AFTER && (lost - REACQ_AFTER) % REACQ_EVERY === 0) {
          const g = findCircleNear(gray, w, h, { x: cx, y: h / 2, r: r0, reach: REACQ_BAND * r0, reachY: h / 2, tol: 0.05, step: Math.max(0.5, r0 * 0.025) });
          if (g && g.score >= REACQ_SCORE * ref) { cx = g.x; cy = g.y; vx = 0; vy = 0; lost = 0; return { x: cx, y: cy, r: g.r, score: g.score, ok: true, reacquired: true }; }
        }
        return { x: null, y: null, r: r0, score: c ? c.score : 0, ok: false };
      }
      if (lost === 0) { vx = (c.x - cx) / gap; vy = (c.y - cy) / gap; } else { vx = 0; vy = 0; }
      cx = c.x; cy = c.y; lost = 0;
      return { x: cx, y: cy, r: c.r, score: c.score, ok: true };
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
