// Kodierte Bilder (H.264) zu einer MP4-Datei zusammensetzen.
import { Muxer, ArrayBufferTarget } from '../../vendor/mp4-muxer.mjs';

export function muxMp4(entries) {
  if (!entries.length) throw new Error('keine Bilder');
  // Nur Bilder mit derselben Kodierung wie das letzte (z. B. nach Kamerawechsel).
  const cfg = entries[entries.length - 1].config;
  let from = entries.length - 1;
  while (from > 0 && entries[from - 1].config === cfg) from--;
  while (from < entries.length && !entries[from].key) from++;
  const list = entries.slice(from);
  if (!list.length) throw new Error('kein Schlüsselbild');
  // Groesse des aufrecht gezeichneten Bildes, so wie es kodiert wurde.
  const width = list[0].width || cfg.codedWidth, height = list[0].height || cfg.codedHeight;
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width, height }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  list.forEach((e, i) => muxer.addVideoChunk(e.chunk, i === 0 ? { decoderConfig: cfg } : undefined));
  muxer.finalize();
  return {
    blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }),
    durationMs: Math.round(list[list.length - 1].t - list[0].t + 33),
    width, height, frames: list.length,
  };
}
