// Verfolgt die Hantelscheibe in einer Videodatei mit denselben Funktionen wie die App.
// Gedacht zum Pruefen an echten Aufnahmen (braucht ffmpeg und ffprobe).
//   node tests/tools/track-video.mjs lift.mov [--tap x,y] [--every n] [--green export.mov] [--csv out.csv]
//   --tap     Tipp auf die Scheibe im ersten Bild, in Pixeln des Videos; ohne Angabe gilt der beste Vorschlag
//   --every   nur jedes n-te Bild verwenden (Zeitlupe auf normales Tempo bringen)
//   --green   zweites Video mit gruen eingezeichneter Bahn; meldet den Abstand der eigenen Bahn dazu
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fitCircleAt, suggestCircles } from '../../js/wl/circle.js';
import { createTracker, bridgeGaps, lostRatio } from '../../js/wl/tracker.js';

const args = process.argv.slice(2), file = args[0];
const opt = (name) => { const i = args.indexOf('--' + name); return i < 0 ? null : args[i + 1]; };
if (!file) { console.error('Aufruf: node tests/tools/track-video.mjs video [--tap x,y] [--every n] [--green video] [--csv datei]'); process.exit(2); }

const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,avg_frame_rate:stream_side_data=rotation', '-of', 'json', file]).toString()).streams[0];
let W = info.width, H = info.height;
const rot = Math.abs(Number(info.side_data_list?.[0]?.rotation || 0));
if (rot === 90 || rot === 270) [W, H] = [H, W];
const k = 640 / Math.max(W, H), aw = Math.round((W * k) / 2) * 2, ah = Math.round((H * k) / 2) * 2;
const [fn, fd] = info.avg_frame_rate.split('/').map(Number), fps = fn / (fd || 1);
const every = Number(opt('every') || 1);

async function* frames(path, pix, bytes, step = 1) {
  const ff = spawn('ffmpeg', ['-v', 'error', '-i', path, '-vf', `scale=${aw}:${ah}`, '-pix_fmt', pix, '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
  let buf = Buffer.alloc(0), n = 0;
  for await (const chunk of ff.stdout) {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    while (buf.length >= bytes) {
      if (n % step === 0) yield { n, data: new Uint8Array(buf.subarray(0, bytes)) };
      buf = buf.subarray(bytes); n++;
    }
  }
}

const t0 = Date.now();
let tracker = null, mark = null; const samples = [];
for await (const f of frames(file, 'gray', aw * ah, every)) {
  if (!tracker) {
    const sugg = suggestCircles(f.data, aw, ah);
    console.log(`Bild ${W}x${H}, ${fps.toFixed(2)} Bilder/s, Analysegrösse ${aw}x${ah}`);
    console.log('Vorschläge (Videopixel x, y, r, Stärke):', sugg.map((c) => `${(c.x / k).toFixed(0)},${(c.y / k).toFixed(0)},${(c.r / k).toFixed(0)},${c.score.toFixed(3)}`).join(' | ') || 'keine');
    const tap = opt('tap');
    mark = tap ? fitCircleAt(f.data, aw, ah, Number(tap.split(',')[0]) * k, Number(tap.split(',')[1]) * k) : sugg[0];
    if (!mark) { console.error('Keine Scheibe gefunden. Bitte --tap x,y angeben.'); process.exit(1); }
    console.log(`Markierung: Mitte ${(mark.x / k).toFixed(1)},${(mark.y / k).toFixed(1)}  Radius ${(mark.r / k).toFixed(1)}  Stärke ${mark.score.toFixed(3)}`);
    tracker = createTracker(mark);
    samples.push({ t: 0, x: mark.x, y: mark.y, r: mark.r, score: mark.score, ok: true });
    continue;
  }
  const s = tracker.step(f.data, aw, ah);
  samples.push({ t: (f.n * 1000) / fps, ...s });
}
const ms = (Date.now() - t0) / samples.length;
const raw = lostRatio(samples);
bridgeGaps(samples);
const ok = samples.filter((s) => s.ok), sc = ok.map((s) => s.score).filter((v) => v != null).sort((a, b) => a - b);
console.log(`${samples.length} Bilder, verfolgt ${(100 * (1 - raw)).toFixed(1)} % (nach Überbrücken ${(100 * (1 - lostRatio(samples))).toFixed(1)} %), ${ms.toFixed(1)} ms je Bild inkl. Dekodieren`);
console.log(`Stärke kleinste/mittlere ${sc[0].toFixed(3)}/${sc[sc.length >> 1].toFixed(3)}; Höhe y ${(Math.min(...ok.map((s) => s.y)) / k).toFixed(0)}..${(Math.max(...ok.map((s) => s.y)) / k).toFixed(0)}, x ${(Math.min(...ok.map((s) => s.x)) / k).toFixed(0)}..${(Math.max(...ok.map((s) => s.x)) / k).toFixed(0)}`);
if (opt('csv')) writeFileSync(opt('csv'), 't_ms,x,y,ok\n' + samples.map((s) => `${s.t.toFixed(1)},${s.ok ? (s.x / k).toFixed(2) : ''},${s.ok ? (s.y / k).toFixed(2) : ''},${s.ok ? 1 : 0}`).join('\n'));

if (opt('green')) {
  const mask = new Uint8Array(aw * ah);
  for await (const f of frames(opt('green'), 'rgb24', aw * ah * 3, 3)) {
    for (let i = 0, j = 0; i < mask.length; i++, j += 3) if (f.data[j + 1] > 170 && f.data[j] < 150 && f.data[j + 2] < 150) mask[i] = 1;
  }
  const d = [];
  for (const s of ok) {
    let bestD = Infinity; const x0 = Math.round(s.x), y0 = Math.round(s.y);
    for (let y = Math.max(0, y0 - 20); y <= Math.min(ah - 1, y0 + 20); y++) for (let x = Math.max(0, x0 - 20); x <= Math.min(aw - 1, x0 + 20); x++) if (mask[y * aw + x]) bestD = Math.min(bestD, Math.hypot(x - s.x, y - s.y));
    d.push(Math.min(bestD, 20) / k);
  }
  d.sort((a, b) => a - b);
  console.log(`Abstand zur grünen Bahn (Videopixel): Mittel ${(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1)}, 95 % unter ${d[Math.floor(d.length * 0.95)].toFixed(1)}, grösster ${d[d.length - 1].toFixed(1)}; Scheibendurchmesser ${(2 * mark.r / k).toFixed(0)}`);
}
