// Settings page, themes and live updates.
import { expect, isRendered, test } from './fixtures.js';

const bg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const width = (page) =>
  page.evaluate(() => document.querySelector('main.mdf-doc').getBoundingClientRect().width);

test('theme follows the system colour scheme by default', async ({ context, server }) => {
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`${server.origin}/gfm.md`);
  await expect.poll(() => isRendered(page)).toBe(true);
  expect(await bg(page)).toBe('rgb(255, 255, 255)'); // github-light
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => bg(page)).toBe('rgb(40, 42, 54)'); // dracula
});

test('changing settings restyles an open document live and persists', async ({
  context,
  server,
  extensionId,
}) => {
  await context.pages()[0]?.setViewportSize({ width: 1600, height: 900 });
  const doc = await context.newPage();
  await doc.setViewportSize({ width: 1600, height: 900 });
  await doc.goto(`${server.origin}/gfm.md`);
  await expect.poll(() => isRendered(doc)).toBe(true);
  const narrow = await width(doc);

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.getByLabel('Solarized Dark').check();
  await expect.poll(() => bg(doc)).toBe('rgb(0, 43, 54)');

  await options.getByLabel('Use the full window width').check();
  await expect.poll(() => width(doc)).toBeGreaterThan(narrow + 200);
  await expect(options.locator('#measure')).toBeDisabled();
  await options.getByLabel('Use the full window width').uncheck();

  await options.locator('#measure').fill('50');
  await expect.poll(() => width(doc)).toBeLessThan(narrow);

  await options.locator('#font').selectOption('literata');
  await expect
    .poll(() => doc.evaluate(() => getComputedStyle(document.querySelector('.mdf-doc')).fontFamily))
    .toContain('Literata');

  // The preview in the settings page follows too.
  await expect(options.locator('#preview')).toHaveAttribute('data-mdf-theme', 'solarized-dark');

  // Persisted: a fresh load of the document uses the stored settings.
  await doc.reload();
  await expect.poll(() => isRendered(doc)).toBe(true);
  expect(await bg(doc)).toBe('rgb(0, 43, 54)');
  const stored = await options.evaluate(() => chrome.storage.local.get('settings'));
  expect(stored.settings).toMatchObject({
    theme: 'solarized-dark',
    measure: 50,
    font: 'literata',
  });
});

test('remote images load only after opting in', async ({
  context,
  server,
  extensionId,
  offBoxRequests,
}) => {
  const doc = await context.newPage();
  await doc.goto(`${server.origin}/gfm.md`);
  await expect.poll(() => isRendered(doc)).toBe(true);
  await expect(doc.locator('a.mdf-img-blocked')).toHaveCount(1);

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.getByLabel('Load images from the web').check();
  await expect(doc.locator('main img[src="https://example.com/pixel.gif"]')).toHaveCount(1);
  // The open document re-rendered and tried to load the image: the network
  // guard aborted that one request. It is the only request that ever left.
  await expect.poll(() => offBoxRequests).toEqual(['https://example.com/pixel.gif']);
  offBoxRequests.length = 0;
});

test('every settings control has an accessible name', async ({ context, extensionId }) => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(options.getByRole('slider', { name: 'Size' })).toHaveId('fontSize');
  await expect(options.getByRole('slider', { name: 'Column width' })).toHaveId('measure');
  const unlabelled = await options.evaluate(() =>
    [...document.querySelectorAll('#settings :is(input, select)')]
      .filter((input) => input.labels.length === 0)
      .map((input) => input.id),
  );
  expect(unlabelled).toEqual([]);
});
