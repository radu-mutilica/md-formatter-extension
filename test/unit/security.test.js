// The security corpus: hostile Markdown must never produce an active element,
// an event handler, a dangerous URL, or a remote image.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parse } from '../../src/core/parse.js';
import { render } from '../../src/core/render.js';
import { ALLOWED_ATTRS, ALLOWED_TAGS, createDocument, elements } from '../helpers/fake-dom.js';

const WEB = 'https://s3.example/b/doc.md?X-Amz-Signature=s';
const FILE = 'file:///home/u/notes/doc.md';

function renderCorpus(md, options = {}) {
  const { tokens } = parse(md);
  return render(tokens, { document: createDocument(), baseUrl: WEB, ...options });
}

test('corpus: only allowlisted elements and attributes, only safe URLs', async () => {
  const md = await readFile(new URL('../fixtures/xss-corpus.md', import.meta.url), 'utf8');
  for (const [baseUrl, remoteImages] of [
    [WEB, false],
    [WEB, true],
    [FILE, false],
  ]) {
    for (const node of elements(renderCorpus(md, { baseUrl, remoteImages }))) {
      assert.ok(ALLOWED_TAGS.has(node.tagName), `tag ${node.tagName}`);
      for (const [name, value] of node.attributes) {
        assert.ok(ALLOWED_ATTRS.has(name), `attribute ${name} on ${node.tagName}`);
        if (name === 'href')
          assert.match(value, /^(https?:|mailto:|#|file:\/\/\/(?!\/))/, `href ${value}`);
        if (name === 'src') {
          assert.match(
            value,
            /^(data:image\/(png|jpeg|gif|webp);|https:|file:\/\/\/(?!\/))/,
            `src ${value}`,
          );
          if (!remoteImages) assert.doesNotMatch(value, /^https?:/, 'remote image without opt-in');
        }
        if (name === 'type') assert.equal(value, 'checkbox');
      }
    }
  }
});

test('corpus: hostile markup survives only as visible text', async () => {
  const md = await readFile(new URL('../fixtures/xss-corpus.md', import.meta.url), 'utf8');
  const text = renderCorpus(md).textContent;
  assert.match(text, /<script>window\.__pwned = 1<\/script>/);
  assert.match(text, /onerror=/);
  assert.doesNotMatch(text, /a comment that should vanish/);
});

test('file: documents never point images at network shares or devices', () => {
  const md = [
    '![unc](file:////evil/share/a.png)',
    '![unc2](/..//evil/share/a.png)',
    '![host](file://evil/share/a.png)',
    '![bs](file:///C:%5C..%5C%5Cevil%5Ca.png)',
    '![dev](file:///dev/zero)',
    '![ok](img/ok.png)',
  ].join('\n\n');
  const srcs = [...elements(renderCorpus(md, { baseUrl: FILE }))]
    .filter((n) => n.tagName === 'IMG')
    .map((n) => n.getAttribute('src'));
  assert.deepEqual(srcs, ['file:///home/u/notes/img/ok.png']);
});
