// Kamera des Aufnahmegeraets. Nur Bild, nie Ton.
// Fuer automatische Tests gibt es eine kuenstliche Kamera (?cam=synthetic).

export function cameraErrorText(err) {
  const name = err && err.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Die Kamera ist nicht erlaubt. Erlaube sie in den Einstellungen des Browsers für diese Seite und versuche es erneut.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'Auf diesem Gerät wurde keine Kamera gefunden.';
  }
  if (name === 'NotReadableError') {
    return 'Die Kamera wird gerade von einer anderen App verwendet. Schliesse sie und versuche es erneut.';
  }
  return 'Die Kamera konnte nicht gestartet werden. Versuche es erneut.';
}

export async function openCamera(facing = 'environment') {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const e = new Error('getUserMedia fehlt'); e.name = 'NotFoundError'; throw e;
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
  });
  const [track] = stream.getVideoTracks();
  if (track && 'contentHint' in track) track.contentHint = 'motion';
  return stream;
}

export function stopStream(stream) {
  if (stream) stream.getTracks().forEach((t) => t.stop());
}

// Kuenstliche Kamera: wandernder Balken auf dunklem Grund. `flash()` schaltet
// die Flaeche auf Weiss und meldet den Zeitpunkt, damit Tests die Verzoegerung
// messen koennen. `portrait` liefert ein Hochformat-Bild.
export function openSyntheticCamera({ portrait = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = portrait ? 360 : 640;
  canvas.height = portrait ? 640 : 360;
  const ctx = canvas.getContext('2d');
  let bright = false;
  let n = 0;
  const paint = () => {
    ctx.fillStyle = bright ? '#fff' : '#101418';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = bright ? '#bbb' : '#7cc7c1';
    ctx.fillRect((n * 6) % canvas.width, canvas.height - 24, 40, 24); // Bewegung am unteren Rand
    n++;
  };
  paint();
  const timer = setInterval(paint, 1000 / 30);
  const stream = canvas.captureStream(30);
  stream.getVideoTracks()[0].addEventListener('ended', () => clearInterval(timer));
  const control = {
    flash() { bright = true; paint(); return Date.now(); },
    dark() { bright = false; paint(); return Date.now(); },
    size: () => ({ width: canvas.width, height: canvas.height }),
  };
  return { stream, control };
}
