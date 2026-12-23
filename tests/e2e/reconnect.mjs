// Aufgabe 6: Wiederverbinden, Zustandsanzeige, Bildschirm bleibt an, Beenden, keine Verbindung.
import { setup, check, finish, sleep } from './helpers.mjs';
import { pairUp } from './live.mjs';
const Q = '?signal=local&cam=synthetic';
const t = await setup();
const { player, recorder, code } = await pairUp(t);
const connected = (p) => p.waitForFunction(() => window.__ssp.state === 'verbunden', null, { timeout: 20000 });
await connected(player); await connected(recorder);
await player.waitForFunction(() => window.__ssp.video.videoWidth > 0);
await player.bringToFront();

check('Bildschirmsperre wird auf beiden Geräten angefordert', ['aktiv', 'abgelehnt', 'nicht unterstützt'].includes(await player.evaluate(() => window.__ssp.wake.state)) && ['aktiv', 'abgelehnt', 'nicht unterstützt'].includes(await recorder.evaluate(() => window.__ssp.wake.state)), `${await player.evaluate(() => window.__ssp.wake.state)} / ${await recorder.evaluate(() => window.__ssp.wake.state)}`);

// Zustaende mitschreiben, dann die Bildverbindung hart kappen.
const watch = (p) => p.evaluate(() => { window.__seen = []; const pill = document.querySelector('.pill'); new MutationObserver(() => window.__seen.push(pill.textContent)).observe(pill, { childList: true, characterData: true, subtree: true }); });
await watch(player); await watch(recorder);
await recorder.evaluate(() => window.__ssp.link.drop());
await player.waitForFunction(() => window.__seen.includes('Verbinde neu …') && window.__ssp.state === 'verbunden', null, { timeout: 20000 });
await connected(recorder);
const seenP = await player.evaluate(() => window.__seen), seenR = await recorder.evaluate(() => window.__seen);
check('Wiedergabegerät zeigt «Verbinde neu …» und dann «Verbunden»', seenP.indexOf('Verbinde neu …') >= 0 && seenP.lastIndexOf('Verbunden') > seenP.indexOf('Verbinde neu …'), seenP.join(' → '));
check('Aufnahmegerät zeigt «Verbinde neu …» und dann «Verbunden»', seenR.indexOf('Verbinde neu …') >= 0 && seenR.lastIndexOf('Verbunden') > seenR.indexOf('Verbinde neu …'), seenR.join(' → '));
// Bild laeuft wieder: Blitz kommt an.
await recorder.evaluate(() => window.__ssp.control.dark());
await player.evaluate(() => window.__ssp.setDelay(0));
await player.evaluate(() => window.__ssp.waitBright(false, 8000));
const wait = player.evaluate(() => window.__ssp.waitBright(true, 8000));
await recorder.evaluate(() => window.__ssp.control.flash());
check('Bild kommt ohne Eingriff und ohne neues Scannen zurück', (await wait) > 0);
check('Kurzcode ist derselbe geblieben', (await player.evaluate(() => window.__ssp.session.code)) === code);

// Aufnahmegeraet wird neu geladen (z. B. Browser war im Hintergrund): gleiche Sitzung.
await recorder.reload();
await connected(recorder);
await player.waitForFunction(() => window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 20000 });
check('Dasselbe Handy kommt nach Neuladen in dieselbe Sitzung zurück', (await recorder.evaluate(() => window.__ssp.view)) === 'live');

// Beenden auf dem Wiedergabegeraet.
const track = await recorder.evaluateHandle(() => window.__ssp.stream().getVideoTracks()[0]);
await player.mouse.move(640, 400);
await player.locator('[data-act="end"]').click();
await recorder.waitForSelector('[data-view="ended"]', { timeout: 8000 });
check('«Beenden» auf dem Wiedergabegerät: Handy zeigt «Sitzung beendet»', /Sitzung beendet/.test(await recorder.locator('h2').textContent()));
check('Kamera des Handys ist aus', (await track.evaluate((tr) => tr.readyState)) === 'ended');
check('Wiedergabegerät zeigt Abschluss', (await player.evaluate(() => window.__ssp.view)) === 'ended');
await sleep(400);
const late = await t.open('/' + Q + '#/a/' + code, { width: 390, height: 844 });
await late.waitForSelector('[data-view="code"]', { timeout: 8000 });
check('Kurzcode ist nach dem Beenden ungültig', /nicht gültig oder abgelaufen/.test(await late.locator('.notice').textContent()));
await late.close();

// Beenden auf dem Aufnahmegeraet.
const b = await pairUp(t);
await connected(b.player);
await b.recorder.locator('[data-act="end"]').click();
await b.player.waitForSelector('[data-view="ended"]', { timeout: 8000 });
check('«Beenden» auf dem Handy beendet auch das Wiedergabegerät', /Aufnahmegerät hat die Sitzung beendet/.test(await b.player.locator('h2').textContent()));
await b.player.locator('button.primary').click();
await b.player.waitForSelector('[data-view="pair"]');
check('«Neue Sitzung» erzeugt einen neuen Kurzcode', (await b.player.locator('.code').getAttribute('data-code')) !== b.code);
await b.player.close(); await b.recorder.close();

// Wiedergabegeraet wird neu geladen: Sitzung beendet, neuer Code.
const c = await pairUp(t);
await connected(c.player);
await c.player.reload();
await c.player.waitForSelector('[data-view="pair"]');
check('Neu geladenes Wiedergabegerät hat einen neuen Kurzcode', (await c.player.locator('.code').getAttribute('data-code')) !== c.code);
await c.recorder.waitForSelector('[data-view="ended"]', { timeout: 8000 });
check('Handy erfährt, dass die Sitzung beendet ist', true);
await c.player.close(); await c.recorder.close();

// Keine Verbindung moeglich: Meldung nach spaetestens 20 Sekunden auf beiden Geraeten.
const d = await pairUp(t, Q + '&ice=block');
const t0 = Date.now();
await d.player.waitForFunction(() => /Keine Verbindung möglich/.test(window.__ssp.note || ''), null, { timeout: 26000 });
await d.recorder.waitForFunction(() => /Keine Verbindung möglich/.test(window.__ssp.message || ''), null, { timeout: 26000 });
const took = Date.now() - t0;
check('Ohne Verbindung erscheint die Hilfemeldung nach etwa 20 Sekunden', took >= 18000 && took <= 23500, `${took} ms`);
check('Meldung schlägt das gleiche WLAN vor', /gleiche WLAN/.test(await d.player.evaluate(() => window.__ssp.note)));

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
