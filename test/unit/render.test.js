import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parse } from '../../src/core/parse.js';
import { render } from '../../src/core/render.js';
import { createDocument, elements, toHtml } from '../helpers/fake-dom.js';

const BASE = 'https://s3.example/bucket/doc.md?X-Amz-Signature=abc';

function html(markdown, options = {}) {
  const { tokens } = parse(markdown);
  return toHtml(render(tokens, { document: createDocument(), baseUrl: BASE, ...options }));
}

function tree(markdown, options = {}) {
  const { tokens } = parse(markdown);
  return render(tokens, { document: createDocument(), baseUrl: BASE, ...options });
}

test('block elements', () => {
  assert.equal(html('# Title'), '<h1 id="title">Title</h1>');
  assert.equal(html('a\n\n---\n\nb'), '<p>a</p><hr><p>b</p>');
  assert.equal(html('> q'), '<blockquote><p>q</p></blockquote>');
  assert.equal(html('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
  assert.equal(html('3. a\n4. b'), '<ol start="3"><li>a</li><li>b</li></ol>');
  assert.equal(html('1. a'), '<ol><li>a</li></ol>');
  assert.equal(html('```js\na < b\n```'), '<pre><code class="language-js">a &lt; b</code></pre>');
  assert.equal(html('```"><x\nz\n```'), '<pre><code>z</code></pre>');
});

test('inline elements', () => {
  assert.equal(
    html('*e* **s** ~~d~~ `c<d`'),
    '<p><em>e</em> <strong>s</strong> <del>d</del> <code>c&lt;d</code></p>',
  );
  assert.equal(html('a  \nb'), '<p>a<br>b</p>');
  assert.equal(html('\\*x\\*'), '<p>*x*</p>');
});

test('task lists are read-only checkboxes', () => {
  assert.equal(
    html('- [ ] a\n- [x] b'),
    '<ul><li class="task-list-item"><input type="checkbox" disabled>a</li>' +
      '<li class="task-list-item"><input type="checkbox" disabled checked>b</li></ul>',
  );
});

test('tables keep alignment as classes and scroll in a wrapper', () => {
  assert.equal(
    html('| a | b |\n|:-|-:|\n| 1 | 2 |'),
    '<div class="mdf-table"><table><thead><tr><th class="mdf-align-left">a</th>' +
      '<th class="mdf-align-right">b</th></tr></thead><tbody><tr><td class="mdf-align-left">1</td>' +
      '<td class="mdf-align-right">2</td></tr></tbody></table></div>',
  );
});

test('entities: text shows what the author meant, exactly once', () => {
  const root = tree('a < b & c &amp; d &copy; &#169; &bogus; `&amp;`');
  assert.equal(root.textContent, 'a < b & c & d © © &bogus; &amp;');
  assert.equal(tree('# R&amp;D').textContent, 'R&D');
});

test('links get safe hrefs, no referrer, and keep their title', () => {
  assert.equal(
    html('[x](https://e.com/a?b=1&amp;c=2 "T &amp; U")'),
    '<p><a href="https://e.com/a?b=1&amp;c=2" title="T &amp; U" rel="noopener noreferrer" referrerpolicy="no-referrer">x</a></p>',
  );
  assert.match(html('[r](other.md)'), /href="https:\/\/s3\.example\/bucket\/other\.md"/);
  assert.match(html('[r](#section)'), /href="#section"/);
  assert.match(html('<https://auto.example>'), /href="https:\/\/auto\.example\/"/);
});

test('heading ids are unique slugs', () => {
  assert.equal(
    html('# Hello, World!\n\n# Hello World\n\n## `code` *x*'),
    '<h1 id="hello-world">Hello, World!</h1><h1 id="hello-world-1">Hello World</h1>' +
      '<h2 id="code-x"><code>code</code> <em>x</em></h2>',
  );
});

test('raw HTML is shown as text and comments vanish', () => {
  assert.equal(
    html('<div onclick="x()">hi</div>'),
    '<pre class="mdf-raw-html">&lt;div onclick="x()"&gt;hi&lt;/div&gt;</pre>',
  );
  assert.equal(html('a <b>bold</b> c'), '<p>a &lt;b&gt;bold&lt;/b&gt; c</p>');
  assert.equal(html('<!-- hidden -->\n\nshown'), '<p>shown</p>');
});

test('images: data and local file images show; remote ones are blocked unless enabled', () => {
  assert.match(
    html('![a](data:image/png;base64,AAAA)'),
    /<img src="data:image\/png;base64,AAAA" alt="a"/,
  );
  const blocked = html('![logo](https://e.com/l.png)');
  assert.match(blocked, /<a href="https:\/\/e\.com\/l\.png" class="mdf-img-blocked"/);
  assert.match(blocked, />Image not loaded: logo<\/a>/);
  assert.doesNotMatch(blocked, /<img/);
  assert.match(
    html('![logo](https://e.com/l.png)', { remoteImages: true }),
    /<img src="https:\/\/e\.com\/l\.png" alt="logo" loading="lazy" decoding="async" referrerpolicy="no-referrer">/,
  );
  assert.match(
    html('![x](img/a.png)', { baseUrl: 'file:///home/u/notes/a.md' }),
    /<img src="file:\/\/\/home\/u\/notes\/img\/a\.png"/,
  );
});

test('GFM fixture renders every construct without falling back to raw text', async () => {
  const md = await readFile(new URL('../fixtures/gfm.md', import.meta.url), 'utf8');
  const root = tree(md);
  const tags = new Set([...elements(root)].map((e) => e.tagName));
  for (const tag of [
    'H1',
    'H2',
    'EM',
    'STRONG',
    'DEL',
    'CODE',
    'A',
    'UL',
    'OL',
    'LI',
    'INPUT',
    'BLOCKQUOTE',
    'TABLE',
    'TH',
    'TD',
    'PRE',
    'HR',
    'BR',
    'IMG',
  ]) {
    assert.ok(tags.has(tag), `missing ${tag}`);
  }
  assert.match(root.textContent, /line two & entities © ©/);
});

test('review fixes: comments, badges, slugs, alt text, entities', () => {
  // Two comments on one line must not swallow the text between them.
  assert.match(html('<!-- a --> IMPORTANT <!-- b -->'), /IMPORTANT/);
  // A blocked image inside a link is a span, so the link target wins.
  assert.equal(
    html('[![badge](https://t.example/b.svg)](https://ok.example/)'),
    '<p><a href="https://ok.example/" rel="noopener noreferrer" referrerpolicy="no-referrer">' +
      '<span class="mdf-img-blocked">Image not loaded: badge</span></a></p>',
  );
  // Slugs stay unique even when a later heading collides with a suffix.
  assert.match(html('# a\n\n# a\n\n# a-1'), /id="a".*id="a-1".*id="a-1-1"/);
  // Alt text is plain text, not Markdown source.
  assert.match(html('![**bold** alt](data:image/png;base64,AA)'), /alt="bold alt"/);
  assert.equal(tree('caf&eacute; &Uuml;ber &alpha;').textContent, 'café Über α');
});
