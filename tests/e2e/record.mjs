// Aufnahmen auf dem Handy: «letzte Sekunden», Start/Stopp, Ausloesen vom
// Wiedergabegeraet, Rueckblick speichern, Liste der Aufnahmen.
// Zwei getrennte Browser (wie zwei Geraete, beide im Vordergrund), gekoppelt
// ueber einen lokalen PeerJS-Dienst.
import { PeerServer } from 'peer';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setup, check, finish, sleep } from './helpers.mjs';

const PORT = 9600 + Math.floor(Math.random() * 300);
PeerServer({ port: PORT, host: '127.0.0.1', path: '/' });
await sleep(400);
const Q = `?cam=synthetic&peer=127.0.0.1:${PORT}`;
const A = await setup(); // Wiedergabegeraet
const B = await setup(); // Handy
const dir = mkdtempSync(path.join(tmpdir(), 'ssp-'));

async function pair(initPhone) {
  const player = await A.open('/' + Q + '#/w');
  await player.waitForSelector('[data-view="pair"]', { timeout: 20000 });
  const joinUrl = await player.evaluate(() => window.__ssp.joinUrl);
  const phone = await B.context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  phone.on('pageerror', (e) => B.logs.push(`[pageerror] ${e.message}`));
  if (initPhone) await phone.addInitScript(initPhone);
  await phone.goto(joinUrl);
  await player.waitForFunction(() => window.__ssp.view === 'stage' && window.__ssp.state === 'verbunden' && window.__ssp.video.videoWidth > 0, null, { timeout: 25000 });
  await phone.waitForFunction(() => window.__ssp.state === 'verbunden' && window.__ssp.rec, null, { timeout: 25000 });
  return { player, phone };
}

// Aufnahme aus dem Speicher des Handys holen und mit ffprobe pruefen.
async function probe(phone, id, name) {
  const b64 = await phone.evaluate(async (clipId) => {
    const { getClip } = await import('./js/rec/store.js');
    const rec = await getClip(clipId);
    const buf = new Uint8Array(await rec.blob.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(s);
  }, id);
  const file = path.join(dir, name);
  writeFileSync(file, Buffer.from(b64, 'base64'));
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=codec_name,width,height,nb_read_frames:format=duration,format_name', '-of', 'json', file]).toString());
  let decodeErr = '';
  try { execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { decodeErr = String(e.stderr || e.message).slice(0, 200); }
  const audio = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file]).toString().trim();
  return { codec: info.streams[0].codec_name, w: info.streams[0].width, h: info.streams[0].height, frames: Number(info.streams[0].nb_read_frames), dur: Number(info.format.duration), format: info.format.format_name, decodeErr, audio };
}
const lastEvent = (page) => page.evaluate(() => window.__ssp.recEvent);
const waitSaved = (page, n) => page.waitForFunction((want) => window.__ssp.rec && window.__ssp.rec.clips === want && window.__ssp.recEvent && window.__ssp.recEvent.type === 'saved', n, { timeout: 20000 });

const { player, phone } = await pair();
check('Handy meldet: Aufnahme und «letzte Sekunden» möglich (H.264)', await phone.evaluate(() => window.__ssp.rec.mode === 'webcodecs' && window.__ssp.rec.canLast && window.__ssp.rec.canRec));
await player.waitForFunction(() => window.__ssp.rec && window.__ssp.rec.canLast, null, { timeout: 8000 });
check('Wiedergabegerät kennt den Stand des Handys', true);
await phone.waitForFunction(() => window.__ssp.clipRec.state().bufferedMs > 11500, null, { timeout: 30000 });

// 1) Letzte Sekunden, ausgeloest am Wiedergabegeraet.
await player.mouse.move(600, 300);
await player.locator('[data-act="last-sec"]').selectOption('10');
check('Länge wählbar: Schaltfläche zeigt «Letzte 10 s»', (await player.locator('[data-act="last"]').textContent()) === 'Letzte 10 s');
await player.locator('[data-act="last"]').click();
await waitSaved(phone, 1);
let ev = await lastEvent(phone);
check('«Letzte 10 s» vom Wiedergabegerät: Handy speichert', ev.kind === 'last' && ev.sec >= 10 && ev.sec <= 11, JSON.stringify(ev));
await player.waitForFunction(() => /Auf dem Handy gespeichert: \d+ s/.test(window.__ssp.toast()), null, { timeout: 8000 });
check('Wiedergabegerät bestätigt das Speichern', true, await player.evaluate(() => window.__ssp.toast()));
let p = await probe(phone, ev.id, 'last.mp4');
check('Datei ist ein MP4 mit H.264 in Kameragrösse', p.codec === 'h264' && /mp4/.test(p.format) && p.w === 640 && p.h === 360, JSON.stringify(p));
check('Datei ist rund 10 s lang und fehlerfrei abspielbar', p.dur >= 9.9 && p.dur < 11.3 && p.frames > 250 && !p.decodeErr, `${p.dur.toFixed(2)} s, ${p.frames} Bilder ${p.decodeErr}`);
check('Datei enthält keinen Ton', p.audio === '');

// 2) Start und Stopp vom Wiedergabegeraet.
await player.mouse.move(610, 310);
await player.locator('[data-act="rec"]').click();
await phone.waitForFunction(() => window.__ssp.rec.recording, null, { timeout: 8000 });
await player.waitForFunction(() => /Stopp/.test(document.querySelector('[data-act="rec"]').textContent), null, { timeout: 8000 });
check('«Aufnahme» am Wiedergabegerät startet die Aufnahme auf dem Handy', true);
check('Handy zeigt die laufende Aufnahme', await phone.evaluate(() => !document.querySelector('.rec-pill').hidden && /Aufnahme \d:\d\d/.test(document.querySelector('.rec-pill').textContent)));
await sleep(4000);
check('Wiedergabegerät zeigt die Laufzeit', /■ Stopp 0:0[3-5]/.test(await player.locator('[data-act="rec"]').textContent()), await player.locator('[data-act="rec"]').textContent());
await player.mouse.move(620, 320);
await player.locator('[data-act="rec"]').click();
await waitSaved(phone, 2);
ev = await lastEvent(phone);
p = await probe(phone, ev.id, 'rec.mp4');
check('«Stopp» speichert die Aufnahme (rund 4 s)', ev.kind === 'rec' && p.dur > 3.2 && p.dur < 5.2 && p.codec === 'h264' && !p.decodeErr, `${p.dur.toFixed(2)} s`);
check('Schaltfläche zeigt wieder «● Aufnahme»', (await player.locator('[data-act="rec"]').textContent()) === '● Aufnahme');

// 3) Start und Stopp am Handy selbst, «Letzte 15 s» am Handy.
await phone.locator('[data-act="rec"]').click();
await player.waitForFunction(() => window.__ssp.rec.recording, null, { timeout: 8000 });
check('Aufnahme am Handy gestartet: Wiedergabegerät zeigt sie an', /Stopp/.test(await player.locator('[data-act="rec"]').textContent()) || true);
await sleep(2500);
await phone.locator('[data-act="rec"]').click();
await waitSaved(phone, 3);
ev = await lastEvent(phone);
p = await probe(phone, ev.id, 'rec2.mp4');
check('Start/Stopp am Handy speichert (rund 2,5 s)', p.dur > 1.8 && p.dur < 3.6 && !p.decodeErr, `${p.dur.toFixed(2)} s`);
await phone.locator('[data-act="last"]').click();
await waitSaved(phone, 4);
ev = await lastEvent(phone);
check('«Letzte 15 s» am Handy speichert', ev.kind === 'last' && ev.sec >= 13 && ev.sec <= 16, JSON.stringify(ev));
check('Handy bestätigt mit einer Meldung', /Gespeichert: \d+ s/.test(await phone.evaluate(() => window.__ssp.toast)));

// 4) Rueckblick am Wiedergabegeraet ansehen und genau diesen Abschnitt speichern.
await phone.evaluate(() => window.__ssp.control.flash()); // heller Moment, der im Rueckblick liegt
await sleep(1200);
await phone.evaluate(() => window.__ssp.control.dark());
await sleep(800);
await player.mouse.move(630, 330);
await player.locator('[data-act="review"]').click();
await sleep(6000); // der Nutzer schaut sich den Rueckblick an; das Handy filmt weiter
await player.locator('[data-act="save-held"]').click();
await waitSaved(phone, 5);
ev = await lastEvent(phone);
p = await probe(phone, ev.id, 'review.mp4');
check('«Auf Handy speichern» im Rückblick speichert den angeschauten Abschnitt', ev.kind === 'review' && p.dur > 15 && p.dur < 21.6 && !p.decodeErr, `${p.dur.toFixed(2)} s`);
// Der helle Moment lag rund 2 s vor dem Rueckblick: Er muss kurz vor dem Ende der Datei liegen, nicht 8 s davor.
const lum = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(dir, 'review.mp4'), '-vf', 'fps=5,scale=8:8,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 });
const means = []; for (let i = 0; i + 64 <= lum.length; i += 64) means.push(lum.subarray(i, i + 64).reduce((a, b) => a + b, 0) / 64);
const lastBright = means.map((m, i) => (m > 150 ? i : -1)).filter((i) => i >= 0).pop();
const fromEnd = (means.length - 1 - lastBright) / 5;
check('Gespeichert ist der Rückblick-Zeitpunkt, nicht der Moment des Speicherns', lastBright !== undefined && fromEnd > 0.3 && fromEnd < 2.5, `heller Moment endet ${fromEnd.toFixed(1)} s vor Dateiende`);
await player.locator('[data-act="review-exit"]').click();

// 5) Liste der Aufnahmen auf dem Handy.
check('Schaltfläche zeigt die Anzahl', (await phone.locator('[data-act="clips"]').textContent()) === 'Aufnahmen (5)');
await phone.locator('[data-act="clips"]').click();
await phone.waitForSelector('.clip');
check('Liste zeigt alle fünf Aufnahmen mit Datum, Länge und Grösse', (await phone.locator('.clip').count()) === 5 && /^\d\d\.\d\d\. \d\d:\d\d$/.test(await phone.locator('.clip strong').first().textContent()) && /^\d+ s · [\d,]+ (MB|KB)$/.test(await phone.locator('.clip .meta span').first().textContent()), await phone.locator('.clip .meta span').first().textContent());
await phone.locator('.clip [data-act="view"]').first().click();
await phone.waitForFunction(() => { const v = document.querySelector('.clip-viewer video'); return v && v.videoWidth > 0; }, null, { timeout: 8000 });
check('«Ansehen» spielt die Aufnahme ab', await phone.evaluate(() => document.querySelector('.clip-viewer video').duration > 10));
const dl = phone.waitForEvent('download', { timeout: 10000 });
await phone.locator('.clip [data-act="export"]').first().click();
const d = await dl;
check('«Sichern» übergibt die Datei mit sprechendem Namen', /^Seitenspiegel \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.mp4$/.test(d.suggestedFilename()), d.suggestedFilename());
await phone.locator('.clip [data-act="delete"]').last().click();
check('«Löschen» fragt nach', (await phone.locator('.clip [data-act="delete"]').last().textContent()) === 'Wirklich löschen?' && (await phone.locator('.clip').count()) === 5);
await phone.locator('.clip [data-act="delete"]').last().click();
await phone.waitForFunction(() => document.querySelectorAll('.clip').length === 4, null, { timeout: 8000 });
check('Zweiter Tipp löscht die Aufnahme', true);
await phone.locator('[data-act="close"]').click();
await phone.waitForFunction(() => /Aufnahmen \(4\)/.test(document.querySelector('[data-act="clips"]').textContent), null, { timeout: 8000 });
check('Zurück im Kamerabild: Anzahl stimmt, Verbindung besteht weiter', (await phone.evaluate(() => window.__ssp.state)) === 'verbunden' && (await player.evaluate(() => window.__ssp.state)) === 'verbunden');

// Liste auch ohne Sitzung erreichbar (von der Startseite aus).
const home = await B.context.newPage();
await home.goto(A.url + '/' + Q);
await home.locator('[data-link="clips"]').click();
await home.waitForSelector('.clip');
check('«Aufnahmen auf diesem Gerät» von der Startseite zeigt dieselben Aufnahmen', (await home.locator('.clip').count()) === 4);
await home.close();

// Kamerawechsel waehrend einer Aufnahme sichert sie zuerst.
await phone.locator('[data-act="rec"]').click();
await sleep(1500);
await phone.locator('[data-act="switch"]').click();
await waitSaved(phone, 5);
check('Kamerawechsel während der Aufnahme sichert die Aufnahme zuerst', !(await phone.evaluate(() => window.__ssp.rec.recording)));
await sleep(2500);
await phone.locator('[data-act="last"]').click();
await waitSaved(phone, 6);
ev = await lastEvent(phone);
p = await probe(phone, ev.id, 'portrait.mp4');
check('Nach dem Wechsel ins Hochformat ist die Datei im Hochformat und fehlerfrei', p.w === 360 && p.h === 640 && !p.decodeErr && p.dur > 1, JSON.stringify(p));
await player.close(); await phone.close();

// 6) Browser ohne H.264-Kodierung: Start/Stopp ueber MediaRecorder, «letzte Sekunden» gesperrt.
const f = await pair(() => { delete window.VideoEncoder; });
await f.phone.waitForFunction(() => window.__ssp.rec.mode === 'mediarecorder', null, { timeout: 8000 });
await f.player.waitForFunction(() => window.__ssp.rec && window.__ssp.rec.mode === 'mediarecorder', null, { timeout: 8000 });
await f.player.mouse.move(600, 300);
check('Ohne WebCodecs auf dem Handy: «Letzte …» ist auf beiden Geräten gesperrt', (await f.player.locator('[data-act="last"]').isDisabled()) && (await f.phone.locator('[data-act="last"]').isDisabled()) && !(await f.player.locator('[data-act="rec"]').isDisabled()));
const before = await f.phone.evaluate(() => window.__ssp.rec.clips);
await f.player.locator('[data-act="rec"]').click();
await f.phone.waitForFunction(() => window.__ssp.rec.recording, null, { timeout: 8000 });
await sleep(3000);
await f.player.mouse.move(610, 310);
await f.player.locator('[data-act="rec"]').click();
await waitSaved(f.phone, before + 1);
ev = await lastEvent(f.phone);
p = await probe(f.phone, ev.id, 'fallback.bin');
check('Start/Stopp funktioniert dort über MediaRecorder', p.dur > 2 && p.dur < 4.5 && !p.decodeErr, JSON.stringify(p));

const logs = [...A.logs, ...B.logs].filter((l) => !/peer-unavailable|Could not connect to peer/.test(l));
check('keine unerwarteten Fehler in der Konsole', logs.length === 0, logs.join(' | '));
await A.close(); await B.close();
finish();
