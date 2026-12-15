// Per-site access from the settings page, and no Referer leaks.
import { expect, isRendered, test } from './fixtures.js';

test('settings page lists granted sites and validates input', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  // dist-e2e pre-grants the fixture server; it is listed like a user grant.
  await expect(page.locator('#sites li span')).toHaveText(['http://127.0.0.1']);
  await expect(page.locator('#sites-empty')).toBeHidden();

  await page.locator('#site').fill('javascript:alert(1)');
  await page.locator('#site-grant').click();
  await expect(page.locator('#site-error')).toBeVisible();

  await expect(page.locator('#file-access')).toContainText('Local Markdown files open rendered.');
});

test('following a link sends no Referer (presigned URLs stay private)', async ({
  context,
  server,
}) => {
  const page = await context.newPage();
  await page.goto(`${server.origin}/bucket/links.md?X-Amz-Signature=secret`);
  await expect.poll(() => isRendered(page)).toBe(true);
  await page.getByRole('link', { name: 'next page' }).click();
  await page.waitForURL(`${server.origin}/landing`);
  const landing = server.requests.find((r) => r.url === '/landing');
  expect(landing.headers.referer).toBeUndefined();
});

test('a site that was never granted is left alone', async ({ context, server }) => {
  // Same server, but reached as localhost: an origin the user never allowed.
  const page = await context.newPage();
  await page.goto(`${server.origin.replace('127.0.0.1', 'localhost')}/plain.md`);
  await page.waitForLoadState('load');
  await page.waitForTimeout(500);
  expect(await isRendered(page)).toBe(false);
  // Control: the granted origin renders in the same tab.
  await page.goto(`${server.origin}/plain.md`);
  await expect.poll(() => isRendered(page)).toBe(true);
});
