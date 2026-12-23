// Kopplungsbildschirm des Wiedergabegeraets: QR-Code und Kurzcode.
import { h, clear } from '../dom.js';
import { qrSvg } from '../qr.js';

export function renderPair(root, { code, url, onBack }) {
  clear(root);
  root.append(
    h('section', { class: 'page center', 'data-view': 'pair' },
      h('div', { class: 'pair' },
        h('div', { class: 'qr', 'data-qr': url }, qrSvg(url)),
        h('div', { class: 'steps' },
          h('h2', {}, 'Handy verbinden'),
          h('p', { class: 'lead' }, 'Scanne den QR-Code mit der Kamera deines Handys. Oder öffne dort Seitenspiegel, wähle «Aufnahmegerät» und tippe diesen Code ein:'),
          h('div', { class: 'code', 'data-code': code, 'aria-label': 'Kurzcode ' + code.split('').join(' ') }, code),
          h('p', { class: 'url' }, url),
        ),
      ),
      h('button', { class: 'link', onclick: onBack }, 'Zurück'),
    ),
  );
}

export function renderPairBusy(root, text) {
  clear(root);
  root.append(h('section', { class: 'page center', 'data-view': 'pair-wait' }, h('p', { class: 'lead' }, text)));
}

export function renderPairError(root, { text, onRetry, onBack }) {
  clear(root);
  root.append(
    h('section', { class: 'page center', 'data-view': 'pair-error' },
      h('div', { class: 'notice bad', role: 'alert' }, text),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: onRetry }, 'Erneut versuchen'),
        h('button', { class: 'btn', onclick: onBack }, 'Zurück'),
      ),
    ),
  );
}
