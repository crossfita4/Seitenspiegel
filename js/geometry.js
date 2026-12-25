// Rechenhilfen fuer das Zeichnen ueber dem Bild.

// Rechteck, in dem ein Bild der Groesse mw x mh in einer Flaeche bw x bh liegt,
// wenn es vollstaendig und unverzerrt eingepasst wird (object-fit: contain).
export function fitContain(bw, bh, mw, mh) {
  if (!(bw > 0 && bh > 0 && mw > 0 && mh > 0)) return { x: 0, y: 0, w: Math.max(0, bw), h: Math.max(0, bh) };
  const k = Math.min(bw / mw, bh / mh);
  const w = mw * k, h = mh * k;
  return { x: (bw - w) / 2, y: (bh - h) / 2, w, h };
}

export function clamp01(v) { return Math.min(1, Math.max(0, v)); }

// Bildschirmpunkt -> Anteil im Bild (0..1) und zurueck.
export function toNorm(p, rect) { return { x: clamp01((p.x - rect.x) / rect.w), y: clamp01((p.y - rect.y) / rect.h) }; }
export function fromNorm(n, rect) { return { x: rect.x + n.x * rect.w, y: rect.y + n.y * rect.h }; }

// Winkel am Scheitel v zwischen den Schenkeln zu a und b, in Grad (0..180).
export function angleDeg(a, v, b) {
  const ax = a.x - v.x, ay = a.y - v.y, bx = b.x - v.x, by = b.y - v.y;
  const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
  if (!la || !lb) return 0;
  const cos = Math.min(1, Math.max(-1, (ax * bx + ay * by) / (la * lb)));
  return (Math.acos(cos) * 180) / Math.PI;
}

// Neigung einer Linie gegen die Waagrechte, in Grad (0..90).
export function tiltDeg(a, b) {
  const d = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
  return d > 90 ? 180 - d : d;
}

// Groesse eines Bildes fuer die Analyse: laengste Seite = maxSide. Die Uebertragung
// wechselt die Aufloesung von sich aus; damit alle Bilder eines Rueckblicks genau gleich
// gross sind, gilt die Groesse des ersten Bildes (ref) fuer alle mit gleichem Seitenverhaeltnis.
export function scaledSize(fw, fh, maxSide, ref) {
  const k = maxSide / Math.max(fw, fh);
  let w = Math.max(2, Math.round(fw * k)), h = Math.max(2, Math.round(fh * k));
  if (!ref.w) { ref.w = w; ref.h = h; } else if (Math.abs(w / h - ref.w / ref.h) < 0.02) { w = ref.w; h = ref.h; }
  return { w, h };
}
