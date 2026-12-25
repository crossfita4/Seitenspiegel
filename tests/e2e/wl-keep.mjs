// Aufgabe 9: «Bild speichern» und Liste der letzten Lifts.
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { setup, check, finish, sleep } from './helpers.mjs';
import { wlSession, lift, analyzeByTap, result, exitReview, openReview, waitPhase, tapAndUse, until } from './wl-helpers.mjs';
const t = await setup();
const { player, recorder } = await wlSession(t, { barKg: 60 });
const rest = await recorder.evaluate(() => window.__ssp.control.rest);
const rows = () => player.evaluate(() => [...document.querySelectorAll('.wl-list tr[data-lift]')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent)));
const num = (s) => parseFloat(s.replace('\u2212', '-').replace(',', '.'));
// Bildpunkte in der Farbe der Bahn (#6aabf1) zaehlen
const pathPixels = (png) => { let n = 0; for (let i = 0; i < png.data.length; i += 4) if (Math.abs(png.data[i] - 0x6a) < 14 && Math.abs(png.data[i + 1] - 0xab) < 14 && Math.abs(png.data[i + 2] - 0xf1) < 14) n++; return n; };
async function save() {
  const dl = player.waitForEvent('download', { timeout: 10000 });
  await player.locator('[data-act="wl-save"]').click();
  const d = await dl, file = await d.path();
  return { name: d.suggestedFilename(), png: PNG.sync.read(fs.readFileSync(file)), bytes: fs.statSync(file).size };
}

check('Vor der ersten Auswertung ist die Liste leer', (await rows()).length === 0);
await sleep(3000);
const truth = await lift(recorder, { hold: 8 });
await analyzeByTap(player, recorder);
let r = await result(player);

// --- Liste der letzten Lifts ---
let list = await rows();
check('Auswertung steht mit Uhrzeit, Gewicht und Werten in der Liste', list.length === 1 && /^\d\d:\d\d:\d\d$/.test(list[0][0]) && list[0][1] === '60' && Math.abs(num(list[0][2]) - r.metrics.maxHeightCm) <= 0.5 && Math.abs(num(list[0][4]) - r.metrics.vMax) <= 0.01 && Math.abs(num(list[0][5]) - r.metrics.pMax) <= 1 && /\d,\d \/ \d,\d/.test(list[0][3]), list[0].join(' | '));

// --- Bild speichern ---
const frame = await player.evaluate(() => ({ w: window.__ssp.canvas.width, h: window.__ssp.canvas.height }));
let img = await save();
check('Dateiname «Seitenspiegel Hantelbahn JJJJ-MM-TT HH.MM.SS.png»', /^Seitenspiegel Hantelbahn \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.png$/.test(img.name), img.name);
check('Bild ist ein PNG in der Grösse des Standbilds', img.png.width === frame.w && img.png.height === frame.h && img.png.width < img.png.height, `${img.png.width} × ${img.png.height}`);
const withPath = pathPixels(img.png);
check('Bild enthält die Hantelbahn', withPath > 150, `${withPath} Bildpunkte in der Farbe der Bahn`);
// Lotlinie: weisse Punkte in der Spalte der Startposition, oberhalb der Bahn
const colX = Math.round(rest.x * img.png.width);
let white = 0;
for (let y = 0; y < img.png.height * 0.4; y++) for (let x = colX - 2; x <= colX + 2; x++) { const i = (y * img.png.width + x) * 4; if (img.png.data[i] > 235 && img.png.data[i + 1] > 235 && img.png.data[i + 2] > 235) { white++; break; } }
check('Bild enthält die Lotlinie durch die Startposition', white > img.png.height * 0.1, `${white} Zeilen`);
// Wertefeld: oben, auf der Seite ohne Bahn; dunkles Feld mit heller Schrift
const box = await player.evaluate(() => window.__ssp.wl.snapshotBox);
let dark = 0, bright = 0;
for (let y = Math.round(box.y * img.png.height) + 2; y < (box.y + box.h) * img.png.height - 2; y++) for (let x = Math.round(box.x * img.png.width) + 2; x < (box.x + box.w) * img.png.width - 2; x++) { const i = (y * img.png.width + x) * 4, l = img.png.data[i] + img.png.data[i + 1] + img.png.data[i + 2]; if (l < 250) dark++; else if (l > 690) bright++; }
check('Bild enthält das Wertefeld mit Messwerten', dark > 2000 && bright > 150, `${dark} dunkle, ${bright} helle Bildpunkte`);
check('Wertefeld steht oben neben der Bahn und verdeckt sie nicht', box.y < 0.05 && box.h < 0.4 && box.w <= 0.48 && (box.x > rest.x + rest.r * img.png.height / img.png.width || box.x + box.w < rest.x - rest.r * img.png.height / img.png.width), JSON.stringify(Object.fromEntries(Object.entries(box).map(([k, v]) => [k, +v.toFixed(2)]))));
check('Speichern lädt die Datei herunter, ohne etwas hochzuladen', (await player.evaluate(() => window.__ssp.wl.saved)) === 'downloaded' && img.bytes > 20000);
await player.locator('[data-act="wl-path"]').click();
const plain = await save();
check('Bei ausgeblendeter Bahn enthält das Bild keine Bahn', pathPixels(plain.png) < 20, `${pathPixels(plain.png)} Bildpunkte`);
await player.locator('[data-act="wl-path"]').click();

// --- Gleicher Rückblick ersetzt den Eintrag ---
await player.evaluate(() => { const v = window.__ssp.review; v.seekTo(v.reviewState().start + 800); });
await player.locator('[data-box="result"] [data-act="wl-remark"]').click();
await tapAndUse(player, rest);
list = await rows();
check('Neue Auswertung desselben Rückblicks ersetzt den Eintrag', list.length === 1);
await player.locator('[data-act="wl-weight"]').fill('80');
await player.locator('[data-act="wl-weight"]').blur();
await sleep(200);
list = await rows();
check('Geändertes Gewicht rechnet den Eintrag neu', list.length === 1 && list[0][1] === '80' && Math.abs(num(list[0][5]) / (r.metrics.pMax * 80 / 60) - 1) < 0.05, list[0].join(' | '));

// --- Zweiter Lift: neuster zuoberst; Löschen ---
await exitReview(player);
await until(truth.doneAt + 600);
await lift(recorder, { hub: 0.9, hold: 8 });
await openReview(player);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'result');
list = await rows();
check('Zweiter Lift: zwei Einträge, der neuste zuoberst', list.length === 2 && Math.abs(num(list[0][2]) - 90) <= 3 && Math.abs(num(list[1][2]) - 120) <= 3, list.map((l) => l[2]).join(' cm, ') + ' cm');
await player.locator('.wl-list tr[data-lift] [data-act="wl-del"]').first().click();
list = await rows();
check('Eintrag löschen entfernt genau diesen', list.length === 1 && Math.abs(num(list[0][2]) - 120) <= 3);
check('Die Auswertung selbst bleibt stehen', await player.locator('[data-tile="height"]').isVisible());

// --- Nichts wird dauerhaft gespeichert ---
const stored = await player.evaluate(async () => ({ keys: Object.keys(localStorage), wl: localStorage.getItem('seitenspiegel.wl'), session: Object.keys(sessionStorage), dbs: indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [] }));
check('Lifts liegen nur im Arbeitsspeicher (kein Eintrag im Gerätespeicher)', !/lift|maxHeight|vMax/i.test(JSON.stringify(stored)), JSON.stringify(stored.keys));
await player.reload();
await player.waitForSelector('[data-view="pair"]');
check('Nach dem Neuladen gibt es keine Liste mehr', (await player.evaluate(() => document.querySelectorAll('.wl-list tr').length)) === 0 && (await player.evaluate(() => JSON.parse(localStorage.getItem('seitenspiegel.wl')).barKg)) === 80);

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
