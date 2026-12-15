import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { ARROW, hintConditions, LETTER_M } from '../../src/core/hint.js';
import { PENDING_TTL_MS, reloadPendingTab } from '../../src/core/pending.js';
import { classifyTab, removeMessage, webState } from '../../src/core/popup-state.js';

test('classifyTab', () => {
  assert.deepEqual(classifyTab('https://s3.example.com/b/doc.md?X-Amz-Signature=abc'), {
    kind: 'web',
    host: 's3.example.com',
    pattern: 'https://s3.example.com/*',
  });
  assert.deepEqual(classifyTab('http://localhost:8080/README.MD'), {
    kind: 'web',
    host: 'localhost',
    pattern: 'http://localhost/*',
  });
  assert.equal(classifyTab('https://example.com/notes.markdown#top').kind, 'web');
  assert.equal(classifyTab('http://intranet/a.md').kind, 'web'); // a page you are on
  // Addresses that cannot become a site pattern: still web, but no pattern.
  for (const url of ['http://[::1]:8080/a.md', 'https://example.com./a.md']) {
    assert.deepEqual(
      { ...classifyTab(url), host: '' },
      { kind: 'web', host: '', pattern: null },
      url,
    );
  }
  assert.equal(classifyTab('file:///home/u/notes.md').kind, 'file');
  for (const url of [
    undefined,
    '',
    'not a url',
    'https://example.com/',
    'https://example.com/a.md/',
    'https://example.com/a.txt?x=.md',
    'chrome://extensions/x.md',
    'ftp://example.com/a.md',
  ]) {
    assert.equal(classifyTab(url).kind, 'other', String(url));
  }
});

test('webState', () => {
  assert.equal(webState({ granted: false, page: { rendered: false, raw: true } }), 'allow');
  assert.equal(webState({ granted: false, page: null }), 'allow');
  assert.equal(webState({ granted: true, page: { rendered: false, raw: true } }), 'render');
  assert.equal(webState({ granted: true, page: null }), 'render');
  assert.equal(webState({ granted: true, page: { rendered: true, raw: false } }), 'rendered');
  assert.equal(webState({ granted: false, page: { rendered: true, raw: false } }), 'rendered');
  assert.equal(webState({ granted: true, page: { rendered: false, raw: false } }), 'not-markdown');
});

test('hint conditions cover every Markdown suffix, both cases, http(s) only', () => {
  const conditions = hintConditions();
  assert.equal(conditions.length, 8);
  for (const { pageUrl } of conditions) {
    assert.deepEqual(pageUrl.schemes, ['http', 'https']);
    assert.match(pageUrl.pathSuffix, /^\.(md|markdown|mdown|mkd)$/i);
  }
});

test('added extensions extend the popup target and the icon hint', () => {
  assert.equal(classifyTab('https://example.com/notes.txt').kind, 'other');
  assert.equal(classifyTab('https://example.com/notes.txt', ['.txt']).kind, 'web');
  assert.equal(classifyTab('file:///home/u/NOTES.TXT', ['.txt']).kind, 'file');
  const suffixes = hintConditions(['.txt']).map((c) => c.pageUrl.pathSuffix);
  assert.equal(suffixes.length, 10);
  assert.ok(suffixes.includes('.txt') && suffixes.includes('.TXT'));
});

test('removeMessage checks again, because Chrome reports success either way', () => {
  assert.match(removeMessage('a.example.com', true), /wider rule.*Settings/);
  assert.match(removeMessage('a.example.com', false), /removed/);
});

test('the hint icon draws the same paths as icon.svg', async () => {
  const svg = await readFile(new URL('../../assets/icons/icon.svg', import.meta.url), 'utf8');
  assert.ok(svg.includes(`d="${LETTER_M}"`));
  assert.ok(svg.includes(`d="${ARROW}"`));
});

/** A fake chrome API for the pending-reload logic. */
function fakeChrome({ pending, granted = [], tabs = {} }) {
  const store = pending ? { pendingReload: pending } : {};
  const reloaded = [];
  return {
    reloaded,
    store,
    storage: {
      session: {
        get: async (key) => (key in store ? { [key]: store[key] } : {}),
        remove: async (key) => {
          delete store[key];
        },
      },
    },
    permissions: { contains: async ({ origins }) => origins.every((o) => granted.includes(o)) },
    tabs: {
      get: async (id) => {
        if (!(id in tabs)) throw new Error('No tab');
        return { id, url: tabs[id] };
      },
      reload: async (id) => {
        reloaded.push(id);
      },
    },
  };
}

test('reloadPendingTab reloads only a recent, granted tab still on that site', async () => {
  const origin = 'https://s3.example.com/*';
  const now = 1_000_000;
  const at = now - 1_000;
  const on = { 5: 'https://s3.example.com/b/a.md?sig=1' };
  const cases = [
    ['nothing pending', {}, false],
    [
      'granted, same site',
      { pending: { tabId: 5, origin, at }, granted: [origin], tabs: on },
      true,
    ],
    ['not granted', { pending: { tabId: 5, origin, at }, tabs: on }, false],
    ['malformed', { pending: { tabId: '5', origin, at }, granted: [origin], tabs: on }, false],
    ['no timestamp', { pending: { tabId: 5, origin }, granted: [origin], tabs: on }, false],
    [
      'too old',
      { pending: { tabId: 5, origin, at: now - PENDING_TTL_MS - 1 }, granted: [origin], tabs: on },
      false,
    ],
    ['tab closed', { pending: { tabId: 5, origin, at }, granted: [origin], tabs: {} }, false],
    [
      'tab moved on',
      {
        pending: { tabId: 5, origin, at },
        granted: [origin],
        tabs: { 5: 'https://other.example/' },
      },
      false,
    ],
  ];
  for (const [name, setup, expected] of cases) {
    const api = fakeChrome(setup);
    assert.equal(await reloadPendingTab(api, now), expected, name);
    assert.deepEqual(api.reloaded, expected ? [5] : [], name);
    assert.equal('pendingReload' in api.store, false, `${name}: forgotten`);
  }
});
