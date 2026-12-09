// Bundled fonts load only when chosen, and never from the network.
import { expect, isRendered, test } from './fixtures.js';

async function setFont(worker, font) {
  await worker.evaluate((f) => chrome.storage.local.set({ settings: { font: f } }), font);
}

function fontRequests(page) {
  const urls = [];
  page.on('request', (r) => {
    if (r.url().includes('/fonts/')) urls.push(r.url());
  });
  return urls;
}

async function loadedFamilies(page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    // Force the faces in use to load, then report which bundled ones did.
    await Promise.all([...document.fonts].map((f) => f.load().catch(() => null)));
    return [...document.fonts]
      .filter((f) => f.status === 'loaded')
      .map((f) => f.family.replace(/"/g, ''));
  });
}

test('default system font makes no font request at all', async ({ context, server }) => {
  const page = await context.newPage();
  const requests = fontRequests(page);
  await page.goto(`${server.origin}/gfm.md`);
  await expect.poll(() => isRendered(page)).toBe(true);
  await page.waitForTimeout(300);
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => document.fonts.size)).toBe(0);
});

test('a chosen bundled font loads from the extension package', async ({
  context,
  server,
  worker,
}) => {
  await setFont(worker, 'inter');
  const page = await context.newPage();
  const requests = fontRequests(page);
  await page.goto(`${server.origin}/gfm.md`);
  await expect.poll(() => isRendered(page)).toBe(true);
  const families = await loadedFamilies(page);
  expect(families).toContain('Inter');
  expect(families).toContain('JetBrains Mono');
  expect(requests.length).toBeGreaterThan(0);
  // use_dynamic_url: the page asks for a per-session id (Chromium maps it to
  // the package internally, which shows up as a second request).
  const extensionId = new URL(worker.url()).host;
  for (const url of requests)
    expect(url).toMatch(/^chrome-extension:\/\/[\w-]+\/fonts\/[\w-]+\.woff2$/);
  expect(requests.some((url) => new URL(url).host !== extensionId)).toBe(true);
});

test('fonts also load on a CSP-sandboxed (S3-like) page', async ({ context, server, worker }) => {
  await setFont(worker, 'literata');
  const page = await context.newPage();
  await page.goto(`${server.origin}/bucket/gfm.md?X-Amz-Signature=x`);
  await expect.poll(() => isRendered(page)).toBe(true);
  const families = await loadedFamilies(page);
  expect(families).toContain('Literata');
  expect(families).toContain('JetBrains Mono');
});

test('fonts load in the settings preview', async ({ context, extensionId, worker }) => {
  await setFont(worker, 'atkinson');
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  expect(await loadedFamilies(page)).toContain('Atkinson Hyperlegible Next');
});

test('a web page cannot probe the fonts at their fixed extension URL', async ({
  context,
  server,
  worker,
}) => {
  const extensionId = new URL(worker.url()).host;
  const page = await context.newPage();
  await page.goto(`${server.origin}/html-page.md`);
  const probe = (url) =>
    page.evaluate(
      (u) =>
        new FontFace('probe', `url("${u}")`).load().then(
          () => true,
          () => false,
        ),
      url,
    );
  expect(await probe(`chrome-extension://${extensionId}/fonts/inter-normal.woff2`)).toBe(false);
});
