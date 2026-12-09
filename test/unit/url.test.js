import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeEntities } from '../../src/core/entities.js';
import { classifyImage, safeHref, slugify } from '../../src/core/url.js';

const WEB = 'https://s3.example/bucket/doc.md?X-Amz-Signature=abc';
const FILE = 'file:///home/u/doc.md';

test('safeHref allows web, mail, fragments and relative links', () => {
  const cases = [
    ['https://e.com/x', 'https://e.com/x'],
    ['http://e.com', 'http://e.com/'],
    ['HTTPS://E.COM', 'https://e.com/'],
    ['mailto:a@b.c', 'mailto:a@b.c'],
    ['#top', '#top'],
    ['other.md', 'https://s3.example/bucket/other.md'],
    ['/root.md', 'https://s3.example/root.md'],
    ['//cdn.example/x', 'https://cdn.example/x'],
    ['  https://e.com  ', 'https://e.com/'],
  ];
  for (const [raw, expected] of cases) assert.equal(safeHref(raw, WEB), expected, raw);
});

test('safeHref rejects script, data and other schemes in every spelling', () => {
  const bad = [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    '\u0000javascript:alert(1)',
    decodeEntities('javascript&colon;alert(1)'),
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'chrome://settings',
    'blob:https://e.com/1',
    'http://[bad',
    '',
  ];
  for (const raw of bad) assert.equal(safeHref(raw, WEB), null, JSON.stringify(raw));
});

test('file: links are allowed only from file: documents', () => {
  assert.equal(safeHref('notes.md', FILE), 'file:///home/u/notes.md');
  assert.equal(safeHref('file:///etc/hosts', FILE), 'file:///etc/hosts');
  assert.equal(safeHref('../x.md', FILE), 'file:///home/x.md');
  assert.equal(safeHref('sub\\x.md', FILE), 'file:///home/u/sub/x.md');
  // Links to network shares would send Windows credentials over SMB on click.
  for (const share of [
    'file://server/share/x.md',
    '//server/x.md',
    'file:////server/x',
    'file:///a%5cb',
    'file:///a%2Fb',
  ]) {
    assert.equal(safeHref(share, FILE), null, share);
  }
});

test('classifyImage', () => {
  const off = { baseUrl: WEB, remoteImages: false };
  const on = { baseUrl: WEB, remoteImages: true };
  assert.deepEqual(classifyImage('data:image/png;base64,AAAA', off), {
    kind: 'show',
    src: 'data:image/png;base64,AAAA',
  });
  assert.equal(classifyImage('data:image/svg+xml;base64,AAAA', on).kind, 'blocked');
  assert.equal(classifyImage('data:text/html,x', on).kind, 'blocked');
  assert.deepEqual(classifyImage('https://t.example/p.gif', off), {
    kind: 'blocked',
    href: 'https://t.example/p.gif',
  });
  assert.deepEqual(classifyImage('pic.png', off), {
    kind: 'blocked',
    href: 'https://s3.example/bucket/pic.png',
  });
  assert.equal(classifyImage('https://t.example/p.gif', on).kind, 'show');
  assert.equal(classifyImage('javascript:x', on).kind, 'blocked');
  assert.equal(classifyImage('img.png', { baseUrl: FILE, remoteImages: false }).kind, 'show');
  // A file: URL with a host would reach the network on Windows (SMB).
  assert.equal(classifyImage('file://server/share/x.png', { baseUrl: FILE }).kind, 'blocked');
  assert.equal(classifyImage('file:///etc/x.png', off).kind, 'blocked');
});

test('slugify', () => {
  const seen = new Map();
  assert.equal(slugify('Hello, World!', seen), 'hello-world');
  assert.equal(slugify('Hello World', seen), 'hello-world-1');
  assert.equal(slugify('Ünïcode Ok', seen), 'ünïcode-ok');
  assert.equal(slugify('!!!', seen), 'section');
  // Suffixes skip ids already taken and stay unique.
  const taken = new Map();
  assert.deepEqual(
    ['a-1', 'a', 'a', 'a', 'a-2'].map((t) => slugify(t, taken)),
    ['a-1', 'a', 'a-2', 'a-3', 'a-2-1'],
  );
});

test('decodeEntities', () => {
  assert.equal(
    decodeEntities('a &amp; b &lt;c&gt; &copy; &#65; &#x1F600; &nope; &#0;'),
    'a & b <c> © A 😀 &nope; �',
  );
  assert.equal(decodeEntities('&constructor; &toString;'), '&constructor; &toString;');
});
