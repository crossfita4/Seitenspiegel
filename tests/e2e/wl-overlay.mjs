// Aufgabe 7: Hantelbahn über dem Bild, Lotlinie, Punkt an der aktuellen Stelle,
// Einfärben nach Tempo, Ausblenden, Verhalten bei anderer Fenstergrösse.
import { setup, check, finish, sleep } from './helpers.mjs';
import { wlSession, lift, analyzeByTap, pathError, result, exitReview, toScreen, waitPhase, SCENE } from './wl-helpers.mjs';
const t = await setup();
const { player, recorder } = await wlSession(t);
const rest = await recorder.evaluate(() => window.__ssp.control.rest);
const dom = () => player.evaluate(() => ({ plumb: document.querySelectorAll('.wl-path .plumb').length, segs: document.querySelectorAll('.wl-path .bar-path line').length, now: document.querySelectorAll('.wl-path .now').length }));
const cm = (a, b, scale) => Math.hypot(a.x - b.x, a.y - b.y) / scale * SCENE.h / SCENE.pxPerM * 100; // Bildschirmabstand in Zentimetern der Szene
const cursor = () => player.evaluate(() => window.__ssp.wl.path().cursor);
const boxes = () => player.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; }; return { media: r('.media'), panel: r('.wl-panel'), controls: r('.controls') }; });
const apart = (a, b) => a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1;

await sleep(3000);
const truth = await lift(recorder, { hold: 8 });
await analyzeByTap(player, recorder);
const r = await result(player);

let d = await dom();
check('Bahn, Lotlinie und Punkt liegen über dem Bild', d.segs > 20 && d.plumb === 2 && d.now === 1, JSON.stringify(d));
let e = await pathError(player, truth);
check('Bahn folgt der wahren Bahn (Mittel ≤ 2 cm, grösste ≤ 5 cm)', e.mean <= 2 && e.max <= 5, `Mittel ${e.mean.toFixed(2)} cm, grösste ${e.max.toFixed(2)} cm`);

// Die Bahn ist eine geglättete Kurve, kein Streckenzug von Bild zu Bild
const drawn = await player.evaluate(() => window.__ssp.wl.path());
let bend = 0;
for (let i = 1; i < drawn.points.length - 1; i++) {
  const a = drawn.points[i - 1], b = drawn.points[i], c = drawn.points[i + 1], l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
  if (l1 > 1.5 && l2 > 1.5) bend = Math.max(bend, Math.abs(Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y))) * 180 / Math.PI);
}
check('Bahn ist rund gezeichnet (kein Knick über 20°)', drawn.points.length >= drawn.frames.length && drawn.frames.length > 20 && bend < 20, `${drawn.points.length} Zeichenpunkte für ${drawn.frames.length} Bilder, grösster Knick ${bend.toFixed(1)}°`);
// Auf einem grossen Bildschirm liegen die Bildpunkte weiter auseinander: Dazwischen läuft eine Kurve
await player.setViewportSize({ width: 1800, height: 1350 });
await sleep(400);
const big = await player.evaluate(() => window.__ssp.wl.path());
check('Grosser Bildschirm: Kurve mit Zwischenpunkten zwischen den Bildern', big.points.length > big.frames.length * 1.3, `${big.points.length} Zeichenpunkte für ${big.frames.length} Bilder`);
await player.setViewportSize({ width: 1280, height: 720 });
await sleep(400);

// Lotlinie: senkrecht durch die Startposition, über die ganze Bildhöhe
const start = await toScreen(player, rest.x, rest.y), tl = await toScreen(player, 0, 0), br = await toScreen(player, 1, 1);
const pl = await player.evaluate(() => { const l = document.querySelector('.wl-path .plumb:not(.halo)'), b = document.querySelector('.wl-path').getBoundingClientRect(); return { x1: +l.getAttribute('x1') + b.left, x2: +l.getAttribute('x2') + b.left, y1: +l.getAttribute('y1') + b.top, y2: +l.getAttribute('y2') + b.top, dash: getComputedStyle(l).strokeDasharray }; });
check('Lotlinie steht senkrecht auf der Startposition der Scheibenmitte', pl.x1 === pl.x2 && Math.abs(pl.x1 - start.x) <= 2.5, `${(pl.x1 - start.x).toFixed(1)} Pixel daneben`);
check('Lotlinie reicht über die ganze Bildhöhe und ist gestrichelt', Math.abs(pl.y1 - tl.y) <= 1 && Math.abs(pl.y2 - br.y) <= 1 && pl.dash !== 'none');

// Punkt an der aktuellen Stelle
const top = truth.path[truth.path.length - 1], topScreen = await toScreen(player, top.x, top.y);
let c = await cursor();
check('Punkt zeigt die Lage im angehaltenen Bild (oben)', c && cm(c, topScreen, start.scale) <= 3, c ? `${cm(c, topScreen, start.scale).toFixed(1)} cm daneben` : 'kein Punkt');
await player.evaluate(([a, b]) => window.__ssp.review.seekTo((a + b) / 2), [r.section.t0, r.section.t1]);
await sleep(250);
c = await cursor();
const onPath = Math.min(...truth.path.map((q) => Math.hypot(c.x - (tl.x + q.x * (br.x - tl.x)), c.y - (tl.y + q.y * (br.y - tl.y))))) / start.scale * SCENE.h / SCENE.pxPerM * 100;
check('Punkt springt beim Spulen mit und liegt auf der Bahn', c.y > topScreen.y + 20 && c.y < start.y - 20 && onPath <= 3, `${onPath.toFixed(1)} cm neben der Bahn`);
await player.evaluate((a) => { const v = window.__ssp.review; v.seekTo(a); v.setSpeed(1); v.play(); }, r.section.t0);
const ys = [];
for (let i = 0; i < 6; i++) { await sleep(180); ys.push((await cursor()).y); }
await player.evaluate(() => window.__ssp.review.pause());
check('Punkt wandert bei der Wiedergabe mit der Hantel nach oben', ys[ys.length - 1] < ys[0] - 40 && ys.every((y, i) => i === 0 || y <= ys[i - 1] + 1), ys.map((y) => y.toFixed(0)).join(' → '));

// Ausblenden und Einblenden
await player.locator('[data-act="wl-path"]').click();
d = await dom();
check('«Bahn ausblenden» entfernt Bahn, Lotlinie und Punkt', d.segs === 0 && d.plumb === 0 && d.now === 0 && (await player.locator('[data-act="wl-path"]').textContent()) === 'Bahn einblenden');
check('Messwerte bleiben bei ausgeblendeter Bahn stehen', await player.locator('[data-tile="height"]').isVisible());
await player.locator('[data-act="wl-path"]').click();
d = await dom();
check('«Bahn einblenden» zeigt sie wieder', d.segs > 20 && d.plumb === 2);

// Einfärben nach Tempo
const strokes = () => player.evaluate(() => [...document.querySelectorAll('.wl-path .bar-path line')].map((l) => l.getAttribute('stroke')));
const lum = (rgb) => { const m = rgb.match(/\d+/g).map(Number); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
let st = await strokes();
check('Ohne Einfärbung hat die Bahn eine Farbe', new Set(st).size === 1 && !(await player.locator('.wl-legend').isVisible()));
await player.locator('[data-act="wl-color"]').click();
st = await strokes();
const mid = st[Math.floor(st.length / 2)];
check('«Nach Tempo einfärben»: langsam dunkel, schnell hell (eine Farbe)', new Set(st).size >= 6 && lum(st[0]) < lum(mid) - 60 && lum(st[st.length - 1]) < lum(mid) - 60, `${new Set(st).size} Stufen, Anfang ${st[0]}, Mitte ${mid}`);
const legend = await player.locator('.wl-legend').textContent();
check('Legende nennt den Bereich in m/s', (await player.locator('.wl-legend').isVisible()) && /^0/.test(legend) && /\d,\d\d m\/s/.test(legend) && /langsam bis schnell/.test(legend), legend);
await player.screenshot({ path: '/tmp/wl-overlay-landscape.png' });

// Layout: Feld verdeckt das Bild nicht; Bahn bleibt beim Drehen deckungsgleich
let b = await boxes();
check('Querformat: Analysefeld steht neben dem Bild, Bedienleiste darunter', apart(b.media, b.panel) && apart(b.media, b.controls) && b.panel.l >= b.media.r - 1, JSON.stringify(b.media));
await player.setViewportSize({ width: 820, height: 1180 });
await sleep(500);
b = await boxes();
check('Hochformat: Analysefeld steht unter dem Bild', apart(b.media, b.panel) && apart(b.media, b.controls) && b.panel.t >= b.media.b - 1);
e = await pathError(player, truth);
check('Bahn bleibt nach dem Drehen deckungsgleich mit dem Bild', e.mean <= 2 && e.max <= 5, `Mittel ${e.mean.toFixed(2)} cm, grösste ${e.max.toFixed(2)} cm`);
await player.screenshot({ path: '/tmp/wl-overlay-portrait.png' });
await player.setViewportSize({ width: 1280, height: 720 });
await sleep(300);
await player.locator('[data-act="wl-color"]').click();

// Zeichnen zusätzlich zur Bahn (REQ-015)
await player.locator('[data-bar="review"] [data-act="draw"]').click();
const m1 = await toScreen(player, 0.6, 0.3), m2 = await toScreen(player, 0.9, 0.7);
await player.mouse.click(m1.x, m1.y); await player.mouse.click(m2.x, m2.y);
d = await dom();
check('Linien lassen sich zusätzlich zur Bahn zeichnen', (await player.evaluate(() => window.__ssp.draw.count)) === 1 && d.segs > 20 && d.plumb === 2);
await player.locator('[data-act="draw-done"]').click();
await player.evaluate(() => window.__ssp.draw.clear && window.__ssp.draw.clear());

// Schliessen, wieder öffnen, Rückblick verlassen
let n0 = await player.evaluate(() => window.__ssp.wl.phases.length);
await player.locator('[data-act="wl-close"]').click();
d = await dom();
check('«Schliessen» nimmt Feld und Bahn weg', d.segs === 0 && d.plumb === 0 && !(await player.locator('.wl-panel').isVisible()) && (await player.evaluate(() => window.__ssp.mode)) === 'review');
b = await boxes();
check('Danach nutzt das Bild wieder die ganze Breite', b.media.r >= 1279);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'result');
d = await dom();
const reopened = await player.evaluate((n) => window.__ssp.wl.phases.slice(n), n0);
check('Wieder öffnen zeigt dieselbe Auswertung ohne neue Verfolgung', d.segs > 20 && !reopened.includes('tracking') && !reopened.includes('suggest'), reopened.join(' → '));
await exitReview(player);
await sleep(300);
d = await dom();
check('Rückblick verlassen: Bahn weg, Feld zu, «Hantelbahn» nicht mehr angeboten', d.segs === 0 && !(await player.locator('.wl-panel').isVisible()) && !(await player.locator('[data-act="wl"]').isVisible()));

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
