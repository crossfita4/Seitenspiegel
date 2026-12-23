// Aufgabe 1: Traegt die Verzoegerung? Misst Abweichung und Speicher.
//   node tests/e2e/spike-delay.mjs          kurzer Lauf
//   node tests/e2e/spike-delay.mjs --long   2 Minuten bei 10 s
import { setup, check, finish, sleep } from './helpers.mjs';
const long = process.argv.includes('--long');
const t = await setup();
const result = {};
for (const kind of ['webcodecs', 'frames']) {
  const page = await t.open(`/spike/delay.html?cam=synthetic&auto=1&kind=${kind}`);
  await page.waitForFunction(() => window.__spike && document.getElementById('v').videoWidth > 0);
  await sleep(500);
  const live = await page.evaluate(() => window.__spike.measure());
  check(`${kind}: Live ohne Verzögerung`, live < 300, `${live} ms`);
  const r = { live };
  for (const sec of [2, 5, 10]) {
    await page.evaluate((s) => window.__spike.setDelay(s), sec);
    await sleep(sec * 1000 + 800);
    const ms = await page.evaluate(() => window.__spike.measure());
    r[sec] = ms;
    check(`${kind}: ${sec} s Verzögerung`, Math.abs(ms - sec * 1000) <= 300, `gemessen ${ms} ms`);
  }
  const st = await page.evaluate(() => window.__spike.stats());
  check(`${kind}: Verfahren aktiv`, st.kind === kind, JSON.stringify(st));
  if (long) {
    await sleep(15000);
    const a = await page.evaluate(() => ({ ...window.__spike.stats(), heap: window.__spike.heap() }));
    await sleep(120000);
    const b = await page.evaluate(() => ({ ...window.__spike.stats(), heap: window.__spike.heap() }));
    r.long = { start: a, end: b };
    const growMB = (b.heap - a.heap) / 1048576;
    check(`${kind}: Warteschlange stabil über 2 Minuten`, Math.abs(b.queued - a.queued) <= Math.max(15, a.queued * 0.1), `${a.queued} → ${b.queued} Einträge`);
    check(`${kind}: Speicher wächst nicht`, growMB < 20, `${growMB.toFixed(1)} MB Zuwachs, Heap ${Math.round(b.heap / 1048576)} MB`);
  }
  result[kind] = r;
  await page.close();
}
console.log(JSON.stringify(result));
check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
