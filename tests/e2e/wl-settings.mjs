// Aufgabe 2: Schalter «Weightlifting-Analyse», Einstellungen, Hinweise.
import { setup, check, finish, sleep } from './helpers.mjs';
import { pairUp } from './live.mjs';
const Q = '?signal=local&cam=synthetic';
const t = await setup();
const wlLoaded = (p) => p.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/js\/wl\//.test(r.name) || /wl-panel|views\/settings/.test(r.name)));

// Startseite: Schalter aus, nichts von der Analyse geladen.
const home = await t.open('/' + Q);
await home.waitForSelector('[data-view="home"]');
check('Startseite hat den Schalter, standardmässig aus', (await home.locator('[data-act="wl-toggle"]').count()) === 1 && !(await home.locator('[data-act="wl-toggle"]').isChecked()));
check('Ausgeschaltet wird nichts von der Analyse geladen', !(await wlLoaded(home)));
await home.locator('.switch').click();
await home.waitForSelector('[data-dialog="hints"]');
check('Beim ersten Einschalten erscheinen die Hinweise zur Aufnahme', /waagrecht/.test(await home.locator('[data-dialog="hints"]').textContent()) && /2,5 bis 3,5 Meter/.test(await home.locator('[data-dialog="hints"]').textContent()));
await home.locator('[data-act="hints-ok"]').click();
check('Zustand ist auf dem Gerät gemerkt', (await home.evaluate(() => JSON.parse(localStorage.getItem('seitenspiegel.wl')))).enabled === true);
await home.reload();
await home.waitForSelector('[data-view="home"]');
check('Schalter übersteht das Neuladen', await home.locator('[data-act="wl-toggle"]').isChecked());
await home.locator('.switch').click();
await sleep(200);
check('Ausschalten zeigt keine Hinweise', (await home.locator('[data-dialog]').count()) === 0 && (await home.evaluate(() => JSON.parse(localStorage.getItem('seitenspiegel.wl')))).enabled === false);
await home.locator('.switch').click();
await sleep(300);
check('Hinweise erscheinen nur einmal', (await home.locator('[data-dialog="hints"]').count()) === 0);
await home.locator('.switch').click(); // wieder aus
await sleep(200);
await home.close();

// Sitzung mit ausgeschalteter Analyse.
const { player } = await pairUp(t);
await player.waitForFunction(() => window.__ssp.view === 'stage' && window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 15000 });
await player.bringToFront();
await sleep(1500);
check('Sitzung bei «aus»: nichts von der Analyse geladen', !(await wlLoaded(player)));
await player.mouse.move(600, 300);
await player.locator('[data-act="review"]').click();
check('Bei «aus» gibt es im Rückblick keine Schaltfläche «Hantelbahn»', !(await player.locator('[data-act="wl"]').isVisible()));
await player.locator('[data-act="review-exit"]').click();

// Einstellungen in der Sitzung.
await player.locator('[data-act="settings"]').click();
await player.waitForSelector('[data-dialog="settings"]');
check('Zahnrad öffnet die Einstellungen; Details sind bei «aus» verborgen', !(await player.locator('[data-act="wl-plate"]').isVisible()));
await player.locator('[data-dialog="settings"] .switch').click();
await sleep(200);
check('Einschalten in der Sitzung (Hinweise schon gesehen)', (await player.locator('[data-dialog="hints"]').count()) === 0 && (await player.locator('[data-act="wl-plate"]').isVisible()));
check('Standard: 45 cm, Gewicht leer', (await player.locator('[data-act="wl-plate"]').inputValue()) === '45' && (await player.locator('[data-act="wl-bar"]').inputValue()) === '');
const setField = async (act, v) => { await player.locator(`[data-act="${act}"]`).fill(v); await player.locator(`[data-act="${act}"]`).blur(); await sleep(60); return player.locator(`[data-act="${act}"]`).inputValue(); };
check('Durchmesser wird auf 15 bis 60 cm begrenzt', (await setField('wl-plate', '99')) === '60' && (await setField('wl-plate', '3')) === '15' && (await setField('wl-plate', '35,5')) === '35,5');
check('Gewicht wird auf 1 bis 400 kg begrenzt, leer bleibt leer', (await setField('wl-bar', '500')) === '400' && (await setField('wl-bar', '')) === '' && (await setField('wl-bar', '62,5')) === '62,5');
await player.locator('[data-act="wl-hints"]').click();
check('Hinweise lassen sich wieder aufrufen', (await player.locator('[data-dialog="hints"]').count()) === 1);
await player.locator('[data-act="hints-ok"]').click();
await setField('wl-plate', '45');
await player.locator('[data-act="settings-close"]').click();
await player.waitForFunction(() => window.__ssp.wl, null, { timeout: 8000 });
await player.mouse.move(610, 310);
await player.locator('[data-act="review"]').click();
check('Bei «ein» erscheint «Hantelbahn» im Rückblick', await player.locator('[data-act="wl"]').isVisible());
await player.locator('[data-act="review-exit"]').click();

// Neuladen: Einstellung bleibt.
await player.reload();
await player.waitForSelector('[data-view="pair"]');
check('Einstellungen überstehen das Neuladen', await player.evaluate(() => { const s = JSON.parse(localStorage.getItem('seitenspiegel.wl')); return s.enabled === true && s.barKg === 62.5 && s.plateCm === 45; }));

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
