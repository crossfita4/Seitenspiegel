// Aufgabe 5: Verzoegerung auf dem Wiedergabegeraet ueber die echte Bildverbindung.
//   node tests/e2e/delay.mjs          Stufen und Umschalten
//   node tests/e2e/delay.mjs --long   zusaetzlich 2 Minuten bei 10 s
import { setup, check, finish, sleep } from './helpers.mjs';
import { pairUp } from './live.mjs';
const long = process.argv.includes('--long');
const t = await setup();
const { player, recorder } = await pairUp(t);
await player.waitForFunction(() => window.__ssp.view === 'stage' && window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 15000 });
// Das Wiedergabegeraet steht im Betrieb im Vordergrund; ein Fenster im Hintergrund bremst der Browser.
await player.bringToFront();

async function measure() {
  await recorder.evaluate(() => window.__ssp.control.dark());
  await player.evaluate(() => window.__ssp.waitBright(false, 15000));
  await sleep(300);
  const wait = player.evaluate(() => window.__ssp.waitBright(true, 15000));
  const sent = await recorder.evaluate(() => window.__ssp.control.flash());
  return (await wait) - sent;
}
const badge = () => player.locator('.badge').textContent();

check('Start im Live-Modus, Anzeige «LIVE»', (await badge()) === 'LIVE');
await player.mouse.move(600, 400);
await player.locator('[data-act="plus"]').click();
check('«+» stellt 1 s ein, Anzeige «−1 s»', (await badge()) === '\u22121 s' && (await player.evaluate(() => window.__ssp.delay)) === 1);
check('Verzögertes Bild liegt über dem Live-Bild', await player.evaluate(() => !window.__ssp.canvas.hidden));
// Der Bildspeicher laeuft staendig mit: Reicht er schon, steht das verzoegerte Bild sofort bereit.
await player.evaluate(() => window.__ssp.setDelay(0));
await sleep(2500);
await player.evaluate(() => window.__ssp.setDelay(1));
await sleep(300);
check('Verzögertes Bild steht sofort bereit, wenn genug gespeichert ist', (await player.evaluate(() => window.__ssp.note)) === '');
await player.evaluate(() => window.__ssp.setDelay(10));
await sleep(300);
check('Hinweis, solange noch nicht genug gespeichert ist', /Verzögertes Bild in/.test(await player.evaluate(() => window.__ssp.note)));

for (const sec of [5, 10, 2]) {
  await player.evaluate((s) => window.__ssp.setDelay(s), sec);
  await sleep(sec * 1000 + 800);
  const ms = await measure();
  check(`${sec} s: Markierung erscheint nach ${sec} s ± 0,3 s`, Math.abs(ms - sec * 1000) <= 300, `gemessen ${ms} ms`);
  check(`${sec} s: Anzeige «−${sec} s»`, (await badge()) === `\u2212${sec} s`);
}
const st = await player.evaluate(() => window.__ssp.stats());
check('Verfahren WebCodecs aktiv', st.kind === 'webcodecs', JSON.stringify(st));

await player.mouse.move(610, 410);
await player.locator('[data-act="live"]').click();
await sleep(400);
const live = await measure();
check('Zurück auf Live ohne Neuladen', live <= 500 && (await badge()) === 'LIVE' && (await player.evaluate(() => window.__ssp.canvas.hidden)), `${live} ms`);
check('«−» ist bei Live gesperrt, «+» bei 10 s', await player.evaluate(() => { const m = document.querySelector('[data-act="minus"]').disabled; window.__ssp.setDelay(10); const p = document.querySelector('[data-act="plus"]').disabled; window.__ssp.setDelay(0); return m && p; }));

// Lesbarkeit aus Distanz und Ausblenden der Bedienelemente.
const sizes = await player.evaluate(() => ({ badge: parseFloat(getComputedStyle(document.querySelector('.badge')).fontSize), pill: parseFloat(getComputedStyle(document.querySelector('.pill')).fontSize), btn: document.querySelector('[data-act="plus"]').getBoundingClientRect().height }));
check('Anzeige und Schaltflächen sind gross', sizes.badge >= 60 && sizes.pill >= 20 && sizes.btn >= 64, JSON.stringify(sizes));
await player.mouse.move(620, 420);
check('Bedienelemente sichtbar nach Berührung', !(await player.evaluate(() => document.querySelector('.controls').classList.contains('idle'))));
await sleep(4500);
check('Bedienelemente blenden sich nach einigen Sekunden aus', await player.evaluate(() => document.querySelector('.controls').classList.contains('idle')));
check('Anzeige des Modus bleibt sichtbar', await player.locator('.badge').isVisible());

// Gewaehlte Verzoegerung bleibt fuer die naechste Sitzung gemerkt.
await player.evaluate(() => window.__ssp.setDelay(3));
check('Verzögerung wird auf dem Gerät gemerkt', (await player.evaluate(() => localStorage.getItem('seitenspiegel.delay'))) === '3');

if (long) {
  await player.evaluate(() => window.__ssp.setDelay(10));
  await sleep(15000);
  const a = await player.evaluate(() => ({ ...window.__ssp.stats(), heap: performance.memory.usedJSHeapSize }));
  await sleep(120000);
  const b = await player.evaluate(() => ({ ...window.__ssp.stats(), heap: performance.memory.usedJSHeapSize }));
  const grow = (b.heap - a.heap) / 1048576;
  check('10 s über 2 Minuten: Warteschlange stabil', Math.abs(b.queued - a.queued) <= 30, `${a.queued} → ${b.queued}`);
  check('10 s über 2 Minuten: Speicher wächst nicht', grow < 20, `${grow.toFixed(1)} MB Zuwachs, Heap ${Math.round(b.heap / 1048576)} MB`);
  const ms = await measure();
  check('10 s nach 2 Minuten weiterhin genau', Math.abs(ms - 10000) <= 300, `gemessen ${ms} ms`);
}

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
