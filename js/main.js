// Einstieg: Rollenwahl und Wechsel zwischen den Ansichten.
import { h, clear } from './dom.js';
import { parseRoute } from './router.js';
import { mountPlayer } from './views/player.js';
import { mountRecorder } from './views/recorder.js';
import { mountClips } from './views/clips.js';

const root = document.getElementById('app');

// Nur den Schalterzustand lesen; die Analyse selbst wird erst bei Bedarf geladen.
function wlEnabled() { try { return JSON.parse(localStorage.getItem('seitenspiegel.wl') || '{}').enabled === true; } catch (_) { return false; } }
let unmount = null;

function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
const goHome = () => go('#/');

function wlSwitch() {
  const box = h('input', { type: 'checkbox', 'data-act': 'wl-toggle' });
  box.checked = wlEnabled();
  box.addEventListener('change', async () => {
    const { setEnabled } = await import('./views/settings.js');
    setEnabled(root, box.checked);
  });
  return h('label', { class: 'switch' }, box, h('span', {}, 'Weightlifting-Analyse', h('small', {}, 'Hantelbahn und Messwerte im Rückblick des Wiedergabegeräts. Für andere Sportarten ausgeschaltet lassen.')));
}

function mountHome() {
  window.__ssp = { role: 'home', view: 'home' };
  clear(root);
  root.append(
    h('section', { class: 'page', 'data-view': 'home' },
      h('div', { class: 'brand' },
        h('h1', {}, 'Seitenspiegel'),
        h('p', { class: 'lead' }, 'Sieh dich von der Seite, während du nach vorne schaust. Ein Gerät filmt, das andere zeigt das Bild.'),
      ),
      h('div', { class: 'roles' },
        h('button', { class: 'role primary', 'data-role': 'player', onclick: () => go('#/w') },
          h('strong', {}, 'Wiedergabegerät'), h('span', {}, 'Steht vor dir und zeigt das Bild. Zum Beispiel iPad oder Laptop.')),
        h('button', { class: 'role', 'data-role': 'recorder', onclick: () => go('#/a') },
          h('strong', {}, 'Aufnahmegerät'), h('span', {}, 'Filmt dich von der Seite. Zum Beispiel dein Handy.')),
      ),
      h('p', { class: 'small' }, 'Starte zuerst das Wiedergabegerät. Es wird kein Ton übertragen. Gespeichert wird nur, wenn du eine Aufnahme auslöst, und nur auf dem Handy.'),
      wlSwitch(),
      h('button', { class: 'link left', 'data-link': 'clips', onclick: () => go('#/c') }, 'Aufnahmen auf diesem Gerät'),
    ),
  );
  return null;
}

function render() {
  if (unmount) { try { unmount(); } catch (_) {} unmount = null; }
  const route = parseRoute(location.hash, location.search);
  if (route.view === 'player') unmount = mountPlayer(root, route, { goHome, go });
  else if (route.view === 'recorder') unmount = mountRecorder(root, route, { goHome, go });
  else if (route.view === 'clips') unmount = mountClips(root, route, { goHome, go });
  else unmount = mountHome();
}

window.addEventListener('hashchange', render);
// Beim Schliessen oder Neuladen der Seite aufraeumen und die Kamera freigeben.
// Das Wiedergabegeraet beendet damit die Sitzung; das Aufnahmegeraet nicht.
window.addEventListener('pagehide', () => { if (unmount) { try { unmount({ silent: true }); } catch (_) {} unmount = null; } });
// Kommt die Seite aus dem Zwischenspeicher des Browsers zurueck, neu aufbauen.
window.addEventListener('pageshow', (e) => { if (e.persisted) render(); });
render();
