// Kuenstliche Lift-Szene fuer automatische Tests (?cam=synthetic&scene=lift):
// ein gezeichnetes Gym mit einer Hantelscheibe, die eine bekannte Bahn faehrt.
// Wird nur in Tests geladen.
export const SCENE = { w: 360, h: 640, plateR: 28, plateCm: 45, x0: 118, y0: 512 };
export const PX_PER_M = (2 * SCENE.plateR) / (SCENE.plateCm / 100);
const LOWER_S = 1.2; // Dauer des Ablassens nach dem Halten

const ease = (u) => u * u * u * (10 - 15 * u + 6 * u * u); // ruckfreier Verlauf 0..1
const clamp01 = (u) => Math.min(1, Math.max(0, u));

// Lage der Scheibenmitte (Pixel der Szene) zur Zeit t (Sekunden) fuer eine Liste von Lifts.
// Lift: { start, hub (m), dur (s), dev (m), hold (s) }
export function plateAt(t, lifts) {
  let x = SCENE.x0, y = SCENE.y0;
  for (const L of lifts) {
    if (t < L.start) break;
    const up = clamp01((t - L.start) / L.dur);
    const down = clamp01((t - L.start - L.dur - L.hold) / LOWER_S);
    y = SCENE.y0 - L.hub * PX_PER_M * (ease(up) - ease(down));
    x = SCENE.x0 + L.dev * PX_PER_M * Math.sin(2 * Math.PI * up) * (1 - 0.5 * up) * (down > 0 ? 0 : 1);
  }
  return { x, y };
}

// Wahre Kennwerte der Aufwaertsbewegung eines Lifts (aus der Bahn berechnet).
export function liftTruth(L) {
  const pts = []; let vMax = 0, left = 0, right = 0, prev = null;
  for (let t = L.start; t <= L.start + L.dur + 1e-9; t += 0.002) {
    const p = plateAt(t, [L]);
    pts.push({ x: p.x / SCENE.w, y: p.y / SCENE.h });
    if (prev) vMax = Math.max(vMax, (prev.y - p.y) / PX_PER_M / 0.002);
    left = Math.max(left, (SCENE.x0 - p.x) / PX_PER_M); right = Math.max(right, (p.x - SCENE.x0) / PX_PER_M);
    prev = p;
  }
  return { hubCm: L.hub * 100, vMax, devLeftCm: left * 100, devRightCm: right * 100, path: pts };
}

export function createLiftScene() {
  const { w, h } = SCENE;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;
  let lifts = [], plateVisible = true, plateScale = 1, cover = null;

  function drawOnce(t) {
    ctx.fillStyle = '#cdd2d6'; ctx.fillRect(0, 0, w, h);                 // Wand
    ctx.fillStyle = '#23262a'; ctx.fillRect(0, 0, w, 150);               // dunkle Decke
    ctx.fillStyle = '#f4f6f7'; ctx.fillRect(200, 250, 60, 70); ctx.fillRect(270, 250, 60, 70); ctx.fillRect(8, 200, 40, 110); // Fenster
    ctx.fillStyle = '#3a3d41'; ctx.fillRect(0, 540, w, h - 540);         // Boden
    ctx.fillStyle = '#b98f5a'; ctx.fillRect(30, 528, 230, 16);           // Plattform
    ctx.fillStyle = '#16181a'; ctx.fillRect(318, 130, 9, 410); ctx.fillRect(238, 305, 70, 8); ctx.fillRect(244, 313, 8, 227); ctx.fillRect(292, 313, 8, 227); // Staender
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.ellipse(110, 590, 22, 7, 0, 0, 2 * Math.PI); ctx.fill();   // Scheibe am Boden (liegend)
    const p = plateAt(t, lifts), r = SCENE.plateR * plateScale;
    ctx.fillStyle = '#2b2f36';                                           // Athlet hinter der Hantel
    ctx.fillRect(p.x + 26, Math.min(p.y + 20, 440), 34, 540 - Math.min(p.y + 20, 440));
    ctx.beginPath(); ctx.arc(p.x + 43, Math.min(p.y + 20, 440) - 14, 13, 0, 2 * Math.PI); ctx.fill();
    if (plateVisible) {
      ctx.save(); ctx.translate(p.x, p.y);
      ctx.fillStyle = '#d9b233'; ctx.beginPath(); ctx.arc(9, 3, r * 0.55, 0, 2 * Math.PI); ctx.fill();          // kleine Scheibe dahinter
      ctx.fillStyle = '#8a8f94'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 2 * Math.PI); ctx.fill();                 // Scheibe
      ctx.rotate(t * 1.3);                                                                                      // Beschriftung dreht mit
      ctx.strokeStyle = '#e8eaec'; ctx.lineWidth = r * 0.16; ctx.setLineDash([r * 0.5, r * 0.35]);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#1c1e21'; ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, 2 * Math.PI); ctx.fill();          // Nabe
      ctx.restore();
    }
    if (cover && t >= cover.from && t < cover.to) { ctx.fillStyle = '#2b2f36'; ctx.fillRect(p.x - 46, p.y - 46, 92, 92); } // Verdeckung
  }
  // Drei Teilbilder mitteln: ergibt Bewegungsunschaerfe wie bei einer echten Belichtung.
  function paint() {
    const t = now();
    for (let k = 0; k < 3; k++) { ctx.globalAlpha = 1 / (k + 1); drawOnce(t - (2 - k) * 0.006); }
    ctx.globalAlpha = 1;
  }
  paint();
  const timer = setInterval(paint, 1000 / 30);
  const stream = canvas.captureStream(30);
  stream.getVideoTracks()[0].addEventListener('ended', () => clearInterval(timer));

  const control = {
    // Lift planen; Rueckgabe: wahre Kennwerte und Zeitpunkte (Wanduhr, ms).
    lift({ inMs = 300, hub = 1.2, dur = 1.125, dev = 0.04, hold = 1.5 } = {}) {
      const L = { start: now() + inMs / 1000, hub, dur, dev, hold };
      lifts.push(L);
      const wall = Date.now() + inMs;
      return { ...liftTruth(L), startAt: wall, topAt: wall + dur * 1000, doneAt: wall + (dur + hold + LOWER_S) * 1000 };
    },
    cover(inMs, durMs) { cover = { from: now() + inMs / 1000, to: now() + (inMs + durMs) / 1000 }; },
    showPlate(on) { plateVisible = on; },
    scalePlate(f) { plateScale = f; },
    reset() { lifts = []; cover = null; },
    pose() { const p = plateAt(now(), lifts); return { x: p.x / w, y: p.y / h, r: (SCENE.plateR * plateScale) / h }; },
    rest: { x: SCENE.x0 / w, y: SCENE.y0 / h, r: SCENE.plateR / h },
    flash() { return Date.now(); }, dark() { return Date.now(); },
    size: () => ({ width: w, height: h }),
  };
  return { stream, control };
}
