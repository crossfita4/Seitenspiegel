// Ablauf der Analyse: Bild an einer Stelle des Rueckblicks holen, Scheibe
// vorschlagen oder am Tipp anlegen, dann durch alle Bilder verfolgen.
// Kreise und Bahnpunkte nach aussen als Anteil im Bild: x von der Breite,
// y und Radius r von der Hoehe.
import { findCircleNear, fitCircleAt, suggestCircles } from './circle.js';
import { createTracker, bridgeGaps } from './tracker.js';

const MIN_SCORE = 0.02;
const norm = (c, f) => ({ x: c.x / f.w, y: c.y / f.h, r: c.r / f.h, score: c.score });
const aborted = (signal) => { if (signal && signal.aborted) throw new DOMException('abgebrochen', 'AbortError'); };

export function gopIndexAt(reader, t) {
  let g = 0;
  for (let i = 0; i < reader.gops.length; i++) if (reader.gops[i].start <= t + 0.5) g = i;
  return g;
}

// Das Bild, das an der Stelle t des Rueckblicks gezeigt wird (letztes mit Zeit <= t).
export async function frameAt(reader, t) {
  const gop = gopIndexAt(reader, t), frames = await reader.readGop(gop);
  let index = 0;
  for (let i = 0; i < frames.length; i++) if (frames[i].t <= t + 0.5) index = i;
  return { gop, frames, index, frame: frames[index] };
}

export function suggestIn(frame) { return suggestCircles(frame.gray, frame.w, frame.h).map((c) => norm(c, frame)); }

export function fitAtTap(frame, nx, ny) {
  const c = fitCircleAt(frame.gray, frame.w, frame.h, nx * frame.w, ny * frame.h);
  return c && c.score >= MIN_SCORE ? norm(c, frame) : null;
}

// Liegt an der Markierung wirklich ein Kreis? Liefert seine Lage und Staerke.
export function confirmAt(frame, c, reach = 6) {
  const hit = findCircleNear(frame.gray, frame.w, frame.h, { x: c.x * frame.w, y: c.y * frame.h, r: c.r * frame.h, reach });
  return hit && hit.score >= MIN_SCORE ? norm(hit, frame) : null;
}

// Naechster Lift: die Scheibe der gemerkten Markierung in einem Bild des neuen
// Rueckblicks wiederfinden (zuerst am Ende, dann am Anfang, dann abschnittsweise).
// Gesucht wird in einem senkrechten Streifen um die gemerkte Stelle ueber die ganze
// Bildhoehe: Die Hantel liegt beim naechsten Versuch am selben Ort, kann im
// gewaehlten Bild aber am Boden, auf Hueft- oder ueber Kopfhoehe sein.
export const LOCATE_BAND = 3.5;   // halbe Streifenbreite in Scheibenradien
export const LOCATE_SCORE = 0.6;  // Anteil der Staerke beim Markieren
export async function locateMark(reader, mark, signal) {
  const order = [reader.gops.length - 1, 0];
  for (let g = reader.gops.length - 2; g > 0; g--) order.push(g);
  for (const g of order) {
    aborted(signal);
    const frames = await reader.readGop(g);
    const f = g === 0 ? frames[0] : frames[frames.length - 1];
    if (!f || Math.abs(f.w / f.h - mark.aspect) > 0.02) return null;
    const r = mark.r * f.h;
    const hit = findCircleNear(f.gray, f.w, f.h, { x: mark.x * f.w, y: f.h / 2, r, reach: LOCATE_BAND * r, reachY: f.h / 2, tol: 0.06, step: Math.max(0.5, r * 0.025) });
    if (hit && hit.score >= LOCATE_SCORE * mark.score) return { ...norm(hit, f), r: mark.r, t: f.t, aspect: mark.aspect };
  }
  return null;
}

// Scheibenradius fuer den Massstab: Mittelwert (Median) ueber alle Bilder, in denen die
// Scheibe gefunden wurde. Das ist genauer als der Kreis aus einem einzelnen Bild.
export function medianRadius(samples) {
  const rs = samples.filter((s) => s.ok && s.r > 0).map((s) => s.r).sort((a, b) => a - b);
  if (rs.length < 5) return null;
  const m = rs.length >> 1;
  return rs.length % 2 ? rs[m] : (rs[m - 1] + rs[m]) / 2;
}

// Verfolgt die Scheibe vom markierten Bild aus vor und zurueck durch den ganzen Rueckblick.
export async function runAnalysis({ reader, mark, onProgress = () => {}, signal = null }) {
  const g0 = gopIndexAt(reader, mark.t);
  const first = await reader.readGop(g0);
  let i0 = 0;
  for (let i = 0; i < first.length; i++) if (first[i].t <= mark.t + 0.5) i0 = i;
  const f0 = first[i0], w = f0.w, h = f0.h;
  const found = findCircleNear(f0.gray, w, h, { x: mark.x * w, y: mark.y * h, r: mark.r * h, reach: 6 });
  if (!found || found.score < MIN_SCORE) { const e = new Error('Scheibe an der Markierung nicht gefunden'); e.code = 'mark'; throw e; }
  const start = { x: found.x, y: found.y, r: mark.r * h, score: found.score }; // Radius bleibt der bestaetigte
  const samples = [{ t: f0.t, mt: f0.mt, x: start.x / w, y: start.y / h, r: found.r / h, ok: true, score: start.score }];
  let done = 1;
  const total = reader.total;
  const take = (tr, f) => {
    if (f.w !== w || f.h !== h) return false;               // Bildformat hat gewechselt
    const s = tr.step(f.gray, w, h);
    samples.push({ t: f.t, mt: f.mt, x: s.ok ? s.x / w : null, y: s.ok ? s.y / h : null, r: s.ok ? s.r / h : null, ok: s.ok, score: s.score });
    done++;
    return true;
  };
  let tr = createTracker(start), go = true;
  for (let i = i0 + 1; i < first.length && go; i++) go = take(tr, first[i]);
  for (let g = g0 + 1; g < reader.gops.length && go; g++) {
    aborted(signal);
    for (const f of await reader.readGop(g)) { go = take(tr, f); if (!go) break; }
    onProgress(done / total);
  }
  tr = createTracker(start); go = true;
  for (let i = i0 - 1; i >= 0 && go; i--) go = take(tr, first[i]);
  for (let g = g0 - 1; g >= 0 && go; g--) {
    aborted(signal);
    const frames = await reader.readGop(g);
    for (let i = frames.length - 1; i >= 0 && go; i--) go = take(tr, frames[i]);
    onProgress(done / total);
  }
  samples.sort((a, b) => a.t - b.t);
  bridgeGaps(samples);
  onProgress(1);
  return { samples, w, h, r: medianRadius(samples) ?? mark.r };
}
