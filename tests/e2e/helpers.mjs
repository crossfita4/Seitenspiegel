import { chromium } from 'playwright-core';
import { startServer } from '../serve.mjs';

export const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

export async function setup({ fakeCamera = true, extraArgs = [] } = {}) {
  const { server, url } = await startServer(0);
  // Beide Fenster sollen wie zwei eigene Geraete im Vordergrund laufen (keine Drosselung im Hintergrund).
  const args = ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', ...extraArgs];
  if (fakeCamera) args.push('--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream');
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const logs = [];
  const open = async (path, viewport) => {
    const page = await context.newPage();
    if (viewport) await page.setViewportSize(viewport);
    page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console] ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
    await page.goto(/^https?:/.test(path) ? path : url + path);
    return page;
  };
  const close = async () => { await browser.close(); server.close(); };
  return { url, browser, context, open, close, logs };
}

let failures = 0;
export function check(name, ok, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}
export function finish() {
  console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : '\nAlle Prüfungen bestanden');
  process.exit(failures ? 1 : 0);
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
