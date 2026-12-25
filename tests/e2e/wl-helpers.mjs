// Gemeinsame Schritte fuer die Tests der Weightlifting-Analyse (kuenstliche Lift-Szene).
import { sleep } from './helpers.mjs';
import { pairUp } from './live.mjs';

export const SCENE = { w: 360, h: 640, pxPerM: 56 / 0.45 };
const Q = '?signal=local&cam=synthetic&scene=lift';

export async function wlSession(t, { barKg = null, extra = '', enabled = true } = {}) {
  await t.context.addInitScript(([b, on]) => {
    if (!localStorage.getItem('seitenspiegel.wl')) localStorage.setItem('seitenspiegel.wl', JSON.stringify({ enabled: on, plateCm: 45, barKg: b, hintsSeen: true }));
  }, [barKg, enabled]);
  const { player, recorder } = await pairUp(t, Q + extra);
  await player.waitForFunction(() => window.__ssp.view === 'stage' && window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 15000 });
  await player.bringToFront();
  await player.evaluate(() => window.__ssp.setDelay(0));
  if (enabled) await player.waitForFunction(() => window.__ssp.wl, null, { timeout: 8000 });
  return { player, recorder };
}

// Lift in der Szene ausloesen und warten, bis die Hantel oben ruht.
export async function lift(recorder, opts = {}, settleMs = 900) {
  const truth = await recorder.evaluate((o) => window.__ssp.control.lift(o), opts);
  await sleep(Math.max(0, truth.topAt - Date.now()) + settleMs);
  return truth;
}

export async function openReview(player) {
  if (await player.evaluate(() => window.__ssp.mode === 'review')) { await player.evaluate(() => window.__ssp.review.exitReview()); await sleep(1200); }
  await player.mouse.move(300, 200);
  await player.locator('[data-act="review"]').click();
  await sleep(250);
}
export const exitReview = (player) => player.evaluate(() => window.__ssp.review.exitReview());
export const phase = (player) => player.evaluate(() => window.__ssp.wl && window.__ssp.wl.phase);
export async function waitPhase(player, p, timeout = 30000) {
  try { await player.waitForFunction((want) => window.__ssp.wl && window.__ssp.wl.phase === want, p, { timeout }); } catch (e) {
    const d = await player.evaluate(() => { const w = window.__ssp.wl || {}; return { phase: w.phase, phases: (w.phases || []).slice(-6), notice: w.notice, fail: w.fail, lost: w.lostRatio, open: w.open, mode: window.__ssp.mode }; });
    throw new Error(`Phase «${p}» nicht erreicht: ${JSON.stringify(d)}`);
  }
}
export const toScreen = (player, nx, ny) => player.evaluate(([x, y]) => window.__ssp.wl.toScreen(x, y), [nx, ny]);

// Rueckblick oeffnen, «Hantelbahn» antippen, Scheibe per Tipp markieren und uebernehmen.
// `at`: Stelle der Scheibe im angehaltenen Bild (Anteil); ohne Angabe die Lage beim Anhalten.
export async function analyzeByTap(player, recorder, { at = null, wait = 'result' } = {}) {
  const pose = at || await recorder.evaluate(() => window.__ssp.control.pose());
  await openReview(player);
  await player.locator('[data-act="wl"]').click();
  await tapAndUse(player, pose, wait);
}
export async function tapAndUse(player, pose, wait = 'result') {
  await waitPhase(player, 'suggest');
  await player.waitForFunction(() => Array.isArray(window.__ssp.wl.suggestions), null, { timeout: 8000 });
  const p = await toScreen(player, pose.x, pose.y);
  await player.mouse.click(p.x + 3, p.y - 2);
  await waitPhase(player, 'adjust');
  await player.locator('[data-act="wl-use"]').click();
  if (wait) await waitPhase(player, wait);
}
export const result = (player) => player.evaluate(() => window.__ssp.wl.result);
export const until = (ms) => sleep(Math.max(0, ms - Date.now()));

// Bahnpunkte der Anzeige als Anteil im Bild und ihr Abstand zur wahren Bahn in Zentimetern.
export async function pathError(player, truth) {
  const r = await player.evaluate(() => { const w = window.__ssp.wl, a = w.toScreen(0, 0), b = w.toScreen(1, 1); return { pts: w.path().points, a, b }; });
  const pts = r.pts.map((p) => ({ x: (p.x - r.a.x) / (r.b.x - r.a.x), y: (p.y - r.a.y) / (r.b.y - r.a.y) }));
  const d = pts.map((p) => Math.min(...truth.path.map((q) => Math.hypot((p.x - q.x) * SCENE.w, (p.y - q.y) * SCENE.h))) / SCENE.pxPerM * 100);
  return { n: d.length, mean: d.reduce((a, b) => a + b, 0) / Math.max(1, d.length), max: Math.max(0, ...d), pts };
}
