import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileMatches, originPattern } from '../../src/core/sites.js';

test('originPattern accepts hosts and URLs', () => {
  const cases = [
    ['s3.example.com', 'https://s3.example.com/*'],
    ['  S3.Example.COM ', 'https://s3.example.com/*'],
    [
      'https://s3.example.com/bucket/notes.md?X-Amz-Signature=abc&X-Amz-Date=1',
      'https://s3.example.com/*',
    ],
    ['http://intranet.local/docs/', 'http://intranet.local/*'],
    ['localhost:8080/readme.md', 'http://localhost/*'],
    ['127.0.0.1:3000', 'http://127.0.0.1/*'],
    ['example.com:8443/a.md', 'https://example.com/*'],
    ['http://intranet/notes.md', 'http://intranet/*'],
    ['*.example.co.uk', 'https://*.example.co.uk/*'],
    ['http://127.0.0.1:3000/x.md', 'http://127.0.0.1/*'],
    ['*.example.com', 'https://*.example.com/*'],
  ];
  for (const [input, expected] of cases) assert.equal(originPattern(input), expected, input);
});

test('originPattern rejects everything else', () => {
  for (const input of [
    '',
    '   ',
    '*',
    '*.',
    'file:///etc',
    'javascript:alert(1)',
    'ftp://x.com',
    'chrome://settings',
    'https://',
    'exa mple.com',
    'a..b',
    'https://user:pw@evil.com',
    '<all_urls>',
    'javascript:1',
    'data:1',
    'javascript:alert(1)//x.com',
    'intranet',
    '*.com',
    '*.co.uk',
    '*.com.au',
    '*.1.2.3',
    'https://*.org/',
    '-example.com',
    'example-.com',
    'a.-b.com',
    'https://ex_ample.com',
  ]) {
    assert.equal(originPattern(input), null, JSON.stringify(input));
  }
});

test('syncRegistrations replaces a registration that still carries content.css', async () => {
  const { syncRegistrations } = await import('../../src/core/sites.js');
  const store = new Map([
    [
      'md-formatter-sites',
      {
        id: 'md-formatter-sites',
        matches: ['https://old.example/*'],
        js: ['content.js'],
        css: ['content.css'],
      },
    ],
  ]);
  let settings = {};
  const calls = [];
  globalThis.chrome = {
    permissions: { getAll: async () => ({ origins: ['https://s3.example.com/*'] }) },
    storage: { local: { get: async () => ({ settings }) } },
    scripting: {
      getRegisteredContentScripts: async ({ ids }) => ids.flatMap((id) => store.get(id) ?? []),
      unregisterContentScripts: async ({ ids }) => {
        for (const id of ids) {
          calls.push(`unregister ${id}`);
          store.delete(id);
        }
      },
      registerContentScripts: async ([script]) => {
        calls.push(`register ${script.id}`);
        store.set(script.id, script);
      },
      updateContentScripts: async ([script]) => {
        calls.push(`update ${script.id}`);
        store.set(script.id, { ...store.get(script.id), ...script }); // keeps omitted keys
      },
    },
  };
  const sites = 'md-formatter-sites';
  const files = 'md-formatter-files';
  try {
    await syncRegistrations();
    assert.deepEqual(calls, [`unregister ${sites}`, `register ${sites}`]);
    assert.equal(store.get(sites).css, undefined);
    assert.deepEqual(store.get(sites).matches, ['https://s3.example.com/*']);
    assert.equal(store.has(files), false);

    calls.length = 0;
    settings = { extraExtensions: ['.txt'] };
    await syncRegistrations();
    assert.deepEqual(calls, [`update ${sites}`, `register ${files}`]);
    assert.deepEqual(store.get(files).matches, ['file:///*.txt', 'file:///*.TXT']);

    calls.length = 0;
    settings = {};
    await syncRegistrations();
    assert.deepEqual(calls, [`update ${sites}`, `unregister ${files}`]);
  } finally {
    delete globalThis.chrome;
  }
});

test('fileMatches lists each added extension in both cases', () => {
  assert.deepEqual(fileMatches([]), []);
  assert.deepEqual(fileMatches(['.txt', '.log']), [
    'file:///*.txt',
    'file:///*.TXT',
    'file:///*.log',
    'file:///*.LOG',
  ]);
});
