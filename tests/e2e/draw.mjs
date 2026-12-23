// Linien und Winkel ueber dem Bild zeichnen.
import { setup, check, finish, sleep } from './helpers.mjs';
import { pairUp } from './live.mjs';
const t = await setup();
const { player } = await pairUp(t);
await player.waitForFunction(() => window.__ssp.view === 'stage' && window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 15000 });
await player.bringToFront();
await player.evaluate(() => window.__ssp.setDelay(0));
const count = () => player.evaluate(() => window.__ssp.draw.count);
const labels = () => player.evaluate(() => window.__ssp.draw.labels());
const click = async (x, y) => { await player.mouse.click(x, y); await sleep(60); };

await player.mouse.move(600, 300);
await player.locator('[data-bar="main"] [data-act="draw"]').click();
check('«Zeichnen» öffnet die Werkzeugleiste, Linie ist gewählt', await player.evaluate(() => !document.querySelector('[data-bar="draw"]').hidden && window.__ssp.draw.tool === 'line' && document.querySelector('[data-act="tool-line"]').classList.contains('on')));

// Linie mit zwei Tipps.
await click(300, 200); await click(700, 200);
check('Zwei Tipps ergeben eine Linie', (await count()) === 1 && (await player.evaluate(() => window.__ssp.draw.shapes[0].type)) === 'line');
const pts = await player.evaluate(() => window.__ssp.draw.shapes[0].pts);
check('Punkte sind als Anteil im Bild gespeichert', Math.abs(pts[0].x - 300 / 1280) < 0.002 && Math.abs(pts[0].y - 200 / 720) < 0.002 && Math.abs(pts[1].x - 700 / 1280) < 0.002, JSON.stringify(pts));

// Linie durch Ziehen.
await player.mouse.move(150, 300); await player.mouse.down(); await player.mouse.move(250, 380, { steps: 5 }); await player.mouse.move(350, 460, { steps: 5 }); await player.mouse.up();
await sleep(80);
check('Ziehen ergibt ebenfalls eine Linie', (await count()) === 2);

// Winkel: drei Tipps, Scheitel in der Mitte.
await player.locator('[data-act="tool-angle"]').click();
await click(900, 500); await click(700, 500); await click(700, 300);
check('Drei Tipps ergeben einen Winkel', (await count()) === 3 && (await player.evaluate(() => window.__ssp.draw.shapes[2].type)) === 'angle');
check('Rechter Winkel wird als 90° angezeigt', (await labels()).includes('90°'), (await labels()).join(', '));
await click(1150, 500); await click(950, 500); await click(1150, 300);
check('Halber rechter Winkel wird als 45° angezeigt', (await labels()).includes('45°'), (await labels()).join(', '));
await click(500, 120); await click(400, 120);
await player.mouse.move(300, 120);
await sleep(80);
check('Vorschau zeigt den Winkel schon vor dem dritten Tipp', (await labels()).includes('180°'), (await labels()).join(', '));

// Rueckgaengig und Loeschen.
await player.locator('[data-act="undo"]').click();
await player.locator('[data-act="undo"]').click();
check('«Rückgängig» nimmt zuerst die angefangene Zeichnung zurück', (await count()) === 4 && !(await labels()).includes('180°'));
await player.locator('[data-act="undo"]').click();
check('«Rückgängig» entfernt danach die letzte Zeichnung', (await count()) === 3 && !(await labels()).includes('45°'));
await sleep(4500);
check('Bedienelemente bleiben beim Zeichnen sichtbar', !(await player.evaluate(() => document.querySelector('.controls').classList.contains('idle'))));

// Zeichnungen bleiben am selben Ort im Bild, wenn sich die Bildschirmgroesse aendert.
await player.setViewportSize({ width: 1000, height: 800 });
await sleep(300);
const l = await player.evaluate(() => { const e = document.querySelector('svg.draw line.shape:not(.halo)'); return { x1: +e.getAttribute('x1'), y1: +e.getAttribute('y1'), x2: +e.getAttribute('x2') }; });
// Bild 16:9 in 1000x800: 1000 x 562,5, oben 118,75 Rand.
check('Linie folgt dem Bild bei anderer Bildschirmgrösse', Math.abs(l.x1 - (300 / 1280) * 1000) < 1.5 && Math.abs(l.y1 - (118.75 + (200 / 720) * 562.5)) < 1.5 && Math.abs(l.x2 - (700 / 1280) * 1000) < 1.5, JSON.stringify(l));
check('Winkel bleibt 90°', (await labels()).includes('90°'));
await player.setViewportSize({ width: 1280, height: 720 });

// Fertig: Zeichnungen bleiben ueber dem Live-Bild stehen, das Bild ist wieder bedienbar.
await player.locator('[data-act="draw-done"]').click();
check('«Fertig» schliesst die Werkzeuge, Zeichnungen bleiben', await player.evaluate(() => document.querySelector('[data-bar="draw"]').hidden && !document.querySelector('svg.draw').classList.contains('active') && window.__ssp.draw.count === 3));
check('Ohne Werkzeug fängt die Zeichenfläche keine Tipps ab', (await player.evaluate(() => getComputedStyle(document.querySelector('svg.draw')).pointerEvents)) === 'none');
await click(640, 360);
check('Tipp ins Bild zeichnet nichts mehr', (await count()) === 3);

// Im Rueckblick bleiben die Zeichnungen und es kann weiter gezeichnet werden.
await sleep(1500);
await player.mouse.move(600, 300);
await player.locator('[data-act="review"]').click();
await sleep(300);
check('Zeichnungen bleiben im Rückblick sichtbar', (await player.evaluate(() => document.querySelectorAll('svg.draw line.shape:not(.halo)').length)) >= 4 && (await count()) === 3);
await player.locator('[data-bar="review"] [data-act="draw"]').click();
await player.locator('[data-act="tool-line"]').click();
await click(100, 100); await click(200, 150);
check('Im Rückblick lässt sich weiterzeichnen', (await count()) === 4);
await player.locator('[data-act="clear"]').click();
check('«Alles löschen» entfernt alle Zeichnungen', (await count()) === 0 && (await player.evaluate(() => document.querySelectorAll('svg.draw line').length)) === 0);

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
