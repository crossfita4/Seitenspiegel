// Rueckblick auf dem Wiedergabegeraet: Standbild, Zeitlupe, Einzelbilder, Zeitleiste.
import { setup, check, finish, sleep } from './helpers.mjs';
import { pairUp } from './live.mjs';
const t = await setup();
const { player, recorder } = await pairUp(t);
await player.waitForFunction(() => window.__ssp.view === 'stage' && window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 15000 });
await player.bringToFront();
await player.evaluate(() => window.__ssp.setDelay(0));
const bright = () => player.evaluate(async () => { const { centerBrightness } = await import('./js/probe.js'); return centerBrightness(window.__ssp.visible()); });
const rs = () => player.evaluate(() => window.__ssp.review.reviewState());
const settle = () => sleep(350);

// Bekannter Ablauf: dunkel, 1,5 s hell, wieder dunkel.
await recorder.evaluate(() => window.__ssp.control.dark());
await sleep(3500);
const T1 = await recorder.evaluate(() => window.__ssp.control.flash());
await sleep(1500);
const T2 = await recorder.evaluate(() => window.__ssp.control.dark());
await sleep(1500);
const offset = await player.evaluate(() => Date.now() - performance.now()); // Uhr der Seite gegen Wanduhr
const p1 = T1 - offset, p2 = T2 - offset;

await player.mouse.move(600, 300);
await player.locator('[data-act="review"]').click();
await settle();
let r = await rs();
check('«Rückblick» hält das Bild an: Anzeige «STANDBILD»', (await player.locator('.badge').textContent()) === 'STANDBILD' && r.paused);
check('Rückblick-Leiste ersetzt die Hauptleiste', await player.evaluate(() => document.querySelector('[data-bar="main"]').hidden && !document.querySelector('[data-bar="review"]').hidden));
const span = r.end - r.start;
check('Rückblick reicht mehrere Sekunden zurück (höchstens rund 20 s)', span > 5500 && span < 22500, `${Math.round(span)} ms`);
check('Standbild zeigt den letzten Moment (dunkel)', (await bright()) < 80, `Helligkeit ${Math.round(await bright())}`);

// Beliebige Stelle anspringen.
await player.evaluate((p) => window.__ssp.review.seekTo(p), (p1 + p2) / 2);
await settle();
check('Sprung in die helle Phase zeigt ein helles Bild', (await bright()) > 180, `Helligkeit ${Math.round(await bright())}`);
await player.evaluate((p) => window.__ssp.review.seekTo(p), p1 - 700);
await settle();
check('Sprung vor den Blitz zeigt ein dunkles Bild', (await bright()) < 80, `Helligkeit ${Math.round(await bright())}`);

// Zeitlupe: 500 ms Bild brauchen bei ¼ Tempo rund 2 Sekunden.
await player.evaluate((p) => window.__ssp.review.seekTo(p), p1 - 500);
await settle();
await player.locator('[data-act="speed-0.25"]').click();
const waitB = player.evaluate(() => window.__ssp.waitBright(true, 8000));
const tPlay = Date.now();
await player.locator('[data-act="play"]').click();
const took = (await waitB) - tPlay;
check('Zeitlupe ¼×: 0,5 s Bild dauern rund 2 s', took > 1500 && took < 2700, `${took} ms`);
check('Anzeige «ZEITLUPE ¼×»', (await player.locator('.badge').textContent()) === 'ZEITLUPE ¼×');
await player.locator('[data-act="play"]').click();
check('Pause hält an: Anzeige «STANDBILD»', (await rs()).paused && (await player.locator('.badge').textContent()) === 'STANDBILD');

// Halbes und volles Tempo.
await player.evaluate((p) => window.__ssp.review.seekTo(p), p1 - 500);
await settle();
await player.locator('[data-act="speed-0.5"]').click();
const waitH = player.evaluate(() => window.__ssp.waitBright(true, 8000));
const tH = Date.now();
await player.locator('[data-act="play"]').click();
const tookH = (await waitH) - tH;
check('Zeitlupe ½×: 0,5 s Bild dauern rund 1 s', tookH > 700 && tookH < 1500, `${tookH} ms`);
check('Gewähltes Tempo ist markiert', await player.evaluate(() => document.querySelector('[data-act="speed-0.5"]').classList.contains('on') && !document.querySelector('[data-act="speed-0.25"]').classList.contains('on')));
await player.locator('[data-act="speed-1"]').click();
check('Volles Tempo: Anzeige «RÜCKBLICK»', (await player.locator('.badge').textContent()) === 'RÜCKBLICK');
await player.evaluate(() => window.__ssp.review.pause());

// Einzelbilder.
await player.evaluate((p) => window.__ssp.review.seekTo(p), p1 - 300);
await settle();
await player.locator('[data-act="next"]').click(); // erst auf ein Bild einrasten
const a = (await rs()).pos;
await player.locator('[data-act="next"]').click();
const b = (await rs()).pos;
await player.locator('[data-act="next"]').click();
const c = (await rs()).pos;
check('«Bild ▶» geht ein Bild vor', b - a > 5 && b - a < 120 && c - b > 5 && c - b < 120, `${(b - a).toFixed(0)} ms, ${(c - b).toFixed(0)} ms`);
await player.locator('[data-act="prev"]').click();
check('«◀ Bild» geht genau ein Bild zurück', Math.abs((await rs()).pos - b) < 1);
// Bildgenau bis zum Blitz: das erste helle Bild liegt beim Blitzzeitpunkt.
await player.evaluate((p) => window.__ssp.review.seekTo(p), p1 - 250);
await settle();
let steps = 0;
while ((await bright()) < 180 && steps < 40) { await player.locator('[data-act="next"]').click(); await sleep(120); steps++; }
const hit = (await rs()).pos - p1;
check('Einzelbilder finden den Blitz bildgenau', steps > 1 && steps < 40 && hit > -40 && hit < 200, `${steps} Schritte, ${hit.toFixed(0)} ms nach dem Blitz`);
await player.keyboard.press('ArrowLeft');
await sleep(250);
check('Pfeiltaste geht ein Bild zurück (dunkel)', (await bright()) < 80);
await player.keyboard.press('Space');
check('Leertaste startet die Wiedergabe', !(await rs()).paused);
await player.keyboard.press('Space');

// Zeitleiste.
await player.locator('[data-act="scrub"]').evaluate((el) => { el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
await settle();
r = await rs();
check('Zeitleiste ganz links springt an den Anfang', Math.abs(r.pos - r.start) < 50, `${(r.pos - r.start).toFixed(0)} ms`);
const label = await player.locator('[data-time]').textContent();
check('Zeitangabe zeigt den Abstand zum Ende', /^\u2212\d+,\d s$/.test(label) && Math.abs(parseFloat(label.slice(1).replace(',', '.')) - span / 1000) < 0.3, label);
await player.evaluate(() => { const s = window.__ssp.review.reviewState(); window.__ssp.review.seekTo(s.end); });
await player.locator('[data-act="play"]').click();
await sleep(300);
r = await rs();
check('Abspielen am Ende beginnt wieder von vorn', r.pos - r.start < 1500 && !r.paused, `${(r.pos - r.start).toFixed(0)} ms nach Anfang`);
await player.evaluate(() => window.__ssp.review.pause());
await sleep(4500);
check('Bedienelemente bleiben im Rückblick sichtbar', !(await player.evaluate(() => document.querySelector('.controls').classList.contains('idle'))));
const st = await player.evaluate(() => window.__ssp.stats());
check('Bildspeicher bleibt im Rückblick eingefroren', Math.abs(st.spanMs - span) < 5, `${st.spanMs} ms`);

// Zurueck zu Live, danach laufen Live und Verzoegerung wie zuvor.
await player.locator('[data-act="review-exit"]').click();
check('«Zurück zu Live»: Anzeige «LIVE», Hauptleiste zurück', (await player.locator('.badge').textContent()) === 'LIVE' && (await player.evaluate(() => window.__ssp.canvas.hidden && !document.querySelector('[data-bar="main"]').hidden)));
async function measure() {
  await recorder.evaluate(() => window.__ssp.control.dark());
  await player.evaluate(() => window.__ssp.waitBright(false, 15000));
  await sleep(300);
  const w = player.evaluate(() => window.__ssp.waitBright(true, 15000));
  const sent = await recorder.evaluate(() => window.__ssp.control.flash());
  return (await w) - sent;
}
const live = await measure();
check('Live läuft nach dem Rückblick weiter', live <= 500, `${live} ms`);
await player.evaluate(() => window.__ssp.setDelay(2));
await sleep(3000);
const d2 = await measure();
check('Verzögerung funktioniert nach dem Rückblick', Math.abs(d2 - 2000) <= 300, `${d2} ms`);
await player.mouse.move(610, 310);
await player.locator('[data-act="review"]').click();
await settle();
await player.locator('[data-act="review-exit"]').click();
check('Nach dem Rückblick gilt wieder die gewählte Verzögerung', (await player.locator('.badge').textContent()) === '\u22122 s');

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
