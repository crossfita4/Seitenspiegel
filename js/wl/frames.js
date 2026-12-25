// Bilder des Rueckblicks fuer die Analyse: Graustufen in Analysegroesse.
import { toGray } from './circle.js';

export const ANALYSIS_SIDE = 640; // laengste Bildseite in Pixeln

export function openFrames(delay, { maxSide = ANALYSIS_SIDE } = {}) {
  const reader = delay.frames({ maxSide, convert: (img) => toGray(img.data, img.width, img.height) });
  return {
    gops: reader.gops,
    total: reader.total,
    // Liefert [{ t, mt, gray, w, h }] in aufsteigender Zeit.
    async readGop(i) { return (await reader.readGop(i)).map(({ t, mt, w, h, image }) => ({ t, mt, w, h, gray: image })); },
    close: () => reader.close(),
  };
}
