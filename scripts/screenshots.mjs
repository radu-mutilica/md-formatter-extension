// Manual smoke test: loads the built extension (dist-e2e) into Chromium,
// renders the GFM fixture in several themes and widths, and saves screenshots.
// Usage: npm run build:e2e && node scripts/screenshots.mjs [outdir]
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { startServer } from '../test/e2e/server.mjs';

const outdir = path.resolve(process.argv[2] ?? 'screenshots');
const ext = path.resolve('dist-e2e');
const SHOTS = [
  { name: 'github-light-1280', theme: 'github-light', width: 1280 },
  { name: 'dracula-1280', theme: 'dracula', width: 1280 },
  { name: 'solarized-light-1280', theme: 'solarized-light', width: 1280, font: 'literata' },
  { name: 'nord-ultrawide-3440', theme: 'nord', width: 3440 },
  { name: 'monokai-ultrawide-narrow-3440', theme: 'monokai', width: 3440, measure: 60 },
  { name: 'one-dark-full-width-1920', theme: 'one-dark', width: 1920, fullWidth: true },
];

await mkdir(outdir, { recursive: true });
const server = await startServer();
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
try {
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  const id = new URL(worker.url()).host;
  await new Promise((r) => setTimeout(r, 1000));
  const page = await context.newPage();
  for (const shot of SHOTS) {
    await worker.evaluate(
      (s) =>
        chrome.storage.local.set({
          settings: {
            theme: s.theme,
            font: s.font ?? 'system',
            measure: s.measure ?? 80,
            fullWidth: !!s.fullWidth,
          },
        }),
      shot,
    );
    await page.setViewportSize({ width: shot.width, height: 1100 });
    await page.goto(`${server.origin}/bucket/gfm.md?X-Amz-Signature=demo`);
    await page.waitForSelector('main.mdf-doc');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(outdir, `${shot.name}.png`) });
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto(`chrome-extension://${id}/options.html`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outdir, 'settings-page.png'), fullPage: true });
  console.log(`screenshots in ${outdir}`);
} finally {
  await context.close();
  await server.close();
}
