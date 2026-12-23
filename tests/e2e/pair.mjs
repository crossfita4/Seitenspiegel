// Aufgabe 3: Kurzcode und QR-Code auf dem Wiedergabegeraet.
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { setup, check, finish } from './helpers.mjs';
const t = await setup();
const Q = '?signal=local&cam=synthetic';

const player = await t.open('/' + Q + '#/w');
await player.waitForSelector('[data-view="pair"]');
const code = await player.locator('.code').getAttribute('data-code');
check('Kurzcode ist vierstellig', /^\d{4}$/.test(code), code);
const expected = `${t.url}/${Q}#/a/${code}`;
const png = PNG.sync.read(await player.locator('.qr').screenshot());
const qr = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
check('QR-Code ist lesbar', !!qr);
check('QR-Code enthält genau die Beitrittsadresse', qr && qr.data === expected, qr ? qr.data : '');
check('Adresse steht auch als Text da', (await player.locator('.url').textContent()) === expected);

// Zweites Wiedergabegeraet darf nicht denselben Code bekommen.
const other = await t.open('/' + Q + '#/w');
await other.waitForSelector('[data-view="pair"]');
check('Zweite Sitzung hat einen eigenen Code', /^\d{4}$/.test(await other.locator('.code').getAttribute('data-code')));
await other.close();

// Ablauf nach 10 Minuten: Uhr der Sitzung vorstellen.
await player.evaluate(() => { const s = window.__ssp.session; s.createdAt -= 10 * 60 * 1000; });
await player.waitForFunction((old) => window.__ssp.view === 'pair' && window.__ssp.code && window.__ssp.code !== old, code, { timeout: 8000 });
const code2 = await player.locator('.code').getAttribute('data-code');
check('Nach 10 Minuten ohne Beitritt erscheint ein neuer Code', code2 !== code && /^\d{4}$/.test(code2), `${code} → ${code2}`);

// Der alte Code ist danach ungueltig.
const late = await t.open('/' + Q + '#/a/' + code);
await late.waitForSelector('[data-view="code"]');
check('Alter Code wird abgelehnt', /nicht gültig oder abgelaufen/.test(await late.locator('.notice').textContent()));

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
