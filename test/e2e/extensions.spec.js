// Rendering file types the user adds in the settings, such as .txt.
import { expect, isRendered, test } from './fixtures.js';

const setExtensions = (worker, list) =>
  worker.evaluate(async (extraExtensions) => {
    await chrome.storage.local.set({ settings: { extraExtensions } });
  }, list);

test('a .txt page renders only once .txt is added, and reverts when removed', async ({
  context,
  server,
  worker,
}) => {
  const page = await context.newPage();
  await page.goto(`${server.origin}/notes.txt`);
  await page.waitForLoadState('load');
  await page.waitForTimeout(500);
  expect(await isRendered(page)).toBe(false);

  await setExtensions(worker, ['.txt']);
  await page.goto(`${server.origin}/notes.txt`);
  await expect.poll(() => isRendered(page)).toBe(true);
  await expect(page.locator('main.mdf-doc h1')).toBeVisible();

  await setExtensions(worker, []);
  await page.goto(`${server.origin}/notes.txt`);
  await page.waitForLoadState('load');
  await page.waitForTimeout(500);
  expect(await isRendered(page)).toBe(false);
});

test('adding a type registers local files and the icon hint; removing it undoes both', async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.locator('#ext').fill('.TXT');
  await page.locator('#ext-add').click();
  await expect(page.locator('#exts li span')).toHaveText(['.txt']);
  await expect(page.locator('#exts-empty')).toBeHidden();

  const registered = () =>
    worker.evaluate(async () =>
      (await chrome.scripting.getRegisteredContentScripts({ ids: ['md-formatter-files'] })).flatMap(
        (s) => s.matches,
      ),
    );
  await expect
    .poll(async () => (await registered()).sort())
    .toEqual(['file:///*.TXT', 'file:///*.txt']);
  const hints = () =>
    worker.evaluate(
      () =>
        new Promise((resolve) =>
          chrome.declarativeContent.onPageChanged.getRules(undefined, (rules) =>
            resolve(rules.flatMap((r) => r.conditions.map((c) => c.pageUrl.pathSuffix))),
          ),
        ),
    );
  await expect.poll(async () => (await hints()).includes('.txt')).toBe(true);

  await page.locator('#ext').fill('md');
  await page.locator('#ext-add').click();
  await expect(page.locator('#ext-error')).toBeVisible();

  await page.getByRole('button', { name: 'Remove .txt' }).click();
  await expect(page.locator('#exts li')).toHaveCount(0);
  await expect.poll(registered).toEqual([]);
  await expect.poll(async () => (await hints()).includes('.txt')).toBe(false);
});

test('saving the other settings keeps the added types', async ({
  context,
  worker,
  extensionId,
}) => {
  await setExtensions(worker, ['.txt']);
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(page.locator('#exts li span')).toHaveText(['.txt']);
  await page.locator('#fullWidth').check();
  await expect
    .poll(() => worker.evaluate(async () => (await chrome.storage.local.get('settings')).settings))
    .toMatchObject({ fullWidth: true, extraExtensions: ['.txt'] });
});
