// The static checks must actually fail on what they claim to catch.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

function run(script, arg) {
  try {
    execFileSync(process.execPath, [script, arg], { stdio: 'pipe' });
    return 0;
  } catch (error) {
    return error.status;
  }
}

async function withDir(files, fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mdf-check-'));
  try {
    for (const [name, body] of Object.entries(files)) await writeFile(path.join(dir, name), body);
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('check-dist rejects network code, HTML sinks and remote CSS', async () => {
  const bad = {
    'a.js': 'globalThis.x = fetch\n  ("https://e.example")',
    'b.js': 'node.innerHTML = s',
    'c.js': 'const i = new Image(); i.src = u',
    'd.js': 'import("https://e.example/x.js")',
    'e.js': 'new RTCPeerConnection()',
    'f.css': '@import url(https://e.example/x.css);',
    'g.css': 'body { background: url(https://e.example/p.gif) }',
    'h.js': 'chrome.storage.sync.get()',
  };
  for (const [name, body] of Object.entries(bad)) {
    const status = await withDir({ [name]: body }, (dir) => run('scripts/check-dist.mjs', dir));
    assert.equal(status, 1, name);
  }
});

test('check-dist accepts clean code, comments and data: URLs', async () => {
  const good = {
    'a.js': '/* fetch( in a comment */ document.createElement("p"); // innerHTML\n',
    'b.css': '.x { background: url("data:image/png;base64,AAAA") }',
  };
  assert.equal(await withDir(good, (dir) => run('scripts/check-dist.mjs', dir)), 0);
});

test('check-manifest rejects any widening of the manifest', async () => {
  const base = JSON.parse(await readFile('manifest.json', 'utf8'));
  const variants = {
    host_permissions: { ...base, host_permissions: ['<all_urls>'] },
    optional_permissions: { ...base, optional_permissions: ['tabs'] },
    'extra permission': { ...base, permissions: [...base.permissions, 'tabs'] },
    'broad web match': {
      ...base,
      content_scripts: [{ ...base.content_scripts[0], matches: ['file:///*', '<all_urls>'] }],
    },
    'main world': { ...base, content_scripts: [{ ...base.content_scripts[0], world: 'MAIN' }] },
    'csp relaxed': {
      ...base,
      content_security_policy: {
        extension_pages: `${base.content_security_policy.extension_pages}; connect-src https:`,
      },
    },
    externally_connectable: { ...base, externally_connectable: { matches: ['https://*/*'] } },
    'web accessible js': {
      ...base,
      web_accessible_resources: [{ resources: ['content.js'], matches: ['<all_urls>'] }],
    },
  };
  for (const [name, manifest] of Object.entries(variants)) {
    const status = await withDir({ 'manifest.json': JSON.stringify(manifest) }, (dir) =>
      run('scripts/check-manifest.mjs', path.join(dir, 'manifest.json')),
    );
    assert.equal(status, 1, name);
  }
  assert.equal(run('scripts/check-manifest.mjs', 'manifest.json'), 0);
});

test('release notes exist for the current version and fail for a missing one', async () => {
  const { version } = JSON.parse(await readFile('package.json', 'utf8'));
  const notes = execFileSync(process.execPath, ['scripts/release-notes.mjs', `v${version}`], {
    encoding: 'utf8',
  });
  assert.match(notes, /### /);
  assert.match(notes, new RegExp(`md-formatter-v${version.replaceAll('.', '\\.')}\\.zip`));
  assert.equal(run('scripts/release-notes.mjs', '0.0.0'), 1);
});
