// Aufgabe 3: Bilder und Kamerazeiten aus dem eingefrorenen Rueckblick.
import { setup, check, finish, sleep } from './helpers.mjs';
import { pairUp } from './live.mjs';

for (const engine of ['auto', 'frames']) {
  const t = await setup();
  const q = '?signal=local&cam=synthetic' + (engine === 'frames' ? '&engine=frames' : '');
  const { player } = await pairUp(t, q);
  await player.waitForFunction(() => window.__ssp.view === 'stage' && window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 15000 });
  await player.bringToFront();
  await player.evaluate(() => window.__ssp.setDelay(0));
  await sleep(engine === 'frames' ? 9000 : 10500);
  await player.mouse.move(600, 300);
  await player.locator('[data-act="review"]').click();
  await sleep(300);
  const r = await player.evaluate(async () => {
    const { openFrames } = await import('./js/wl/frames.js');
    const reader = openFrames(window.__ssp.review);
    const t0 = performance.now(), all = [];
    for (let i = 0; i < reader.gops.length; i++) for (const f of await reader.readGop(i)) all.push({ t: f.t, mt: f.mt, w: f.w, h: f.h, n: f.gray.length, mean: f.gray.reduce((a, b) => a + b, 0) / f.gray.length });
    const ms = performance.now() - t0;
    const dm = all.slice(1).map((f, i) => f.mt - all[i].mt), dt = all.slice(1).map((f, i) => f.t - all[i].t);
    const st = window.__ssp.stats(), rs = window.__ssp.review.reviewState();
    return { count: all.length, total: reader.total, gops: reader.gops.length, queued: st.queued, kind: st.kind, ascending: dt.every((d) => d > 0), unique: new Set(all.map((f) => f.t)).size === all.length,
      w: all[0].w, h: all[0].h, sizeOk: all.every((f) => f.n === f.w * f.h && f.w === all[0].w), meanDm: dm.reduce((a, b) => a + b, 0) / dm.length, minDm: Math.min(...dm), maxDm: Math.max(...dm),
      span: all[all.length - 1].t - all[0].t, reviewSpan: rs.end - rs.start, ms, gray: all[0].mean, vw: window.__ssp.video.videoWidth, vh: window.__ssp.video.videoHeight };
  });
  const label = engine === 'frames' ? 'Ersatzverfahren' : 'WebCodecs';
  check(`${label}: Verfahren aktiv`, r.kind === (engine === 'frames' ? 'frames' : 'webcodecs'), r.kind);
  check(`${label}: alle Bilder genau einmal, in aufsteigender Zeit`, r.count === r.total && r.ascending && r.unique && r.count >= r.queued - 31 && r.count <= r.queued, `${r.count} von ${r.queued} gespeicherten, ${r.gops} Abschnitte`);
  check(`${label}: deckt den Rückblick ab`, r.reviewSpan - r.span < 1100 && r.span > 7000, `${Math.round(r.span)} von ${Math.round(r.reviewSpan)} ms`);
  check(`${label}: Analysegrösse mit richtigem Seitenverhältnis`, r.sizeOk && Math.max(r.w, r.h) === 640 && Math.abs(r.w / r.h - r.vw / r.vh) < 0.02, `${r.w}x${r.h} aus ${r.vw}x${r.vh}`);
  if (engine === 'auto') check(`${label}: Bildabstände der Kamerazeit im Mittel 33 ms ± 3 ms`, Math.abs(r.meanDm - 33.3) <= 3 && r.minDm > 5, `Mittel ${r.meanDm.toFixed(1)} ms, ${r.minDm.toFixed(1)} bis ${r.maxDm.toFixed(1)} ms`);
  else check(`${label}: rund 12 Bilder pro Sekunde`, r.meanDm > 60 && r.meanDm < 110, `Mittel ${r.meanDm.toFixed(1)} ms`);
  check(`${label}: Graustufen plausibel`, r.gray > 5 && r.gray < 250, r.gray.toFixed(1));
  check(`${label}: Lesen dauert kürzer als der Rückblick`, r.ms < r.span, `${Math.round(r.ms)} ms für ${Math.round(r.span)} ms Bild`);
  // Anzeige des Rueckblicks funktioniert danach unveraendert.
  const a = await player.evaluate(() => { const s = window.__ssp.review.reviewState(); window.__ssp.review.seekTo(s.start + (s.end - s.start) / 2); return window.__ssp.review.reviewState().pos; });
  await player.locator('[data-act="next"]').click();
  await player.locator('[data-act="next"]').click();
  const b = await player.evaluate(() => window.__ssp.review.reviewState().pos);
  check(`${label}: Einzelbild im Rückblick funktioniert nach dem Lesen`, b > a && b - a < 400, `${(b - a).toFixed(0)} ms`);
  check(`${label}: Lesen ausserhalb des Rückblicks wird abgelehnt`, await player.evaluate(async () => { window.__ssp.review.exitReview(); try { window.__ssp.review.frames({}); return false; } catch (_) { return true; } }));
  check(`${label}: keine Fehler in der Konsole`, t.logs.length === 0, t.logs.join(' | '));
  await t.close();
}
finish();
