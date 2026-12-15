import assert from 'node:assert/strict';
import { test } from 'node:test';
import { originPattern } from '../../src/core/sites.js';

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
  let registered = [
    {
      id: 'mdf-sites',
      matches: ['https://old.example/*'],
      js: ['content.js'],
      css: ['content.css'],
    },
  ];
  const calls = [];
  globalThis.chrome = {
    permissions: { getAll: async () => ({ origins: ['https://s3.example.com/*'] }) },
    scripting: {
      getRegisteredContentScripts: async () => registered,
      unregisterContentScripts: async () => {
        calls.push('unregister');
        registered = [];
      },
      registerContentScripts: async ([script]) => {
        calls.push('register');
        registered = [script];
      },
      updateContentScripts: async ([script]) => {
        calls.push('update');
        registered = [{ ...registered[0], ...script }]; // update keeps omitted keys
      },
    },
  };
  try {
    await syncRegistrations();
    assert.deepEqual(calls, ['unregister', 'register']);
    assert.equal(registered[0].css, undefined);
    assert.deepEqual(registered[0].matches, ['https://s3.example.com/*']);
    await syncRegistrations();
    assert.deepEqual(calls, ['unregister', 'register', 'update']);
  } finally {
    delete globalThis.chrome;
  }
});
