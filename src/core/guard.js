// Decides whether the current document is a raw Markdown file that the browser
// is showing as plain text. URL matching alone is never enough: many `.md`
// URLs (for example GitHub blob pages) are ordinary HTML.

export const MARKDOWN_SUFFIXES = ['.md', '.markdown', '.mdown', '.mkd'];
const TEXT_TYPES = new Set(['text/markdown', 'text/x-markdown', 'text/plain']);

/**
 * Whether a path ends in a Markdown suffix, or in one the user added (such as
 * ".txt"), in any case.
 * @param {string} pathname @param {readonly string[]} [extra]
 */
export function hasMarkdownSuffix(pathname, extra = []) {
  const path = pathname.toLowerCase();
  return [...MARKDOWN_SUFFIXES, ...extra].some((suffix) => path.endsWith(suffix));
}

/**
 * The shape of a browser's plain-text view: one <pre> and a text type. This
 * says nothing about the URL.
 * @param {Document} doc
 */
export function isRawTextDocument(doc) {
  if (!TEXT_TYPES.has(doc.contentType)) return false;
  const body = doc.body;
  return body?.childElementCount === 1 && body.firstElementChild.tagName === 'PRE';
}

/**
 * @param {Document} doc
 * @param {{ pathname: string }} loc
 * @param {readonly string[]} [extra] extensions the user added, such as ".txt"
 * @returns {boolean}
 */
export function isMarkdownDocument(doc, loc, extra = []) {
  return hasMarkdownSuffix(loc.pathname, extra) && isRawTextDocument(doc);
}
