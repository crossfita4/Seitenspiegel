// Aufgabe 8: Messwerte, Kurve, Sprung an den Moment, Grenzen des Abschnitts,
// «Kein Lift erkannt», Ersatzweg ohne WebCodecs.
import { setup, check, finish, sleep } from './helpers.mjs';
import { wlSession, lift, analyzeByTap, result, exitReview, openReview, waitPhase, until } from './wl-helpers.mjs';

// Wahre Werte der Szene: Weg s(u) = Hub · (10u³ − 15u⁴ + 6u⁵), u = Zeit / Dauer
function expected({ hub = 1.2, dur = 1.125, kg = null }) {
  let vMax = 0, aAtF = 0, fMax = 0, pMax = 0, vSum = 0, pSum = 0, n = 0;
  for (let u = 0; u <= 1; u += 0.0005) {
    const v = (hub / dur) * 30 * u * u * (1 - u) ** 2, a = (hub / dur ** 2) * (60 * u - 180 * u * u + 120 * u ** 3);
    vMax = Math.max(vMax, v);
    if (v > 0.05) { n++; vSum += v; if (kg) { const F = kg * (9.81 + a); if (F > fMax) { fMax = F; aAtF = a; } pMax = Math.max(pMax, F * v); pSum += F * v; } }
  }
  return { vMax, vMean: vSum / n, fMax, pMax, pMean: pSum / n, aAtF };
}
const t = await setup();
const { player, recorder } = await wlSession(t);
const tile = (k) => player.locator(`[data-tile="${k}"] .v`).textContent();
const pos = () => player.evaluate(() => window.__ssp.review.reviewState());
const num = (s) => parseFloat(s.replace('\u2212', '-').replace(',', '.'));

await sleep(3000);
const truth = await lift(recorder, { hold: 8 });
await analyzeByTap(player, recorder);
let r = await result(player), m = r.metrics;
const want = expected({});
await player.evaluate(() => { document.querySelector('.wl-panel').scrollTop = 0; });
await player.screenshot({ path: '/tmp/wl-values-landscape.png' });

// --- Werte ohne Hantelgewicht ---
check('Höhe des Lifts: 120 cm ± 3', Math.abs(m.maxHeightCm - 120) <= 3 && Math.abs(num(await tile('height')) - m.maxHeightCm) <= 0.5, `${await tile('height')}`);
check('Höchstgeschwindigkeit: 2,0 m/s ± 0,15', Math.abs(m.vMax - truth.vMax) <= 0.15 && Math.abs(truth.vMax - 2.0) < 0.01, `${await tile('vmax')}`);
check('Ø Geschwindigkeit der Aufwärtsbewegung', Math.abs(m.vMean - want.vMean) <= 0.1, `${await tile('vmean')} (erwartet ${want.vMean.toFixed(2)})`);
check('Abweichung vom Lot nach links und rechts in cm', Math.abs(m.devLeftCm - truth.devLeftCm) <= 1.5 && Math.abs(m.devRightCm - truth.devRightCm) <= 1.5 && /←.*→/.test(await tile('dev')), `${await tile('dev')} (erwartet ← ${truth.devLeftCm.toFixed(1)} · → ${truth.devRightCm.toFixed(1)})`);
check('Ohne Hantelgewicht: Kraft und Leistung «–» mit Hinweis', /^–/.test(await tile('fmax')) && /^–/.test(await tile('pmax')) && /^–/.test(await tile('pmean')) && (await player.locator('.wl-need').isVisible()) && /Hantelgewicht eintragen/.test(await player.locator('.wl-need').textContent()));
check('Kurve bietet ohne Gewicht Geschwindigkeit, Höhe und Abweichung', (await player.locator('[data-act="wl-param"] option').allTextContents()).join('|') === 'Geschwindigkeit (m/s)|Höhe (cm)|Abweichung vom Lot (cm)');
const fs = await player.evaluate(() => [...document.querySelectorAll('.wl-tile .v')].map((e) => parseFloat(getComputedStyle(e).fontSize)));
check('Werte sind gross geschrieben (mindestens 28 Pixel)', Math.min(...fs) >= 28, `${Math.min(...fs)} Pixel`);
check('Werte sind als Schätzwerte gekennzeichnet', /Schätzwerte/.test(await player.locator('[data-box="result"]').textContent()));

// --- Mit Hantelgewicht ---
await player.locator('[data-act="wl-weight"]').fill('60');
await player.locator('[data-act="wl-weight"]').blur();
await sleep(200);
r = await result(player); m = r.metrics;
const w60 = expected({ kg: 60 });
check('Kraft max. = Masse × (g + a)', Math.abs(m.fMax / w60.fMax - 1) <= 0.08, `${await tile('fmax')} (erwartet ${w60.fMax.toFixed(0)} N)`);
check('Leistung max. = Kraft × Geschwindigkeit', Math.abs(m.pMax / w60.pMax - 1) <= 0.1, `${await tile('pmax')} (erwartet ${w60.pMax.toFixed(0)} W)`);
check('Ø Leistung der Aufwärtsbewegung', Math.abs(m.pMean / w60.pMean - 1) <= 0.1, `${await tile('pmean')} (erwartet ${w60.pMean.toFixed(0)} W)`);
check('Gewicht ist gemerkt; Kurve bietet nun auch Kraft und Leistung', (await player.evaluate(() => JSON.parse(localStorage.getItem('seitenspiegel.wl')).barKg)) === 60 && (await player.locator('[data-act="wl-param"] option').count()) === 5 && !(await player.locator('.wl-need').count()));

// Tippen im Gewichtsfeld steuert den Rückblick nicht (Leertaste, Pfeiltasten)
const before = await pos();
await player.locator('[data-act="wl-weight"]').focus();
await player.keyboard.press('ArrowLeft'); await player.keyboard.press('ArrowLeft'); await player.keyboard.press(' ');
await sleep(150);
const after = await pos();
check('Tasten im Eingabefeld bewegen den Rückblick nicht', after.pos === before.pos && after.paused === before.paused);
await player.locator('[data-act="wl-weight"]').fill('60');
await player.locator('[data-act="wl-weight"]').blur();

// --- Sprung an den Moment ---
await player.locator('[data-tile="vmax"]').click();
let p = await pos();
check('Tipp auf die Höchstgeschwindigkeit springt an diesen Moment (Mitte des Lifts)', p.paused && Math.abs(p.pos - m.at.vMax) < 1 && Math.abs((p.pos - r.section.t0) / (r.section.t1 - r.section.t0) - 0.5) <= 0.12, `${(((p.pos - r.section.t0) / (r.section.t1 - r.section.t0)) * 100).toFixed(0)} % des Lifts`);
await player.locator('[data-tile="height"]').click();
p = await pos();
check('Tipp auf die Höhe springt an den höchsten Punkt', Math.abs(p.pos - r.section.t1) <= 70);
await player.locator('[data-tile="pmax"]').click();
p = await pos();
check('Tipp auf die Leistung springt in die erste Hälfte des Lifts', p.pos > r.section.t0 && p.pos < (r.section.t0 + r.section.t1) / 2 + 60);

// --- Kurve ---
check('Kurve zeigt standardmässig die Geschwindigkeit', (await player.locator('[data-act="wl-param"]').inputValue()) === 'v' && /Geschwindigkeit über die Zeit/.test(await player.locator('.wl-chart').getAttribute('aria-label')) && (await player.locator('.wl-chart path.line').count()) === 1);
for (const [k, label] of [['h', 'Höhe'], ['dx', 'Abweichung vom Lot'], ['F', 'Kraft'], ['P', 'Leistung']]) {
  await player.locator('[data-act="wl-param"]').selectOption(k);
  const aria = await player.locator('.wl-chart').getAttribute('aria-label');
  check(`Kurve «${label}» wird gezeichnet`, aria.startsWith(label) && (await player.locator('.wl-chart path.line').getAttribute('d')).length > 200, aria);
}
await player.locator('[data-act="wl-param"]').selectOption('v');
const target = r.section.t0 + 0.3 * (r.section.t1 - r.section.t0);
const cx = await player.evaluate((tt) => window.__ssp.wl.chartX(tt), target);
await player.locator('.wl-chart').scrollIntoViewIfNeeded();
const cx2 = await player.evaluate((tt) => window.__ssp.wl.chartX(tt), target);
await player.mouse.move(cx2.x, cx2.y);
await sleep(100);
const tip = await player.locator('.wl-tip').textContent();
check('Zeigen auf die Kurve blendet Zeit und Wert ein', (await player.locator('.wl-tip').isVisible()) && /\d,\d\d s · \d,\d\d m\/s/.test(tip), tip);
await player.mouse.click(cx2.x, cx2.y);
await sleep(200);
p = await pos();
check('Tipp in die Kurve springt im Rückblick an diesen Moment', Math.abs(p.pos - target) <= 70 && p.paused, `${(p.pos - target).toFixed(0)} ms daneben (Bildabstand 33 bis 67 ms)`);
const cur = await player.evaluate(() => ({ t: +document.querySelector('.wl-chart-box').dataset.cursorT, vis: document.querySelector('.wl-chart .cursor').getAttribute('visibility') }));
check('Marke in der Kurve steht an der Stelle des Rückblicks', cur.vis === 'visible' && Math.abs(cur.t - p.pos) <= 40);
await player.locator('.wl-details summary').click();
check('Werte sind auch als Tabelle abrufbar', (await player.locator('.wl-details tr').count()) > 8 && /Geschwindigkeit \(m\/s\)/.test(await player.locator('.wl-details th').nth(1).textContent()));
await player.locator('.wl-details summary').click();

// --- Grenzen des Abschnitts (in der Mitte des Lifts liegen zwischen zwei Bildern rund 7 cm) ---
// Erwartung aus der Kurve der App: Höhe an den gesetzten Grenzen. Die Grenze liegt auf dem gezeigten Bild,
// also höchstens einen Bildabstand (33 bis 67 ms) vor der gewünschten Stelle.
const series = (await player.evaluate(() => window.__ssp.wl.series())).filter(Boolean);
const hAt = (tt) => series.find((e) => e.t === tt).h;
const mid = (r.section.t0 + r.section.t1) / 2;
await player.evaluate((tt) => window.__ssp.review.seekTo(tt), mid);
await player.locator('[data-act="wl-from"]').click();
let r2 = await result(player);
const t0 = r2.section.t0;
check('«Beginn hier» setzt den Anfang auf das gezeigte Bild; Werte rechnen neu', !r2.section.auto && t0 <= mid + 1 && mid - t0 <= 70 && r2.section.t1 === r.section.t1 && Math.abs(r2.metrics.maxHeightCm - (m.maxHeightCm - hAt(t0))) <= 2 && r2.metrics.maxHeightCm > 40 && r2.metrics.maxHeightCm < 85 && /von Hand/.test(await player.locator('[data-section]').textContent()), `Beginn ${(mid - t0).toFixed(0)} ms vor der Stelle, Höhe ${r2.metrics.maxHeightCm.toFixed(1)} cm, erwartet ${(m.maxHeightCm - hAt(t0)).toFixed(1)} cm`);
const late = r.section.t0 + 0.8 * (r.section.t1 - r.section.t0);
await player.evaluate((tt) => window.__ssp.review.seekTo(tt), late);
await player.locator('[data-act="wl-to"]').click();
r2 = await result(player);
const t1 = r2.section.t1;
check('«Ende hier» setzt das Ende auf das gezeigte Bild', t1 <= late + 1 && late - t1 <= 70 && r2.section.t0 === t0 && Math.abs(r2.metrics.maxHeightCm - (hAt(t1) - hAt(t0))) <= 2, `Ende ${(late - t1).toFixed(0)} ms vor der Stelle, Höhe ${r2.metrics.maxHeightCm.toFixed(1)} cm, erwartet ${(hAt(t1) - hAt(t0)).toFixed(1)} cm`);
await player.evaluate((tt) => window.__ssp.review.seekTo(tt), r.section.t0 + 0.1 * (r.section.t1 - r.section.t0));
await player.locator('[data-act="wl-to"]').click();
const r3 = await result(player);
check('Ende vor dem Beginn wird abgelehnt', r3.section.t1 === r2.section.t1 && /keine Grenze setzen/.test(await player.evaluate(() => window.__ssp.wl.notice)));
await player.locator('[data-act="wl-auto"]').click();
r2 = await result(player);
check('«Automatisch» stellt die automatische Wahl wieder her', r2.section.auto && r2.section.t0 === r.section.t0 && r2.section.t1 === r.section.t1 && Math.abs(r2.metrics.maxHeightCm - m.maxHeightCm) < 0.01);
check('Automatischer Abschnitt: vom Bewegungsbeginn bis zum höchsten Punkt', Math.abs((r.section.t1 - r.section.t0) / 1000 - 1.125) <= 0.2, `${((r.section.t1 - r.section.t0) / 1000).toFixed(2)} s`);
await player.setViewportSize({ width: 820, height: 1180 });
await player.evaluate(() => { document.querySelector('.wl-panel').scrollTop = 0; });
await sleep(300);
await player.screenshot({ path: '/tmp/wl-values-portrait.png' });
await player.setViewportSize({ width: 1280, height: 720 });

// --- Kein Lift (10 cm Hub) ---
await exitReview(player);
await until(truth.doneAt + 600);
await sleep(20500); // bis der erste Lift nicht mehr im Rückblick liegt
await lift(recorder, { hub: 0.1, dur: 0.5, hold: 6 });
await openReview(player);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'result');
r = await result(player);
check('Weniger als 20 cm Hub: «Kein Lift erkannt», keine Messwerte', r.flags.noLift && r.metrics === null && /Kein Lift erkannt/.test(await player.evaluate(() => window.__ssp.wl.notice)) && /^–/.test(await tile('height')) && /^–/.test(await tile('vmax')));
check('Die Bahn wird trotzdem gezeigt; Grenzen lassen sich von Hand setzen', (await player.evaluate(() => document.querySelectorAll('.wl-path .bar-path line').length)) > 20 && (await player.locator('[data-act="wl-from"]').isVisible()));
// --- Unplausibel schnell: als unsicher gekennzeichnet ---
// Ein Lift mit 5,4 m/s; mit zu gross eingestellter Scheibe (60 statt 45 cm) rechnet die App rund 7 m/s.
await exitReview(player);
await sleep(6500 + 1200 + 500); // Halten und Ablassen des kleinen Hubs abwarten
await player.locator('[data-act="settings"]').click();
await player.locator('[data-act="wl-plate"]').fill('60');
await player.locator('[data-act="wl-plate"]').blur();
await player.locator('[data-act="settings-close"]').click();
await lift(recorder, { hub: 2.0, dur: 0.7, dev: 0, hold: 6 });
await openReview(player);
await player.locator('[data-act="wl"]').click();
await player.waitForFunction(() => ['result', 'failed'].includes(window.__ssp.wl.phase), null, { timeout: 30000 });
r = await result(player);
const ph = await player.evaluate(() => window.__ssp.wl.phase);
check('Mehr als 6 m/s: Lift als unsicher gekennzeichnet, nicht als Tatsache gezeigt', ph === 'result' && r.flags.implausible && /Unsichere Messung/.test(await player.evaluate(() => window.__ssp.wl.notice)) && (await player.evaluate(() => document.querySelector('.wl-tiles').classList.contains('unsure') && getComputedStyle(document.querySelector('.wl-tile .k'), '::after').content.includes('unsicher'))) && / \?$/.test(await player.locator('.wl-list tr[data-lift] td').first().textContent()), ph === 'result' ? `v max ${r.metrics ? r.metrics.vMax.toFixed(1) : '–'} m/s` : await player.evaluate(() => window.__ssp.wl.fail));
check('Die Einstellung wirkt sofort auf die Auswertung (Scheibe 60 cm)', r.plateCm === 60);

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();

// --- Ersatzweg ohne WebCodecs: geringere Genauigkeit ---
const t2 = await setup();
const s2 = await wlSession(t2, { extra: '&engine=frames' });
await sleep(3000);
await lift(s2.recorder, { hold: 8 });
await analyzeByTap(s2.player, s2.recorder);
r = await result(s2.player);
check('Ersatzweg: Hinweis «geringere Genauigkeit»', /geringere Genauigkeit/.test(await s2.player.evaluate(() => window.__ssp.wl.notice)) && (await s2.player.evaluate(() => window.__ssp.review.kind)) === 'frames');
check('Ersatzweg: Lift wird trotzdem ausgewertet', r.metrics && Math.abs(r.metrics.maxHeightCm - 120) <= 6 && Math.abs(r.metrics.vMax - 2.0) <= 0.3, r.metrics ? `${r.metrics.maxHeightCm.toFixed(1)} cm, ${r.metrics.vMax.toFixed(2)} m/s` : 'keine Werte');
check('Ersatzweg: keine Fehler in der Konsole', t2.logs.length === 0, t2.logs.join(' | '));
await t2.close();
finish();
