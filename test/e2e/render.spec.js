// Real rendering in Chromium.
import { expect, isRendered, test } from './fixtures.js';

const PRESIGNED = '?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc123';

test('renders GFM from an S3 presigned URL', async ({ context, server }) => {
  const page = await context.newPage();
  await page.goto(`${server.origin}/bucket/gfm.md${PRESIGNED}`);
  await expect.poll(() => isRendered(page)).toBe(true);

  const doc = page.locator('main.mdf-doc');
  await expect(doc.locator('h1')).toHaveText('md-formatter fixture');
  await expect(page).toHaveTitle('md-formatter fixture');
  await expect(doc.locator('table th')).toHaveText(['Left', 'Centre', 'Right']);
  await expect(doc.locator('li.task-list-item input[disabled]')).toHaveCount(2);
  await expect(doc.locator('pre code.language-js')).toContainText('if (a < b && c > d)');
  await expect(doc.locator('a.mdf-img-blocked')).toHaveText('Image not loaded: remote');
  // The source stays in the page, hidden.
  await expect(page.locator('body > pre')).toBeHidden();
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');

  // Only the document itself was fetched: the remote image was never requested.
  expect(server.requests.map((r) => new URL(r.url, 'http://x').pathname)).toEqual([
    '/bucket/gfm.md',
  ]);
});

test('hostile Markdown stays inert', async ({ context, server }) => {
  const page = await context.newPage();
  page.on('dialog', (dialog) => {
    throw new Error(`unexpected dialog: ${dialog.message()}`);
  });
  await page.goto(`${server.origin}/xss.md`);
  await expect.poll(() => isRendered(page)).toBe(true);

  const doc = page.locator('main.mdf-doc');
  await expect(doc.locator('script, iframe, svg, style, form, object, embed')).toHaveCount(0);
  const report = await page.evaluate(() => {
    const doc = document.querySelector('main.mdf-doc');
    const handlers = [...doc.querySelectorAll('*')].filter((el) =>
      [...el.attributes].some((a) => a.name.startsWith('on')),
    );
    const hrefs = [...doc.querySelectorAll('[href]')].map((el) => el.getAttribute('href'));
    const srcs = [...doc.querySelectorAll('[src]')].map((el) => el.getAttribute('src'));
    return { pwned: window.__pwned, handlers: handlers.length, hrefs, srcs };
  });
  expect(report.pwned).toBeUndefined();
  expect(report.handlers).toBe(0);
  for (const href of report.hrefs) expect(href).toMatch(/^(https?:|mailto:|#)/);
  expect(report.srcs).toEqual([]);

  // Clicking every link must not run script either.
  for (const link of await doc.locator('a').all()) {
    await link.click({ modifiers: ['Control'] }).catch(() => {});
  }
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  await expect(doc).toContainText('<script>window.__pwned = 1</script>');
});

test('a local file renders with the same renderer', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`file://${process.cwd()}/test/fixtures/gfm.md`);
  await expect.poll(() => isRendered(page)).toBe(true);
  await expect(page.locator('main.mdf-doc table')).toHaveCount(1);
  await expect(page.locator('main.mdf-doc img[src^="data:image/png"]')).toHaveCount(1);
});

test('styles apply on a page whose CSP forbids all styles', async ({ context, server }) => {
  const page = await context.newPage();
  await page.goto(`${server.origin}/strict-csp.md`);
  await expect.poll(() => isRendered(page)).toBe(true);
  const width = await page
    .locator('main.mdf-doc')
    .evaluate((el) => getComputedStyle(el).getPropertyValue('max-width'));
  expect(width).not.toBe('none');
});

test('other pages on an allowed site cannot see the extension styles', async ({
  context,
  server,
}) => {
  const page = await context.newPage();
  await page.goto(`${server.origin}/html-page.md`);
  await page.waitForTimeout(300); // let the registered script run and decline
  const bg = await page.evaluate(() => {
    document.documentElement.setAttribute('data-mdf', '');
    return getComputedStyle(document.documentElement).getPropertyValue('--mdf-bg');
  });
  expect(bg).toBe('');
});

test('two injections at once render the document once', async ({ context, server, worker }) => {
  await worker.evaluate(() => chrome.scripting.unregisterContentScripts());
  const page = await context.newPage();
  const url = `${server.origin}/gfm.md`;
  await page.goto(url);
  await worker.evaluate(async (target) => {
    const [tab] = await chrome.tabs.query({ url: target });
    const inject = () =>
      chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    await Promise.all([inject(), inject()]);
  }, url);
  await expect.poll(() => isRendered(page)).toBe(true);
  await page.waitForTimeout(300);
  await expect(page.locator('main.mdf-doc')).toHaveCount(1);
});
