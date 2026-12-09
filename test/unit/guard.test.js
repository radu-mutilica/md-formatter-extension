import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isMarkdownDocument } from '../../src/core/guard.js';

/** A minimal stand-in for the browser's plain-text document wrapper. */
function textDoc(contentType, children = ['PRE']) {
  const elements = children.map((tagName) => ({ tagName }));
  return {
    contentType,
    body: { childElementCount: elements.length, firstElementChild: elements[0] ?? null },
  };
}

test('accepts Markdown paths shown as plain text', () => {
  for (const type of ['text/markdown', 'text/x-markdown', 'text/plain']) {
    assert.equal(isMarkdownDocument(textDoc(type), { pathname: '/a/b.md' }), true, type);
  }
  for (const ext of ['markdown', 'mdown', 'mkd', 'MD']) {
    assert.equal(isMarkdownDocument(textDoc('text/plain'), { pathname: `/x.${ext}` }), true, ext);
  }
});

test('rejects other paths, HTML documents and non-wrapper bodies', () => {
  const loc = { pathname: '/README.md' };
  assert.equal(isMarkdownDocument(textDoc('text/plain'), { pathname: '/notes.txt' }), false);
  assert.equal(isMarkdownDocument(textDoc('text/plain'), { pathname: '/x.md/' }), false);
  assert.equal(isMarkdownDocument(textDoc('text/html'), loc), false);
  assert.equal(isMarkdownDocument(textDoc('application/octet-stream'), loc), false);
  assert.equal(isMarkdownDocument(textDoc('text/plain', ['PRE', 'DIV']), loc), false);
  assert.equal(isMarkdownDocument(textDoc('text/plain', ['DIV']), loc), false);
  assert.equal(isMarkdownDocument(textDoc('text/plain', []), loc), false);
});
