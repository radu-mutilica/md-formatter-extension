// Playwright fixtures: a persistent Chromium context with the built extension
// loaded, a local fixture server, and a network guard that fails the test if
// any request goes anywhere other than the fixture server or the extension.
import path from 'node:path';
import { test as base, chromium, expect } from '@playwright/test';
import { startServer } from './server.mjs';

export const test = base.extend({
  // Which build to load: dist-e2e pre-grants http://127.0.0.1/*.
  extensionDir: ['dist-e2e', { option: true }],

  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires an object pattern.
  server: async ({}, use) => {
    const server = await startServer();
    await use(server);
    await server.close();
  },

  context: async ({ extensionDir }, use) => {
    const dir = path.resolve(extensionDir);
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
    });
    await use(context);
    await context.close();
  },

  // The extension's service worker, once it has registered site scripts for
  // the pre-granted fixture origin (onInstalled runs asynchronously).
  worker: async ({ context }, use) => {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    await expect
      .poll(() =>
        worker.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).length),
      )
      .toBeGreaterThan(0);
    await use(worker);
  },

  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  },

  // Every request from every page is checked; anything off-box is aborted and
  // recorded, and the test fails. (Service-worker requests are not routed here;
  // the worker has no network code, which check-dist enforces.)
  offBoxRequests: [
    async ({ context, server, worker: _ready }, use) => {
      const offBox = [];
      await context.route('**/*', (route) => {
        const url = route.request().url();
        const allowed =
          url.startsWith(`${server.origin}/`) ||
          url.startsWith(`${server.origin.replace('127.0.0.1', 'localhost')}/`) ||
          url.startsWith('chrome-extension://') ||
          url.startsWith('file://') ||
          url.startsWith('data:');
        if (allowed) return route.continue();
        offBox.push(url);
        return route.abort();
      });
      await use(offBox);
      expect(offBox, 'requests that left the machine').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Waits until the content script has finished (or decided not to act). */
export async function isRendered(page) {
  return page.evaluate(() => document.documentElement.hasAttribute('data-mdf'));
}
