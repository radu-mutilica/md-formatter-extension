// The viewer page renders opened, dropped or pasted Markdown.
import path from 'node:path';
import { expect, test } from './fixtures.js';

test('opening a file renders it', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/viewer.html`);
  await expect(page.locator('#empty')).toBeVisible();
  await page.locator('#file').setInputFiles(path.resolve('test/fixtures/gfm.md'));
  await expect(page.locator('#doc h1')).toHaveText('md-formatter fixture');
  await expect(page.locator('#doc table')).toHaveCount(1);
  await expect(page).toHaveTitle('md-formatter fixture');
  // Remote images are never loaded in the viewer.
  await expect(page.locator('#doc a.mdf-img-blocked')).toHaveCount(1);
});

test('pasted hostile Markdown stays inert in the viewer', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/viewer.html`);
  await expect(page.locator('#paste-area')).toBeHidden();
  await page.getByRole('button', { name: 'Paste text' }).click();
  await expect(page.locator('#paste-area')).toBeVisible();
  await page
    .locator('#paste')
    .fill('# Pasted\n\n<img src=x onerror="window.__pwned=1">\n\n[x](javascript:window.__pwned=2)');
  await page.getByRole('button', { name: 'Render' }).click();
  await expect(page.locator('#doc h1')).toHaveText('Pasted');
  await expect(page.locator('#paste-area')).toBeHidden();
  await expect(page.locator('#doc img')).toHaveCount(0);
  await page.locator('#doc span.mdf-link-blocked').click();
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
});

test('the settings page links to the viewer', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.getByRole('link', { name: 'Open a file…' }).click();
  await expect(page).toHaveURL(/viewer\.html$/);
});

test('an oversized file is refused', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/viewer.html`);
  const big = { name: 'big.md', mimeType: 'text/markdown', buffer: Buffer.alloc(2_000_001, 'a') };
  await page.locator('#file').setInputFiles(big);
  await expect(page.locator('#error')).toContainText('big.md is too large');
  await expect(page.locator('#doc')).toBeHidden();

  const huge = { name: 'huge.md', mimeType: 'text/markdown', buffer: Buffer.alloc(4_000_001, 'a') };
  await page.locator('#file').setInputFiles(huge);
  await expect(page.locator('#error')).toContainText('huge.md is too large');
});

test('the same file can be reopened, and settings restyle without re-rendering', async ({
  context,
  extensionId,
  worker,
}) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/viewer.html`);
  const file = path.resolve('test/fixtures/gfm.md');
  await page.locator('#file').setInputFiles(file);
  await expect(page.locator('#doc h1')).toHaveText('md-formatter fixture');
  await expect(page.locator('#file')).toHaveValue('');

  await page.evaluate(() => {
    document.querySelector('#doc h1').dataset.marker = 'kept';
  });
  await worker.evaluate(() => chrome.storage.local.set({ settings: { theme: 'nord' } }));
  await expect(page.locator('html')).toHaveAttribute('data-mdf-theme', 'nord');
  await expect(page.locator('#doc h1')).toHaveAttribute('data-marker', 'kept');
  await expect(page).toHaveTitle('md-formatter fixture');

  await page.locator('#file').setInputFiles(file);
  await expect(page.locator('#doc h1')).not.toHaveAttribute('data-marker');
});

test('nesting too deep to render stays plain text with no page error', async ({
  context,
  extensionId,
}) => {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e));
  await page.goto(`chrome-extension://${extensionId}/viewer.html`);
  await page.getByRole('button', { name: 'Paste text' }).click();
  await page.locator('#paste').fill(`${'> '.repeat(3000)}deep`);
  await page.getByRole('button', { name: 'Render' }).click();
  await expect(page.locator('#doc > pre')).toContainText('deep');
  expect(errors).toEqual([]);
});
