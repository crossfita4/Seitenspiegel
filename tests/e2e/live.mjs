// Aufgabe 4: Kopplung und Live-Bild mit kuenstlicher Kamera.
import { setup, check, finish, sleep } from './helpers.mjs';
const Q = '?signal=local&cam=synthetic';

export async function pairUp(t, q = Q) {
  const player = await t.open('/' + q + '#/w');
  await player.waitForSelector('[data-view="pair"]');
  const code = await player.locator('.code').getAttribute('data-code');
  const joinUrl = await player.evaluate(() => window.__ssp.joinUrl);
  const t0 = Date.now();
  const recorder = await t.open(new URL(joinUrl).pathname + new URL(joinUrl).search + new URL(joinUrl).hash, { width: 390, height: 844 });
  return { player, recorder, code, t0 };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t = await setup();
  const { player, recorder, code, t0 } = await pairUp(t);
  await player.waitForFunction(() => window.__ssp.view === 'stage' && window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 15000 });
  const took = Date.now() - t0;
  check('Bild erscheint innerhalb von 5 Sekunden nach dem Scannen', took < 5000, `${took} ms`);
  check('Beide Geräte zeigen «Verbunden»', (await player.locator('.pill').textContent()) === 'Verbunden' && (await recorder.locator('.pill').textContent()) === 'Verbunden');
  check('Anzeige zeigt «LIVE»', (await player.locator('.badge').textContent()) === 'LIVE');
  check('Aufnahmegerät zeigt eigene Vorschau', await recorder.evaluate(() => window.__ssp.preview.videoWidth > 0));

  // Verzoegerung im Live-Modus messen: Blitz auf der Kamera, Zeit bis er drueben ankommt.
  await player.evaluate(() => window.__ssp.setDelay(0));
  await sleep(500);
  const lat = [];
  for (let i = 0; i < 3; i++) {
    await recorder.evaluate(() => window.__ssp.control.dark());
    await player.evaluate(() => window.__ssp.waitBright(false));
    await sleep(300);
    const wait = player.evaluate(() => window.__ssp.waitBright(true, 5000));
    const sent = await recorder.evaluate(() => window.__ssp.control.flash());
    lat.push((await wait) - sent);
  }
  check('Live-Verzug höchstens etwa eine halbe Sekunde', Math.max(...lat) <= 500, `${lat.join(', ')} ms`);

  // Bildschirmfuellend und unverzerrt, quer und hoch.
  const fit = async (label) => {
    const b = await player.evaluate(() => window.__ssp.box());
    const fills = Math.abs(b.w - b.sw) < 2 && Math.abs(b.h - b.sh) < 2;
    const style = await player.evaluate(() => getComputedStyle(window.__ssp.visible()).objectFit);
    check(`${label}: Bild füllt den Bildschirm ohne Verzerrung`, fills && style === 'contain', `${b.vw}x${b.vh} in ${b.sw}x${b.sh}, object-fit ${style}`);
    return b;
  };
  const land = await fit('Querformat');
  check('Querformat kommt als Querformat an', land.vw > land.vh, `${land.vw}x${land.vh}`);
  await recorder.locator('[data-act="switch"]').click();
  await player.waitForFunction(() => window.__ssp.video.videoHeight > window.__ssp.video.videoWidth, null, { timeout: 8000 });
  const port = await fit('Hochformat');
  check('Kamerawechsel funktioniert, Hochformat kommt als Hochformat an', port.vh > port.vw, `${port.vw}x${port.vh}`);
  check('Verbindung bleibt beim Kamerawechsel bestehen', (await player.evaluate(() => window.__ssp.state)) === 'verbunden');

  check('Es wird keine Tonspur übertragen', (await player.evaluate(() => window.__ssp.audioTracks())) === 0 && (await recorder.evaluate(() => window.__ssp.stream().getAudioTracks().length)) === 0);
  const sdpAudio = await recorder.evaluate(() => /m=audio/.test(window.__ssp.link.pc.localDescription.sdp));
  check('Verbindung enthält keinen Tonkanal', !sdpAudio);

  // Zweites Aufnahmegeraet wird abgelehnt.
  const second = await t.open('/' + Q + '#/a/' + code, { width: 390, height: 844 });
  await second.waitForSelector('[data-view="busy"]', { timeout: 10000 });
  check('Zweites Aufnahmegerät wird abgelehnt', /schon mit einem anderen Aufnahmegerät verbunden/.test(await second.locator('h2').textContent()));
  check('Erste Verbindung bleibt davon unberührt', (await player.evaluate(() => window.__ssp.state)) === 'verbunden');
  await second.close();

  // Code von Hand eintippen.
  const p2 = await t.open('/' + Q + '#/w');
  await p2.waitForSelector('[data-view="pair"]');
  const code2 = await p2.locator('.code').getAttribute('data-code');
  const r2 = await t.open('/' + Q + '#/a', { width: 390, height: 844 });
  await r2.locator('.code-input').fill('99x99');
  check('Eingabe nimmt nur vier Ziffern an', (await r2.locator('.code-input').inputValue()) === '9999');
  await r2.locator('.code-input').fill(code2);
  await r2.locator('[data-act="join"]').click();
  await p2.waitForFunction(() => window.__ssp.state === 'verbunden', null, { timeout: 15000 });
  check('Beitritt durch Eintippen des Kurzcodes funktioniert', true);
  await r2.close(); await p2.close();

  check('keine Fehler in der Konsole', t.logs.length === 0, t.logs.join(' | '));
  await t.close();

  // Echte Kamera-Schnittstelle des Browsers (Chrome-Testkamera) und verweigerte Kamera.
  const cam = await setup();
  const pc = await cam.open('/?signal=local#/w');
  await pc.waitForSelector('[data-view="pair"]');
  const c3 = await pc.locator('.code').getAttribute('data-code');
  await cam.open('/?signal=local#/a/' + c3, { width: 390, height: 844 });
  await pc.waitForFunction(() => window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 15000 });
  check('Kamera über die Browser-Schnittstelle (getUserMedia) funktioniert', true);
  await cam.close();

  const deny = await setup({ fakeCamera: false, extraArgs: ['--use-fake-device-for-media-stream', '--deny-permission-prompts'] });
  const pd = await deny.open('/?signal=local#/w');
  await pd.waitForSelector('[data-view="pair"]');
  const c4 = await pd.locator('.code').getAttribute('data-code');
  const rd = await deny.open('/?signal=local#/a/' + c4, { width: 390, height: 844 });
  await rd.waitForSelector('[data-view="camera-error"]', { timeout: 15000 });
  const msg = await rd.locator('.notice').textContent();
  check('Verweigerte Kamera: Meldung mit Hinweis und «Erneut versuchen»', /nicht erlaubt/.test(msg) && /Einstellungen/.test(msg) && (await rd.locator('[data-act="retry"]').count()) === 1, msg);
  check('Sitzung bleibt offen, solange keine Kamera läuft', (await pd.evaluate(() => window.__ssp.view)) === 'pair');
  await deny.close();
  finish();
}
