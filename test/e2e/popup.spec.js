// The toolbar popup and the Markdown-page icon hint. Chrome opens the
// popup for the active tab; here it is opened as a page with ?tab=<id>, and
// dist-e2e's grant of 127.0.0.1 stands in for activeTab.
import { expect, isRendered, test } from './fixtures.js';

async function tabId(worker, url) {
  return worker.evaluate(async (u) => (await chrome.tabs.query({ url: u }))[0]?.id, url);
}

async function openPopup(context, extensionId, id) {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tab=${id}`);
  return popup;
}

test('a rendered file on an allowed site offers to remove the site', async ({
  context,
  server,
  worker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${server.origin}/plain.md`;
  await page.goto(url);
  await expect.poll(() => isRendered(page)).toBe(true);

  const popup = await openPopup(context, extensionId, await tabId(worker, url));
  await expect(popup.locator('#message')).toHaveText('Markdown files from 127.0.0.1 are rendered.');
  await expect(popup.getByRole('button', { name: 'Remove 127.0.0.1' })).toBeVisible();
});

test('a raw file opened before the grant can be rendered from the popup', async ({
  context,
  server,
  worker,
  extensionId,
}) => {
  // Stand-in for "the tab was opened before the site was allowed".
  await worker.evaluate(() => chrome.scripting.unregisterContentScripts());
  const page = await context.newPage();
  const url = `${server.origin}/gfm.md`;
  await page.goto(url);
  await page.waitForTimeout(300);
  expect(await isRendered(page)).toBe(false);

  const popup = await openPopup(context, extensionId, await tabId(worker, url));
  await popup.getByRole('button', { name: 'Render', exact: true }).click();
  await expect.poll(() => isRendered(page)).toBe(true);
  await expect(page.locator('main.mdf-doc table')).toHaveCount(1);
});

test('a web page about a .md file is not offered for rendering', async ({
  context,
  server,
  worker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${server.origin}/html-page.md`;
  await page.goto(url);
  const popup = await openPopup(context, extensionId, await tabId(worker, url));
  await expect(popup.locator('#message')).toContainText('nothing to render');
  await expect(popup.locator('#actions button')).toHaveCount(0);
});

test('a tab that is not a Markdown file only shows the links', async ({
  context,
  server,
  worker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${server.origin}/notes.txt`;
  await page.goto(url);
  const popup = await openPopup(context, extensionId, await tabId(worker, url));
  await expect(popup.locator('#message')).toHaveText(
    'Open a Markdown file (.md) to render it. More file types can be added in Settings.',
  );
  await expect(popup.getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Open a file…' })).toBeVisible();
});

test('the icon hint rule matches Markdown paths on http(s) only', async ({ worker }) => {
  const rules = await worker.evaluate(
    () =>
      new Promise((resolve) =>
        chrome.declarativeContent.onPageChanged.getRules(undefined, resolve),
      ),
  );
  expect(rules).toHaveLength(1);
  const [rule] = rules;
  const suffixes = rule.conditions.map((c) => c.pageUrl.pathSuffix).sort();
  expect(suffixes).toEqual(
    ['.MARKDOWN', '.MD', '.MDOWN', '.MKD', '.markdown', '.md', '.mdown', '.mkd'].sort(),
  );
  for (const c of rule.conditions) expect(c.pageUrl.schemes).toEqual(['http', 'https']);
  expect(Object.keys(rule.actions[0].imageData).sort()).toEqual(['16', '32']);
});
