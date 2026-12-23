// Liste der Aufnahmen auf diesem Geraet: ansehen, sichern oder teilen, loeschen.
import { h, clear } from '../dom.js';
import { listClips, getClip, deleteClip, clipName } from '../rec/store.js';

function fmtDate(ms) {
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}. ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fmtSize(b) { return b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`; }

const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Datei an das Geraet uebergeben. iPhone und iPad: Teilen-Dialog mit «Video
// sichern» (legt sie in die Fotos). Sonst: Download des Browsers.
export async function exportClip(rec) {
  const name = clipName(rec.created, rec.mime);
  if (IS_IOS) {
    try {
      const file = new File([rec.blob], name, { type: rec.mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'shared'; }
    } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(rec.blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'downloaded';
}

export function renderClips(root, { onClose, closeLabel = 'Zurück' }) {
  let playerUrl = null;
  const list = h('div', { class: 'clips' });
  const viewer = h('div', { class: 'clip-viewer', hidden: true });
  const note = h('p', { class: 'small', role: 'status' });
  clear(root);
  root.append(
    h('section', { class: 'page', 'data-view': 'clips' },
      h('div', { class: 'head' }, h('h2', {}, 'Aufnahmen'), h('button', { class: 'btn', 'data-act': 'close', onclick: () => { cleanup(); onClose(); } }, closeLabel)),
      h('p', { class: 'small' }, 'Die Aufnahmen liegen nur im Browser dieses Geräts. Sichere, was du behalten willst, in deine Fotos oder Dateien: Der Browser kann länger ungenutzte Daten von sich aus löschen.'),
      viewer, note, list,
    ),
  );

  function cleanup() { if (playerUrl) { URL.revokeObjectURL(playerUrl); playerUrl = null; } }

  async function show(id) {
    const rec = await getClip(id);
    if (!rec) return;
    cleanup();
    playerUrl = URL.createObjectURL(rec.blob);
    clear(viewer);
    const v = h('video', { controls: true, playsInline: true, muted: true, src: playerUrl });
    v.setAttribute('playsinline', '');
    viewer.append(v);
    viewer.hidden = false;
    v.play().catch(() => {});
    viewer.scrollIntoView({ block: 'start' });
  }

  async function refresh() {
    let clips = [];
    try { clips = await listClips(); } catch (_) { note.textContent = 'Der Speicher dieses Browsers ist nicht verfügbar (zum Beispiel im privaten Modus).'; }
    clear(list);
    list.dataset.count = String(clips.length);
    if (!clips.length) { list.append(h('p', { class: 'lead' }, 'Noch keine Aufnahmen.')); return; }
    for (const c of clips) {
      const del = h('button', { class: 'btn danger', 'data-act': 'delete' }, 'Löschen');
      del.addEventListener('click', async () => {
        if (del.dataset.sure !== '1') { del.dataset.sure = '1'; del.textContent = 'Wirklich löschen?'; setTimeout(() => { del.dataset.sure = ''; del.textContent = 'Löschen'; }, 4000); return; }
        await deleteClip(c.id); viewer.hidden = true; cleanup(); refresh();
      });
      list.append(
        h('div', { class: 'clip', 'data-id': c.id },
          h('div', { class: 'meta' }, h('strong', {}, fmtDate(c.created)), h('span', {}, `${Math.max(1, Math.round(c.durationMs / 1000))} s · ${fmtSize(c.bytes)}`)),
          h('div', { class: 'row' },
            h('button', { class: 'btn', 'data-act': 'view', onclick: () => show(c.id) }, 'Ansehen'),
            h('button', { class: 'btn primary', 'data-act': 'export', onclick: async () => {
              const rec = await getClip(c.id);
              if (!rec) return;
              const r = await exportClip(rec);
              note.textContent = r === 'downloaded' ? 'Die Datei liegt jetzt bei den Downloads dieses Geräts.' : '';
            } }, 'Sichern'),
            del,
          ),
        ),
      );
    }
  }
  refresh();
  return { refresh, cleanup };
}

export function mountClips(root, _route, { goHome }) {
  window.__ssp = { role: 'clips', view: 'clips' };
  const c = renderClips(root, { onClose: goHome, closeLabel: 'Zur Startseite' });
  return () => c.cleanup();
}
