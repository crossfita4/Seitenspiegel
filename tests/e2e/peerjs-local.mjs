// Zusatzpruefung: der PeerJS-Weg (wie im Betrieb), aber gegen einen lokalen
// Vermittlungsdienst, weil der oeffentliche Dienst von hier nicht erreichbar ist.
import { PeerServer } from 'peer';
import { setup, check, finish, sleep } from './helpers.mjs';
import { pairUp } from './live.mjs';

const PORT = 9100 + Math.floor(Math.random() * 500);
const broker = PeerServer({ port: PORT, host: '127.0.0.1', path: '/' });
await sleep(500);
const Q = `?cam=synthetic&peer=127.0.0.1:${PORT}`;
const t = await setup();
const { player, recorder, code } = await pairUp(t, Q);
await player.waitForFunction(() => window.__ssp.view === 'stage' && window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 25000 });
check('PeerJS: Kopplung und Bild funktionieren', true);
await player.bringToFront();
await recorder.evaluate(() => window.__ssp.control.dark());
await player.evaluate(() => window.__ssp.waitBright(false, 8000));
const wait = player.evaluate(() => window.__ssp.waitBright(true, 8000));
const sent = await recorder.evaluate(() => window.__ssp.control.flash());
const lat = (await wait) - sent;
check('PeerJS: Live-Verzug höchstens etwa eine halbe Sekunde', lat <= 500, `${lat} ms`);

const second = await t.open('/' + Q + '#/a/' + code, { width: 390, height: 844 });
await second.waitForSelector('[data-view="busy"]', { timeout: 20000 });
check('PeerJS: zweites Aufnahmegerät wird abgelehnt', true);
await second.close();

const wrong = await t.open('/' + Q + '#/a/' + (code === '0000' ? '0001' : '0000'), { width: 390, height: 844 });
await wrong.waitForSelector('[data-view="code"]', { timeout: 25000 });
check('PeerJS: falscher Code wird gemeldet', /nicht gültig oder abgelaufen/.test(await wrong.locator('.notice').textContent()));
await wrong.close();

await recorder.evaluate(() => window.__ssp.link.drop());
await player.waitForFunction(() => window.__ssp.state === 'verbunden', null, { timeout: 20000 });
await recorder.waitForFunction(() => window.__ssp.state === 'verbunden', null, { timeout: 20000 });
check('PeerJS: Wiederverbinden nach Abbruch der Bildverbindung', true);

await recorder.reload();
await recorder.waitForFunction(() => window.__ssp && window.__ssp.state === 'verbunden', null, { timeout: 25000 });
check('PeerJS: dasselbe Handy kommt nach Neuladen zurück', true);

await player.mouse.move(640, 400);
await player.locator('[data-act="end"]').click();
await recorder.waitForSelector('[data-view="ended"]', { timeout: 8000 });
check('PeerJS: Beenden erreicht das Handy', true);
await sleep(500);
const late = await t.open('/' + Q + '#/a/' + code, { width: 390, height: 844 });
await late.waitForSelector('[data-view="code"]', { timeout: 25000 });
check('PeerJS: Kurzcode ist nach dem Beenden ungültig', true);

const known = t.logs.filter((l) => !/peer-unavailable|Could not connect to peer/.test(l));
check('keine unerwarteten Fehler in der Konsole', known.length === 0, known.join(' | '));
await t.close();
finish();
