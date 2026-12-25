// Liest Rolle, Kurzcode und Testschalter aus der Adresse.
//   #/w          Wiedergabegeraet
//   #/a          Aufnahmegeraet, Code wird eingetippt
//   #/a/4827     Aufnahmegeraet, Code aus dem QR-Code
//   #/c          Aufnahmen auf diesem Geraet
export function parseRoute(hash = '', search = '') {
  const parts = String(hash).replace(/^#\/?/, '').split('/').filter(Boolean);
  const q = new URLSearchParams(search);
  const opts = {
    signal: q.get('signal') === 'local' ? 'local' : 'peerjs',
    cam: q.get('cam') === 'synthetic' ? 'synthetic' : 'device',
    peer: q.get('peer') || '',
    ice: q.get('ice') === 'block' ? 'block' : 'default',
    engine: q.get('engine') === 'frames' ? 'frames' : 'auto',
    scene: q.get('scene') === 'lift' ? 'lift' : 'default',
  };
  if (parts[0] === 'w') return { view: 'player', code: null, ...opts };
  if (parts[0] === 'c') return { view: 'clips', code: null, ...opts };
  if (parts[0] === 'a') {
    const code = /^\d{4}$/.test(parts[1] || '') ? parts[1] : null;
    return { view: 'recorder', code, ...opts };
  }
  return { view: 'home', code: null, ...opts };
}

// Adresse, die im QR-Code steckt. Testschalter (?signal=...) bleiben erhalten.
export function joinUrl(origin, pathname, search, code) {
  return `${origin}${pathname}${search || ''}#/a/${code}`;
}
