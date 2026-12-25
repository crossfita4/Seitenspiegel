// Einstellungen der Weightlifting-Analyse und Hinweise zur Aufnahme.
import { h } from '../dom.js';
import { loadSettings, saveSettings, PLATE_MIN, PLATE_MAX, BAR_MIN, BAR_MAX } from '../wl/settings.js';

function dialog(host, name, ...kids) {
  const box = h('div', { class: 'dialog-box', role: 'dialog', 'aria-modal': 'true', 'data-dialog': name }, ...kids);
  const el = h('div', { class: 'dialog' }, box);
  host.append(el);
  return el;
}

// Kurze Hinweise, wie gefilmt werden soll. Erscheinen einmal beim ersten Einschalten.
export function showHints(host, { onClose = () => {} } = {}) {
  const el = dialog(host, 'hints',
    h('h2', {}, 'So filmst du für die Hantelbahn'),
    h('ul', { class: 'hints' },
      h('li', {}, 'Kamera waagrecht halten, nicht nach oben oder unten kippen.'),
      h('li', {}, 'Genau von der Seite filmen, etwa auf halber Höhe der Bewegung.'),
      h('li', {}, 'Rund 2,5 bis 3,5 Meter Abstand, das Handy fest aufstellen.'),
      h('li', {}, 'Die Scheibe muss ganz sichtbar bleiben: nicht davor durchlaufen.'),
      h('li', {}, 'Gutes Licht und ein ruhiger Hintergrund helfen der Erkennung.'),
    ),
    h('p', { class: 'small' }, 'Die Werte sind Schätzungen aus dem Bild. Sie eignen sich zum Vergleich von Versuch zu Versuch am selben Aufbau.'),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', 'data-act': 'hints-ok', onclick: () => { el.remove(); saveSettings({ hintsSeen: true }); onClose(); } }, 'Verstanden')),
  );
  return el;
}

// Beim Einschalten: einmalig die Hinweise zeigen.
export function setEnabled(host, on, { onChange = () => {} } = {}) {
  const s = saveSettings({ enabled: on });
  onChange(s);
  if (on && !s.hintsSeen) showHints(host);
  return s;
}

export function openSettings(host, { onChange = () => {} } = {}) {
  let s = loadSettings();
  const sw = h('input', { type: 'checkbox', 'data-act': 'wl-toggle' });
  sw.checked = s.enabled;
  const plate = h('input', { type: 'text', inputmode: 'decimal', class: 'field', 'data-act': 'wl-plate', 'aria-label': 'Scheibendurchmesser in Zentimetern' });
  const bar = h('input', { type: 'text', inputmode: 'decimal', class: 'field', 'data-act': 'wl-bar', placeholder: '–', 'aria-label': 'Hantelgewicht in Kilogramm' });
  const paint = () => { plate.value = String(s.plateCm).replace('.', ','); bar.value = s.barKg == null ? '' : String(s.barKg).replace('.', ','); details.hidden = !s.enabled; };
  const details = h('div', { class: 'settings-rows' },
    h('label', { class: 'setting' }, h('span', {}, 'Scheibendurchmesser', h('small', {}, `Massstab für alle Längen, ${PLATE_MIN} bis ${PLATE_MAX} cm`)), h('span', { class: 'with-unit' }, plate, 'cm')),
    h('label', { class: 'setting' }, h('span', {}, 'Hantelgewicht', h('small', {}, `Für Kraft und Leistung, ${BAR_MIN} bis ${BAR_MAX} kg, leer lassen wenn unbekannt`)), h('span', { class: 'with-unit' }, bar, 'kg')),
    h('button', { class: 'btn', 'data-act': 'wl-hints', onclick: () => showHints(host) }, 'Hinweise zur Aufnahme'),
  );
  const commit = (patch) => { s = saveSettings(patch); paint(); onChange(s); };
  sw.addEventListener('change', () => { s = setEnabled(host, sw.checked, { onChange }); paint(); });
  plate.addEventListener('change', () => commit({ plateCm: plate.value }));
  bar.addEventListener('change', () => commit({ barKg: bar.value }));
  const el = dialog(host, 'settings',
    h('h2', {}, 'Einstellungen'),
    h('label', { class: 'switch' }, sw, h('span', {}, 'Weightlifting-Analyse', h('small', {}, 'Hantelbahn, Höhe, Geschwindigkeit, Kraft und Leistung im Rückblick'))),
    details,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', 'data-act': 'settings-close', onclick: () => el.remove() }, 'Schliessen')),
  );
  paint();
  return el;
}
