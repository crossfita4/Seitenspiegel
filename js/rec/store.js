// Aufnahmen im Browser dieses Geraets ablegen (IndexedDB). Nichts davon
// verlaesst das Geraet; sichern oder teilen muss der Nutzer selbst ausloesen.
const DB = 'seitenspiegel';
const STORE = 'clips';

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('kein Speicher'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Speicher nicht verfügbar'));
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result;
      const req = fn(tx.objectStore(STORE));
      if (req) req.onsuccess = () => { result = req.result; };
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Speichern fehlgeschlagen'));
    });
  } finally { db.close(); }
}

export function clipName(created, mime = 'video/mp4') {
  const d = new Date(created), p = (n) => String(n).padStart(2, '0');
  const ext = mime.includes('webm') ? 'webm' : 'mp4';
  return `Seitenspiegel ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}.${ext}`;
}

export async function addClip({ blob, durationMs, width = 0, height = 0 }) {
  const created = Date.now();
  // Den Browser bitten, die Daten nicht von sich aus zu loeschen (best effort).
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (_) {}
  const id = await run('readwrite', (s) => s.add({ created, durationMs, width, height, bytes: blob.size, mime: blob.type || 'video/mp4', blob }));
  return { id, created, durationMs, bytes: blob.size };
}

export async function listClips() {
  const all = (await run('readonly', (s) => s.getAll())) || [];
  return all.map(({ blob, ...meta }) => meta).sort((a, b) => b.created - a.created);
}
export const getClip = (id) => run('readonly', (s) => s.get(id));
export const deleteClip = (id) => run('readwrite', (s) => s.delete(id));
export async function countClips() { try { return (await run('readonly', (s) => s.count())) || 0; } catch (_) { return 0; } }
