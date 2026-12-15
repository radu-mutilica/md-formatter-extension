// Release smoke test: loads an unpacked release zip exactly as a user would
// (no pre-granted sites) and checks it works. Runs only when MDF_RELEASE_DIR
// points at the extracted zip; the release workflow sets it.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect, test } from '@playwright/test';

const dir = process.env.MDF_RELEASE_DIR;

test.skip(!dir, 'set MDF_RELEASE_DIR to an extracted release zip');

test('the release zip carries its licences and no network code', async () => {
  const license = await readFile(path.join(dir, 'LICENSE.txt'), 'utf8');
  expect(license).toContain('MIT License');
  const notices = await readFile(path.join(dir, 'THIRD_PARTY_NOTICES.txt'), 'utf8');
  expect(notices).toContain('Copyright (c) 2011-2018, Christopher Jeffrey');
  expect(notices).toContain('Permission is hereby granted, free of charge');
  expect(notices).toContain('fonts/licenses/');
  const licences = await readdir(path.join(dir, 'fonts/licenses'));
  expect(licences.length).toBeGreaterThan(0);

  for (const file of ['content.js', 'background.js', 'options.js', 'viewer.js', 'popup.js']) {
    const source = await readFile(path.join(dir, file), 'utf8');
    expect(source, file).not.toMatch(
      /\b(fetch|XMLHttpRequest|WebSocket|WebTransport|EventSource|sendBeacon)\b/,
    );
  }
});

test('the release zip loads unpacked and renders a local file', async () => {
  const extension = path.resolve(dir);
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    const id = new URL(worker.url()).host;

    // A fresh install has access to local files only: no website.
    const granted = await worker.evaluate(async () => (await chrome.permissions.getAll()).origins);
    expect(granted.sort()).toEqual(['file:///*']);

    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`file://${path.resolve('test/fixtures/gfm.md')}`);
    await expect(page.locator('main.mdf-doc table')).toHaveCount(1);

    await page.goto(`chrome-extension://${id}/options.html`);
    await expect(page.locator('#sites-empty')).toBeVisible();
    await page.goto(`chrome-extension://${id}/viewer.html`);
    await expect(page.locator('#empty')).toBeVisible();
    await page.goto(`chrome-extension://${id}/popup.html`);
    await expect(page.locator('#message')).toHaveText(
      'Open a Markdown file (.md) to render it. More file types can be added in Settings.',
    );
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
