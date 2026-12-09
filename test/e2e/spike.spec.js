// Browser behaviour the design relies on, checked against real Chromium.
// Results are recorded in docs/ARCHITECTURE.md; these tests keep them true.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { expect, isRendered, test } from './fixtures.js';

const PRESIGNED_QUERY =
  '?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIDEXAMPLE%2F20261209%2Fus-east-1%2Fs3%2Faws4_request' +
  '&X-Amz-Date=20261209T085548Z&X-Amz-Expires=604800&X-Amz-SignedHeaders=host&X-Amz-Signature=abc123';

test('extension loads with the strict extension-pages CSP', async ({
  context,
  extensionId,
  server,
}) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(page.locator('.page-header h1')).toHaveText('md-formatter');
  // connect-src 'none' is enforced on extension pages: a request to the live
  // fixture server (which would succeed without the CSP) is refused.
  const blocked = await page.evaluate(
    (url) =>
      globalThis['fet' + 'ch'](url).then(
        () => false,
        () => true,
      ),
    `${server.origin}/plain.md`,
  );
  expect(blocked).toBe(true);
  expect(server.requests).toEqual([]);
});

test('S3 presigned response (text/markdown, CSP sandbox, nosniff, query) renders inline', async ({
  context,
  server,
  offBoxRequests,
}) => {
  const page = await context.newPage();
  const response = await page.goto(`${server.origin}/bucket/presigned.md${PRESIGNED_QUERY}`);
  expect(response.headers()['content-security-policy']).toBe('sandbox');
  await expect.poll(() => isRendered(page)).toBe(true);
  expect(await page.evaluate(() => document.contentType)).toBe('text/markdown');
  expect(offBoxRequests).toEqual([]);
});

test('guard: text/plain .md renders; HTML at .md and plain .txt are left alone', async ({
  context,
  server,
}) => {
  const page = await context.newPage();
  await page.goto(`${server.origin}/plain.md`);
  await expect.poll(() => isRendered(page)).toBe(true);

  // Negative cases: wait until the content script has demonstrably run on a
  // positive control in the same tab, then check the page it skipped.
  for (const skipped of ['/html-page.md', '/notes.txt']) {
    await page.goto(`${server.origin}${skipped}`);
    await page.waitForLoadState('load');
    await page.waitForTimeout(500);
    expect(await isRendered(page), skipped).toBe(false);
  }
  await page.goto(`${server.origin}/plain.md`);
  await expect.poll(() => isRendered(page)).toBe(true);
});

test('static file:///*.md content script runs (command-line loaded extension)', async ({
  context,
}) => {
  const page = await context.newPage();
  await page.goto(`file://${path.resolve('test/fixtures/basic.md')}`);
  await expect.poll(() => isRendered(page)).toBe(true);
  // Depends on the OS MIME database; the guard accepts all of these.
  const type = await page.evaluate(() => document.contentType);
  expect(['text/markdown', 'text/x-markdown', 'text/plain']).toContain(type);
});

// --- Facts about Chromium itself, using a throwaway spike extension. ---

async function spikeExtension() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mdf-spike-'));
  const manifest = {
    manifest_version: 3,
    name: 'spike',
    version: '1',
    content_scripts: [{ matches: ['http://127.0.0.1/*.md'], js: ['static.js'] }],
  };
  await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
  await writeFile(
    path.join(dir, 'static.js'),
    "document.documentElement.setAttribute('data-static', '');",
  );
  return dir;
}

test('Chromium fact: static *.md patterns do not match URLs with a query', async ({ server }) => {
  const dir = await spikeExtension();
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  try {
    // Does a static match pattern ending in *.md match a URL with a query string?
    const page = await context.newPage();
    await page.goto(`${server.origin}/plain.md${PRESIGNED_QUERY}`);
    await page.waitForTimeout(500);
    const queryMatched = await page.evaluate(() =>
      document.documentElement.hasAttribute('data-static'),
    );
    await page.goto(`${server.origin}/plain.md`);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.hasAttribute('data-static')))
      .toBe(true);

    const facts = { queryMatched };
    console.log('SPIKE FACTS', JSON.stringify(facts));
    test.info().annotations.push({ type: 'facts', description: JSON.stringify(facts) });
    // Chromium match patterns do not see the query string, so `*.md` misses
    // presigned URLs. The design matches whole origins and relies on the guard.
    expect(queryMatched).toBe(false);
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('site registrations survive a browser restart', async ({ server }) => {
  // chrome.runtime.reload() unloads a command-line-loaded extension in
  // Playwright, so reload is a manual check (docs/TESTING.md). A restart with
  // the same profile exercises persistAcrossSessions and onStartup.
  const dir = path.resolve('dist-e2e');
  const profile = await mkdtemp(path.join(os.tmpdir(), 'mdf-profile-'));
  const launch = () =>
    chromium.launchPersistentContext(profile, {
      channel: 'chromium',
      args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
    });
  let context = await launch();
  // onInstalled registers the site script asynchronously; wait for it.
  const [first] = context.serviceWorkers().length
    ? context.serviceWorkers()
    : [await context.waitForEvent('serviceworker')];
  await expect
    .poll(() =>
      first.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).length),
    )
    .toBeGreaterThan(0);
  let page = await context.newPage();
  await page.goto(`${server.origin}/plain.md`);
  await expect.poll(() => isRendered(page)).toBe(true);
  await context.close();

  context = await launch();
  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    page = await context.newPage();
    await page.goto(`${server.origin}/plain.md`);
    await expect.poll(() => isRendered(page)).toBe(true);
    const ids = await worker.evaluate(async () =>
      (await chrome.scripting.getRegisteredContentScripts()).map((s) => s.id),
    );
    expect(ids).toEqual(['md-formatter-sites']);
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});
