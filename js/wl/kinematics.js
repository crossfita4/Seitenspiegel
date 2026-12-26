// Rechnung der Weightlifting-Analyse: aus der Bahn der Scheibenmitte werden
// Weg, Geschwindigkeit, Beschleunigung, Kraft und Leistung.
// Eingabe: samples = [{ t, mt, x, y, ok }] nach Zeit sortiert, x und y als
// Anteil im Bild (0..1); opts = { plateCm, barKg, w, h, r } mit Bildgroesse in
// Pixeln und Scheibenradius r als Anteil der Bildhoehe.
export const G = 9.81;
export const MIN_LIFT_M = 0.20;     // ab diesem Hub zaehlt eine Bewegung als Lift
export const MAX_PLAUSIBLE_V = 6;   // m/s; darueber gilt die Messung als unsicher
const REST_V = 0.12;                // m/s: darunter ruht die Hantel
const REST_MIN_S = 0.15;
const UP_V = 0.05;                  // m/s: ab hier zaehlt Aufwaertsbewegung
const DROP_V = 3;                   // m/s abwaerts: fallen gelassene Hantel
export const FIT = { v: 3, a: 4, p: 4 };   // Nachbarn je Seite fuer Geschwindigkeit, Beschleunigung und die gezeichnete Bahn
const OUTLIER_PX = 2;               // kleinster Sprung, der als Ausreisser gilt (Pixel der Analysegroesse)

// Zeitachse in Sekunden aus den Kamerazeiten; bei Spruengen gilt die Uhr des Geraets.
function timeAxis(samples) {
  const tau = new Float64Array(samples.length);
  for (let i = 1; i < samples.length; i++) {
    const dm = samples[i].mt - samples[i - 1].mt, dt = samples[i].t - samples[i - 1].t;
    tau[i] = tau[i - 1] + ((Number.isFinite(dm) && dm >= 4 && dm <= 250 ? dm : Math.max(1, dt)) / 1000);
  }
  return tau;
}

// Ausgleichsparabel durch die Nachbarn eines Punktes: liefert geglaettete Lage,
// Geschwindigkeit und Beschleunigung an dieser Stelle. Verwendet werden je Seite
// die n naechsten gemessenen Punkte (use), hoechstens eine halbe Sekunde entfernt,
// gewichtet nach der Staerke des Treffers (wt): Verwischte Bilder zaehlen weniger.
// Ueberbrueckte Punkte und Ausreisser zaehlen nicht als Messung; ihre Lage ergibt
// sich aus den Nachbarn.
function localFit(tau, val, use, wt, i, n) {
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, b0 = 0, b1 = 0, b2 = 0, cnt = 0;
  const add = (j) => { const d = tau[j] - tau[i], d2 = d * d, q = wt[j]; s0 += q; s1 += q * d; s2 += q * d2; s3 += q * d2 * d; s4 += q * d2 * d2; b0 += q * val[j]; b1 += q * val[j] * d; b2 += q * val[j] * d2; cnt++; };
  if (use[i]) add(i);
  for (let j = i - 1, k = 0; j >= 0 && k < n && tau[i] - tau[j] <= 0.5; j--) if (use[j]) { add(j); k++; }
  for (let j = i + 1, k = 0; j < tau.length && k < n && tau[j] - tau[i] <= 0.5; j++) if (use[j]) { add(j); k++; }
  if (cnt < 3) return { p: val[i], v: 0, a: 0 };
  const det = s0 * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s3 * s2) + s2 * (s1 * s3 - s2 * s2);
  if (Math.abs(det) < 1e-12 * s0 * s0 * s0) return { p: val[i], v: 0, a: 0 };
  const c0 = (b0 * (s2 * s4 - s3 * s3) - s1 * (b1 * s4 - s3 * b2) + s2 * (b1 * s3 - s2 * b2)) / det;
  const c1 = (s0 * (b1 * s4 - b2 * s3) - b0 * (s1 * s4 - s3 * s2) + s2 * (s1 * b2 - s2 * b1)) / det;
  const c2 = (s0 * (s2 * b2 - s3 * b1) - s1 * (s1 * b2 - s2 * b1) + b0 * (s1 * s3 - s2 * s2)) / det;
  return { p: c0, v: c1, a: 2 * c2 };
}

// Ausreisser: einzelne Punkte, die deutlich neben der Verbindung ihrer beiden
// Nachbarn liegen (z. B. ein verwischtes Bild, in dem der Kreis daneben sitzt).
// Massstab ist die uebliche Abweichung in der Umgebung, damit gleichmaessige
// Beschleunigung nicht als Ausreisser gilt. Rueckgabe: Feld mit 1 = Ausreisser.
export function findOutliers(tau, X, Y, use, minDev) {
  const n = tau.length, dev = new Float64Array(n), out = new Uint8Array(n);
  const prev = (i) => { for (let j = i - 1; j >= 0 && tau[i] - tau[j] <= 0.25; j--) if (use[j]) return j; return -1; };
  const next = (i) => { for (let j = i + 1; j < n && tau[j] - tau[i] <= 0.25; j++) if (use[j]) return j; return -1; };
  for (let i = 0; i < n; i++) {
    if (!use[i]) continue;
    const a = prev(i), b = next(i);
    if (a < 0 || b < 0) continue;
    const f = (tau[i] - tau[a]) / (tau[b] - tau[a]);
    dev[i] = Math.hypot(X[i] - (X[a] + (X[b] - X[a]) * f), Y[i] - (Y[a] + (Y[b] - Y[a]) * f));
  }
  for (let i = 0; i < n; i++) {
    if (!(dev[i] > minDev)) continue;
    const near = [];
    for (let j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 5); j++) if (j !== i && use[j]) near.push(dev[j]);
    if (near.length < 4) continue;
    near.sort((p, q) => p - q);
    const a = prev(i), b = next(i);
    if (dev[i] > 4 * 1.4826 * near[near.length >> 1] && dev[i] >= dev[a] && dev[i] >= dev[b]) out[i] = 1;
  }
  return out;
}

// Bewegungsabschnitte zwischen Ruhephasen; je Abschnitt Hub und hoechster Punkt.
// Stellen ohne sichere Lage (null) gehoeren zum laufenden Abschnitt: Eine Luecke
// mitten im Lift trennt ihn nicht, und ein Lift, der ganz in einer Luecke liegt,
// wird am Hoehenunterschied der Ruhelagen davor und danach erkannt.
function findLift(S) {
  const n = S.length, rest = new Uint8Array(n);
  for (let i = 0; i < n; i++) rest[i] = S[i] && Math.hypot(S[i].vx, S[i].vy) < REST_V ? 1 : 0;
  // kurze Ruhe (z. B. Umkehrpunkt) zaehlt nicht als Ruhe
  for (let i = 0; i < n;) {
    if (!rest[i]) { i++; continue; }
    let j = i; while (j < n && rest[j]) j++;
    if (S[j - 1].tau - S[i].tau < REST_MIN_S && i > 0 && j < n) for (let k = i; k < j; k++) rest[k] = 0;
    i = j;
  }
  const found = [];
  for (let i = 0; i < n;) {
    if (rest[i]) { i++; continue; }
    let j = i; while (j < n && !rest[j]) j++;
    let a = i - 1, b = j;                                    // je ein Ruhepunkt davor und danach
    if (a < 0) { a = i; while (a < j && !S[a]) a++; }
    if (b > n - 1) { b = j - 1; while (b > a && !S[b]) b--; }
    if (a < b && S[a] && S[b]) {
      let low = S[a].H, iLow = a, rise = 0, vDown = 0;
      for (let k = a; k <= b; k++) { if (!S[k]) continue; if (S[k].H < low) { low = S[k].H; iLow = k; } rise = Math.max(rise, S[k].H - low); vDown = Math.min(vDown, S[k].vy); }
      let iPeak = iLow; for (let k = iLow; k <= b; k++) if (S[k] && S[k].H > S[iPeak].H + 0.005) iPeak = k;
      const dropped = -vDown > DROP_V && S[iPeak].H < S[a].H + 0.05;  // fallen gelassen und nur aufgesprungen
      if (rise >= MIN_LIFT_M && !dropped && iPeak > iLow) found.push({ i0: a <= iLow ? a : iLow, i1: iPeak });
    }
    i = j;
  }
  // Der letzte Lift gewinnt, auch wenn er in einer Luecke liegt: Dann meldet die App
  // «nicht sicher gefunden», statt stillschweigend einen aelteren Lift zu zeigen.
  const pick = found[found.length - 1];
  return pick ? { i0: pick.i0, i1: pick.i1 } : null;
}

export function metricsFor(S, i0, i1, barKg) {
  const base = S[i0];
  let maxH = -Infinity, tMaxH = i0, left = 0, right = 0, vMax = 0, tV = i0, fMax = null, tF = i0, pMax = null, tP = i0;
  let upT = 0, vSum = 0, pSum = 0, anyV = 0;
  for (let i = i0; i <= i1; i++) {
    const s = S[i]; if (!s) continue;
    const h = s.H - base.H, dx = s.X - base.X;
    if (h > maxH) { maxH = h; tMaxH = i; }
    left = Math.max(left, -dx); right = Math.max(right, dx);
    anyV = Math.max(anyV, Math.hypot(s.vx, s.vy));
    if (s.vy > vMax) { vMax = s.vy; tV = i; }
    if (s.vy > UP_V) {
      const next = S[Math.min(i1, i + 1)], dt = next && next !== s ? Math.min(0.2, next.tau - s.tau) : 0;
      upT += dt; vSum += s.vy * dt;
      if (barKg) {
        const F = barKg * (G + s.ay), P = F * s.vy;
        if (fMax === null || F > fMax) { fMax = F; tF = i; }
        if (pMax === null || P > pMax) { pMax = P; tP = i; }
        pSum += P * dt;
      }
    }
  }
  return {
    maxHeightCm: maxH * 100, devLeftCm: left * 100, devRightCm: right * 100,
    vMax, vMean: upT > 0 ? vSum / upT : 0,
    fMax, pMax, pMean: barKg && upT > 0 ? pSum / upT : null,
    at: { maxHeight: tMaxH, vMax: tV, fMax: tF, pMax: tP },
    implausible: anyV > MAX_PLAUSIBLE_V,
  };
}

export function analyze(samples, { plateCm = 45, barKg = null, w, h, r }, manual = null) {
  const n = samples.length, mPerPx = plateCm / 100 / (2 * r * h);
  const tau = timeAxis(samples), ok = samples.map((s) => !!s.ok), use = samples.map((s) => !!s.ok && !s.bridged);
  const X = samples.map((s) => (s.ok ? s.x * w * mPerPx : 0)), Y = samples.map((s) => (s.ok ? -s.y * h * mPerPx : 0)); // oben ist positiv
  const bad = findOutliers(tau, X, Y, use, OUTLIER_PX * mPerPx);
  for (let i = 0; i < n; i++) if (bad[i]) use[i] = false;
  // Gewicht je Punkt: Staerke des Treffers im Verhaeltnis zur ueblichen Staerke
  const scores = samples.filter((s, i) => use[i] && s.score > 0).map((s) => s.score).sort((p, q) => p - q), mid = scores.length ? scores[scores.length >> 1] : 0;
  const wt = samples.map((s, i) => (use[i] ? (mid > 0 && s.score > 0 ? Math.min(1, Math.max(0.2, s.score / mid)) ** 2 : 1) : 0));
  const S = new Array(n).fill(null), path = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue;
    const fx = localFit(tau, X, use, wt, i, FIT.v), fy = localFit(tau, Y, use, wt, i, FIT.v), ay = localFit(tau, Y, use, wt, i, FIT.a).a;
    S[i] = { tau: tau[i], X: fx.p, H: fy.p, vx: fx.v, vy: fy.v, ay };
    // Gezeichnete Bahn: etwas staerker geglaettet, als Anteil der Bildgroesse wie die Messpunkte
    path[i] = { x: localFit(tau, X, use, wt, i, FIT.p).p / (w * mPerPx), y: -localFit(tau, Y, use, wt, i, FIT.p).p / (h * mPerPx) };
  }
  const first = S.findIndex(Boolean), last = n - 1 - [...S].reverse().findIndex(Boolean);
  if (first < 0) return { ok: false, flags: { noLift: true, implausible: false }, series: [], path: [], section: null, metrics: null, mPerPx };
  const auto = findLift(S);
  let section;
  if (manual && S[manual.i0] && S[manual.i1] && manual.i1 > manual.i0) section = { i0: manual.i0, i1: manual.i1, auto: false };
  else section = auto ? { ...auto, auto: true } : { i0: first, i1: last, auto: true };
  const noLift = !auto && !(manual && section.auto === false);
  const m = metricsFor(S, section.i0, section.i1, barKg);
  const base = S[section.i0];
  const series = samples.map((s, i) => (S[i] ? {
    t: s.t, s: S[i].tau - base.tau, h: (S[i].H - base.H) * 100, dx: (S[i].X - base.X) * 100, v: S[i].vy,
    F: barKg ? barKg * (G + S[i].ay) : null, P: barKg ? barKg * (G + S[i].ay) * S[i].vy : null,
  } : null));
  return {
    ok: true, mPerPx, series, path, outliers: bad.reduce((c, v) => c + v, 0), section, autoSection: auto,
    metrics: noLift ? null : { ...m, at: Object.fromEntries(Object.entries(m.at).map(([k, i]) => [k, samples[i].t])) },
    flags: { noLift, implausible: m.implausible },
  };
}

// Index der Probe, die zu einer Stelle des Rueckblicks gehoert (letzte mit t <= pos).
export function indexAt(samples, pos) {
  let lo = 0, hi = samples.length - 1, ans = 0;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (samples[mid].t <= pos) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}
