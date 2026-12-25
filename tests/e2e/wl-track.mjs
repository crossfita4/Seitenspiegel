// Aufgabe 5: Scheibe durch den Rückblick verfolgen (beide Richtungen, Fortschritt,
// Abbrechen, Verlust, Markierung für den nächsten Lift).
import { setup, check, finish, sleep } from './helpers.mjs';
import { wlSession, lift, openReview, exitReview, waitPhase, phase, analyzeByTap, tapAndUse, pathError, result, until } from './wl-helpers.mjs';
const t = await setup();
const { player, recorder } = await wlSession(t);
const rest = await recorder.evaluate(() => window.__ssp.control.rest);
const samples = () => player.evaluate(() => window.__ssp.wl.samples());
const notice = () => player.evaluate(() => window.__ssp.wl.notice);
const lostIn = (s, r) => { const sec = s.filter((v) => v.t >= r.section.t0 && v.t <= r.section.t1); return sec.filter((v) => !v.ok).length / sec.length; };

// --- Voller Rückblick (20 s), Lift am Ende, Markierung im letzten Bild: rückwärts verfolgen ---
await sleep(20500); // der Rückblick beginnt damit nach den ersten, noch unscharfen Sekunden der Übertragung
const truth = await lift(recorder, { hold: 5 });
await analyzeByTap(player, recorder);
let r = await result(player), s = await samples();
const st = await player.evaluate(() => window.__ssp.review.reviewState());
const info = await player.evaluate(() => ({ phases: window.__ssp.wl.phases, progress: window.__ssp.wl.progress, ms: window.__ssp.wl.trackMs, mark: window.__ssp.wl.mark() }));
check('Verfolgung läuft mit Fortschrittsanzeige bis zum Ende', info.phases.includes('tracking') && info.progress === 1);
check('Ganzer Rückblick von 20 s ist verfolgt', (st.end - st.start) >= 19000 && s.length >= 450 && s[0].t <= st.start + 1100 && s[s.length - 1].t >= st.end - 200, `${((st.end - st.start) / 1000).toFixed(1)} s, ${s.length} Bilder, erstes ${((s[0].t - st.start) / 1000).toFixed(2)} s nach Beginn, letztes ${((st.end - s[s.length - 1].t) / 1000).toFixed(2)} s vor Ende`);
check('Verfolgung von 20 s dauert höchstens 15 s', info.ms <= 15000, `${(info.ms / 1000).toFixed(1)} s`);
const weak = s.filter((v) => !v.ok || v.bridged);
const inLift = (v) => v.t >= r.section.t0 && v.t <= r.section.t1;
check('Im Lift kein Bild verloren (höchstens 2 überbrückt), insgesamt mindestens 99 % gefunden', !weak.some((v) => inLift(v) && !v.ok) && weak.filter(inLift).length <= 2 && weak.length <= s.length * 0.01, `${weak.length} von ${s.length} | ` + weak.map((v) => `${((v.t - st.end) / 1000).toFixed(2)} s ${v.ok ? 'überbrückt' : 'verloren'} (Stärke ${v.score.toFixed(3)})`).join(', ') + ` | Lift von ${((r.section.t0 - st.end) / 1000).toFixed(2)} bis ${((r.section.t1 - st.end) / 1000).toFixed(2)} s; Stärke an der Markierung ${info.mark.score.toFixed(3)}`);
let e = await pathError(player, truth);
check('Bahn: im Mittel höchstens 2 cm, an keiner Stelle mehr als 5 cm neben der wahren Bahn', e.n > 20 && e.mean <= 2 && e.max <= 5, `Mittel ${e.mean.toFixed(2)} cm, grösste ${e.max.toFixed(2)} cm, ${e.n} Punkte`);
check('Lift erkannt, Höhe stimmt', r.metrics && Math.abs(r.metrics.maxHeightCm - 120) <= 3, `${r.metrics && r.metrics.maxHeightCm.toFixed(1)} cm`);
const height1 = r.metrics.maxHeightCm;

// --- Neu markieren am Anfang des Rückblicks: vorwärts verfolgen ---
await player.evaluate(() => { const v = window.__ssp.review; v.seekTo(v.reviewState().start + 1500); });
await player.locator('[data-box="result"] [data-act="wl-remark"]').click();
await tapAndUse(player, rest);
r = await result(player); s = await samples();
const fwd = await player.evaluate(() => window.__ssp.wl.mark());
check('Markierung am Anfang: vorwärts verfolgt, gleiches Ergebnis', fwd.t < st.start + 3000 && s.filter((v) => !v.ok).length <= s.length * 0.01 && Math.abs(r.metrics.maxHeightCm - height1) <= 1.5, `${r.metrics.maxHeightCm.toFixed(1)} cm statt ${height1.toFixed(1)} cm`);

// --- Abbrechen während der Verfolgung; danach gilt die bestätigte Markierung weiter ---
await player.locator('[data-box="result"] [data-act="wl-remark"]').click();
await tapAndUse(player, rest, 'tracking');
await player.locator('[data-act="wl-stop"]').click();
await sleep(400);
check('«Abbrechen» während der Verfolgung: Feld zu, keine Bahn, kein Ergebnis', await player.evaluate(() => !window.__ssp.wl.open && window.__ssp.wl.samples() === null && document.querySelectorAll('.wl-path line, .wl-mark circle').length === 0 && document.querySelector('.wl-panel').hidden));
check('Rückblick bleibt nach dem Abbrechen bedienbar', await player.evaluate(() => window.__ssp.mode === 'review') && await player.locator('[data-act="wl"]').isVisible());
let n0 = await player.evaluate(() => window.__ssp.wl.phases.length);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'result');
const again = await player.evaluate((n) => window.__ssp.wl.phases.slice(n), n0);
r = await result(player);
check('Bestätigte Markierung wird ohne neues Markieren wiederverwendet', !again.includes('suggest') && !again.includes('adjust') && again.includes('tracking') && Math.abs(r.metrics.maxHeightCm - height1) <= 1.5, again.join(' → '));

// --- Nächster Lift: Markierung gilt weiter (REQ-013) ---
await exitReview(player);
await until(truth.doneAt + 600);
const truth2 = await lift(recorder, { hub: 0.9, hold: 5 });
n0 = await player.evaluate(() => window.__ssp.wl.phases.length);
await openReview(player);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'result');
const next = await player.evaluate((n) => window.__ssp.wl.phases.slice(n), n0);
r = await result(player);
e = await pathError(player, truth2);
check('Nächster Lift: Bahn ohne neues Markieren', !next.includes('suggest') && !next.includes('adjust'), next.join(' → '));
check('Ausgewertet wird der letzte Lift im Rückblick', Math.abs(r.metrics.maxHeightCm - 90) <= 3 && e.mean <= 2 && e.max <= 5, `${r.metrics.maxHeightCm.toFixed(1)} cm, Bahn im Mittel ${e.mean.toFixed(2)} cm daneben`);
check('«Scheibe neu markieren» steht bereit', await player.locator('[data-box="result"] [data-act="wl-remark"]').isVisible());

// --- Kurz verdeckt (Lücke unter 0,3 s): überbrückt, kein Hinweis ---
await exitReview(player);
await until(truth2.doneAt + 600);
await recorder.evaluate(() => window.__ssp.control.cover(300 + 480, 130)); // mit den Bildern davor und danach rund 0,2 s ohne Lage
const truth3 = await lift(recorder, { hold: 5 });
await openReview(player);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'result');
r = await result(player); s = await samples();
e = await pathError(player, truth3);
const sec3 = s.filter((v) => v.t >= r.section.t0 && v.t <= r.section.t1);
check('Kurz verdeckt: Lücke überbrückt, kein Hinweis', sec3.some((v) => v.bridged) && sec3.every((v) => v.ok) && !/zeitweise/.test(await notice()), `${sec3.filter((v) => v.bridged).length} überbrückte, ${sec3.filter((v) => !v.ok).length} verlorene Bilder`);
check('Bahn und Höhe bleiben richtig', e.max <= 5 && Math.abs(r.metrics.maxHeightCm - 120) <= 3, `grösste Abweichung ${e.max.toFixed(2)} cm, Höhe ${r.metrics.maxHeightCm.toFixed(1)} cm`);

// --- Länger verdeckt (0,4 s am Anfang des Lifts): Lücke bleibt, Hinweis ---
await exitReview(player);
await until(truth3.doneAt + 600);
await recorder.evaluate(() => window.__ssp.control.cover(300 + 60, 380));
const truth4 = await lift(recorder, { hold: 5 });
await openReview(player);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'result');
r = await result(player); s = await samples();
e = await pathError(player, truth4);
const lost4 = lostIn(s, r);
check('0,4 s verdeckt: keine geratenen Punkte, Lücke in der Bahn', lost4 > 0.15 && lost4 <= 0.5 && s.filter((v) => !v.ok).every((v) => v.x === null), `${(lost4 * 100).toFixed(0)} % des Abschnitts ohne Lage`);
check('Hinweis «Scheibe zeitweise nicht gefunden»', /Scheibe zeitweise nicht gefunden/.test(await notice()) && (await player.locator('.wl-notice').isVisible()));
check('Gefundene Punkte liegen weiter auf der wahren Bahn; Höhe stimmt', e.max <= 5 && Math.abs(r.metrics.maxHeightCm - 120) <= 3, `grösste Abweichung ${e.max.toFixed(2)} cm, Höhe ${r.metrics.maxHeightCm.toFixed(1)} cm`);

// --- Während des ganzen Lifts nicht zu sehen: «Scheibe nicht sicher gefunden» ---
await exitReview(player);
await until(truth4.doneAt + 600);
const truth5 = await recorder.evaluate(() => { const c = window.__ssp.control; c.showPlate(false); const L = c.lift({ hold: 5, inMs: 400 }); setTimeout(() => c.showPlate(true), 400 + 1125 + 150); return L; });
await until(truth5.topAt + 1100);
await openReview(player);
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'failed');
check('Scheibe im Lift mehrheitlich nicht gefunden: Meldung statt Bahn', /Scheibe nicht sicher gefunden/.test(await player.locator('[data-box="fail"] p').textContent()) && (await player.evaluate(() => document.querySelectorAll('.wl-path line').length === 0 && window.__ssp.wl.lostRatio > 0.5)), `${((await player.evaluate(() => window.__ssp.wl.lostRatio)) * 100).toFixed(0)} % ohne Lage`);
check('«Neu markieren» wird angeboten und führt zum Markieren', await player.locator('[data-box="fail"] [data-act="wl-remark"]').isVisible());
await player.locator('[data-box="fail"] [data-act="wl-remark"]').click();
await waitPhase(player, 'suggest');
check('Nach «Neu markieren» ist die alte Markierung weg', (await player.evaluate(() => window.__ssp.wl.mark())) === null);
await player.locator('[data-act="wl-cancel"]').click();

// --- Bildformat wechselt: Markierung gilt nicht mehr ---
await exitReview(player);
await until(truth5.doneAt + 600);
await lift(recorder, { hold: 5 });
await analyzeByTap(player, recorder);
check('Neue Markierung nach dem Fehlschlag funktioniert', (await phase(player)) === 'result' && (await player.evaluate(() => window.__ssp.wl.mark())) !== null);
await exitReview(player);
await recorder.locator('[data-act="switch"]').click();
await player.waitForFunction(() => window.__ssp.video.videoWidth > window.__ssp.video.videoHeight, null, { timeout: 15000 });
await sleep(2500);
await openReview(player);
await player.evaluate(() => { const v = window.__ssp.review; v.pause(); v.seekTo(v.reviewState().end); });
await player.locator('[data-act="wl"]').click();
await waitPhase(player, 'suggest');
check('Anderes Bildformat: gemerkte Markierung wird verworfen, neu markieren', (await player.evaluate(() => window.__ssp.wl.mark())) === null && /neu markieren/i.test(await notice()));

check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
await t.close();
finish();
