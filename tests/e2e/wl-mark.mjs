// Aufgabe 4: Scheibe markieren (Vorschlag, Antippen, Korrigieren, Abbrechen).
import { setup, check, finish, sleep } from './helpers.mjs';
import { wlSession, openReview, exitReview, waitPhase, toScreen, phase } from './wl-helpers.mjs';
const t = await setup();
const { player, recorder } = await wlSession(t);
const rest = await recorder.evaluate(() => window.__ssp.control.rest);
const circle = () => player.evaluate(() => window.__ssp.wl.circle);
const off = (c) => Math.hypot((c.x - rest.x) * 360, (c.y - rest.y) * 640) / (rest.r * 640); // Abstand der Mitten in Radien
await sleep(3000);

await openReview(player);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'suggest');
await player.waitForFunction(() => Array.isArray(window.__ssp.wl.suggestions));
check('«Hantelbahn» öffnet das Analysefeld und hält das Bild an', await player.evaluate(() => window.__ssp.wl.open && window.__ssp.review.reviewState().paused && !document.querySelector('.wl-panel').hidden));
const sugg = await player.evaluate(() => window.__ssp.wl.suggestions);
check('Vorschlag: höchstens drei Kreise, einer liegt auf der Scheibe', sugg.length >= 1 && sugg.length <= 3 && sugg.some((c) => off(c) <= 0.15 && Math.abs(c.r / rest.r - 1) < 0.1), JSON.stringify(sugg.map((c) => [c.x.toFixed(3), c.y.toFixed(3), c.r.toFixed(3)])));
check('Aufforderung nennt den Kreis und das Antippen', /Tippe auf den Kreis/.test(await player.locator('[data-box="mark"] p').textContent()));

// Antippen (neben der Mitte): Kreis liegt auf der Scheibe.
const p = await toScreen(player, rest.x, rest.y);
await player.mouse.click(p.x + 8, p.y - 6);
await waitPhase(player, 'adjust');
let c = await circle();
check('Tipp neben die Mitte: Kreismitte höchstens 10 % des Radius daneben', off(c) <= 0.1, `${(off(c) * 100).toFixed(1)} % des Radius`);
check('Kreis liegt auf dem Scheibenrand', Math.abs(c.r / rest.r - 1) <= 0.08, `Radius ${(c.r * 640).toFixed(1)} statt ${(rest.r * 640).toFixed(1)} Pixel`);
check('«Übernehmen» und «Abbrechen» stehen bereit', (await player.locator('[data-act="wl-use"]').isVisible()) && (await player.locator('[data-act="wl-cancel"]').isVisible()));

// Verschieben an der Mitte, Groesse am Rand.
const scale = p.scale; // Bildhoehe auf dem Bildschirm in Pixeln
let h0 = await toScreen(player, c.x, c.y);
await player.mouse.move(h0.x, h0.y); await player.mouse.down(); await player.mouse.move(h0.x + 30, h0.y + 18, { steps: 6 }); await player.mouse.up();
let c2 = await circle();
check('Ziehen an der Mitte verschiebt den Kreis', Math.abs((c2.x - c.x) * 360 / 640 * scale - 30) < 3 && Math.abs((c2.y - c.y) * scale - 18) < 3 && Math.abs(c2.r - c.r) < 1e-6, `${((c2.x - c.x) * 360 / 640 * scale).toFixed(1)}, ${((c2.y - c.y) * scale).toFixed(1)} Pixel`);
h0 = await toScreen(player, c2.x, c2.y);
const edge = h0.x + c2.r * scale;
await player.mouse.move(edge, h0.y); await player.mouse.down(); await player.mouse.move(edge + 20, h0.y, { steps: 5 }); await player.mouse.up();
const c3 = await circle();
check('Ziehen am Rand ändert die Grösse', Math.abs((c3.r - c2.r) * scale - 20) < 3 && Math.abs(c3.x - c2.x) < 1e-6, `${((c3.r - c2.r) * scale).toFixed(1)} Pixel`);
await player.locator('[data-act="wl-use"]').click();
await sleep(300);
check('Kreis neben der Scheibe wird nicht übernommen', (await phase(player)) === 'adjust' && /keinen Kreis in dieser Grösse/.test(await player.evaluate(() => window.__ssp.wl.notice)));

// Abbrechen hinterlaesst nichts.
await player.locator('[data-act="wl-cancel"]').click();
check('«Abbrechen» schliesst das Feld und hinterlässt keine Markierung', await player.evaluate(() => !window.__ssp.wl.open && window.__ssp.wl.mark() === null && document.querySelectorAll('.wl-mark circle, .wl-path line').length === 0 && document.querySelector('.wl-panel').hidden));

// Vorschlag antippen.
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'suggest');
await player.waitForFunction(() => window.__ssp.wl.suggestions && window.__ssp.wl.suggestions.length > 0);
const s0 = (await player.evaluate(() => window.__ssp.wl.suggestions))[0];
const sp = await toScreen(player, s0.x, s0.y);
await player.mouse.click(sp.x + s0.r * sp.scale * Math.SQRT1_2, sp.y - s0.r * sp.scale * Math.SQRT1_2); // auf den Ring
await waitPhase(player, 'adjust');
c = await circle();
check('Tipp auf einen Vorschlag übernimmt diesen Kreis', Math.abs(c.x - s0.x) < 1e-6 && Math.abs(c.r - s0.r) < 1e-6);
await player.locator('[data-act="wl-cancel"]').click();

// Sehr kleine Scheibe: Warnung.
await exitReview(player);
await recorder.evaluate(() => window.__ssp.control.scalePlate(0.5));
await sleep(1800);
await openReview(player);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'suggest');
await player.waitForFunction(() => Array.isArray(window.__ssp.wl.suggestions));
const q = await toScreen(player, rest.x, rest.y);
await player.mouse.click(q.x, q.y);
await waitPhase(player, 'adjust');
c = await circle();
const hc = await toScreen(player, c.x, c.y);
await player.mouse.move(hc.x + c.r * hc.scale, hc.y); await player.mouse.down(); await player.mouse.move(hc.x + (rest.r * 0.5) * hc.scale, hc.y, { steps: 6 }); await player.mouse.up();
check('Scheibe kleiner als 5 % der Bildhöhe: Warnung', (await player.evaluate(() => window.__ssp.wl.smallPlate)) && /sehr klein/.test(await player.locator('[data-box="mark"] p').textContent()), `Durchmesser ${((await circle()).r * 200).toFixed(1)} % der Bildhöhe`);
await player.locator('[data-act="wl-cancel"]').click();

// Bild ohne Scheibe: kein Vorschlag.
await exitReview(player);
await recorder.evaluate(() => { window.__ssp.control.scalePlate(1); window.__ssp.control.showPlate(false); });
await sleep(1800);
await openReview(player);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'suggest');
await player.waitForFunction(() => Array.isArray(window.__ssp.wl.suggestions));
check('Szene ohne Scheibe: kein Vorschlag, Aufforderung zum Tippen bleibt', (await player.evaluate(() => window.__ssp.wl.suggestions.length)) === 0 && /^Tippe auf die Mitte der Hantelscheibe\.$/.test(await player.locator('[data-box="mark"] p').textContent()));

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
