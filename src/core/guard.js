// Decides whether the current document is a raw Markdown file that the browser
// is showing as plain text. URL matching alone is never enough: many `.md`
// URLs (for example GitHub blob pages) are ordinary HTML.

export const MARKDOWN_SUFFIXES = ['.md', '.markdown', '.mdown', '.mkd'];
export const MARKDOWN_PATH = /\.(md|markdown|mdown|mkd)$/i; // MARKDOWN_SUFFIXES, any case
const TEXT_TYPES = new Set(['text/markdown', 'text/x-markdown', 'text/plain']);

/**
 * @param {Document} doc
 * @param {{ pathname: string }} loc
 * @returns {boolean}
 */
export function isMarkdownDocument(doc, loc) {
  if (!MARKDOWN_PATH.test(loc.pathname)) return false;
  if (!TEXT_TYPES.has(doc.contentType)) return false;
  const body = doc.body;
  return body?.childElementCount === 1 && body.firstElementChild.tagName === 'PRE';
}
