// Aufgabe 2: Startseite, Rollenwahl, Direkteinstieg mit Code, Darstellung auf drei Geraetegroessen.
import { setup, check, finish } from './helpers.mjs';
const t = await setup();
const Q = '?signal=local&cam=synthetic';

const home = await t.open('/' + Q);
await home.waitForSelector('[data-view="home"]');
check('Startseite zeigt beide Schaltflächen', (await home.locator('[data-role]').count()) === 2);
check('Beschriftung Wiedergabegerät / Aufnahmegerät', (await home.locator('[data-role="player"] strong').textContent()) === 'Wiedergabegerät' && (await home.locator('[data-role="recorder"] strong').textContent()) === 'Aufnahmegerät');

for (const [name, vp] of [['Handy hoch', { width: 390, height: 844 }], ['iPad quer', { width: 1180, height: 820 }], ['Laptop', { width: 1366, height: 768 }]]) {
  await home.setViewportSize(vp);
  const r = await home.evaluate(() => {
    const boxes = [...document.querySelectorAll('[data-role]')].map((b) => b.getBoundingClientRect());
    return { overflowX: document.documentElement.scrollWidth > innerWidth + 1, inside: boxes.every((b) => b.left >= 0 && b.right <= innerWidth + 1 && b.height >= 100), bottom: Math.max(...boxes.map((b) => b.bottom)), h: innerHeight };
  });
  check(`${name}: Schaltflächen gross und ohne seitliches Scrollen`, r.inside && !r.overflowX, JSON.stringify(r));
  check(`${name}: beide Schaltflächen ohne Scrollen sichtbar`, r.bottom <= r.h, `${Math.round(r.bottom)} von ${r.h}`);
}

await home.locator('[data-role="player"]').click();
await home.waitForSelector('[data-view="pair"]');
check('«Wiedergabegerät» führt sofort zum Kopplungsbildschirm', new URL(home.url()).hash === '#/w');

const direct = await t.open('/' + Q + '#/a/4827');
await direct.waitForFunction(() => window.__ssp && window.__ssp.role === 'recorder');
check('Adresse mit Code öffnet direkt das Aufnahmegerät', true);
await direct.waitForSelector('[data-view="code"]');
check('Unbekannter Code 4827 wird gemeldet', /nicht gültig oder abgelaufen/.test(await direct.locator('.notice').textContent()));

const rec = await t.open('/' + Q);
await rec.locator('[data-role="recorder"]').click();
await rec.waitForSelector('[data-view="code"]');
check('«Aufnahmegerät» ohne Code zeigt die Code-Eingabe', (await rec.locator('.code-input').count()) === 1);

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
