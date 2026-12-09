// Turns marked tokens into DOM nodes. This is the only place Markdown becomes
// markup, and it builds every node with createElement / createTextNode /
// setAttribute. There is no HTML string anywhere, so raw HTML in a Markdown
// file can only ever appear as visible text.
import { decodeEntities } from './entities.js';
import { classifyImage, safeHref, slugify } from './url.js';

const DEFAULTS = { remoteImages: false, maxDepth: 64 };
const LANGUAGE = /^[\w+#.-]{1,32}$/;
const HTML_COMMENT = /^\s*<!--(?:(?!-->)[\s\S])*-->\s*$/;

/**
 * @param {object[]} tokens marked lexer output
 * @param {{ document: Document, baseUrl: string, remoteImages?: boolean, maxDepth?: number }} options
 * @returns {DocumentFragment}
 */
export function render(tokens, options) {
  const ctx = { ...DEFAULTS, ...options, slugs: new Map(), inLink: false };
  const fragment = ctx.document.createDocumentFragment();
  appendBlocks(fragment, tokens, ctx, 0);
  return fragment;
}

function el(ctx, tag, attrs = {}) {
  const node = ctx.document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== null && value !== undefined) node.setAttribute(name, value);
  }
  return node;
}

function text(ctx, value) {
  return ctx.document.createTextNode(value);
}

function appendBlocks(parent, tokens, ctx, depth) {
  for (const token of tokens) {
    const node = depth > ctx.maxDepth ? text(ctx, token.raw ?? '') : block(token, ctx, depth + 1);
    if (node) parent.append(node);
  }
}

function appendInlines(parent, tokens, ctx, depth) {
  for (const token of tokens ?? []) {
    const node = depth > ctx.maxDepth ? text(ctx, token.raw ?? '') : inline(token, ctx, depth + 1);
    if (node) parent.append(node);
  }
}

function block(token, ctx, depth) {
  switch (token.type) {
    case 'space':
    case 'def':
      return null;
    case 'heading': {
      const node = el(ctx, `h${token.depth}`);
      appendInlines(node, token.tokens, ctx, depth);
      node.setAttribute('id', slugify(plainText(token.tokens), ctx.slugs));
      return node;
    }
    case 'paragraph': {
      const node = el(ctx, 'p');
      appendInlines(node, token.tokens, ctx, depth);
      return node;
    }
    case 'text': // block-level text inside tight list items
      return inline(token, ctx, depth);
    case 'code': {
      const lang = (token.lang ?? '').split(/\s/)[0];
      const code = el(ctx, 'code', { class: LANGUAGE.test(lang) ? `language-${lang}` : null });
      code.textContent = token.text;
      const pre = el(ctx, 'pre');
      pre.append(code);
      return pre;
    }
    case 'blockquote': {
      const node = el(ctx, 'blockquote');
      appendBlocks(node, token.tokens, ctx, depth);
      return node;
    }
    case 'list':
      return list(token, ctx, depth);
    case 'table':
      return table(token, ctx, depth);
    case 'hr':
      return el(ctx, 'hr');
    case 'html':
      return rawHtml(token, ctx, true);
    case 'checkbox':
      return checkbox(token, ctx);
    default:
      return text(ctx, token.raw ?? token.text ?? '');
  }
}

function inline(token, ctx, depth) {
  switch (token.type) {
    case 'text':
      if (token.tokens) {
        const fragment = ctx.document.createDocumentFragment();
        appendInlines(fragment, token.tokens, ctx, depth);
        return fragment;
      }
      return text(ctx, decodeEntities(token.text));
    case 'escape':
      return text(ctx, token.text);
    case 'strong':
    case 'em':
    case 'del': {
      const node = el(ctx, token.type);
      appendInlines(node, token.tokens, ctx, depth);
      return node;
    }
    case 'codespan': {
      const node = el(ctx, 'code');
      node.textContent = token.text;
      return node;
    }
    case 'br':
      return el(ctx, 'br');
    case 'link':
      return link(token, ctx, depth);
    case 'image':
      return image(token, ctx);
    case 'html':
      return rawHtml(token, ctx, false);
    case 'checkbox':
      return checkbox(token, ctx);
    default:
      return text(ctx, token.raw ?? token.text ?? '');
  }
}

function list(token, ctx, depth) {
  const start = token.ordered && Number(token.start) !== 1 ? String(token.start) : null;
  const node = el(ctx, token.ordered ? 'ol' : 'ul', { start });
  for (const item of token.items) {
    const li = el(ctx, 'li', { class: item.task ? 'task-list-item' : null });
    appendBlocks(li, item.tokens, ctx, depth);
    node.append(li);
  }
  return node;
}

function checkbox(token, ctx) {
  // Read-only: the source file cannot be edited from here.
  return el(ctx, 'input', { type: 'checkbox', disabled: '', checked: token.checked ? '' : null });
}

function table(token, ctx, depth) {
  const cell = (tag, c) => {
    const node = el(ctx, tag, { class: c.align ? `mdf-align-${c.align}` : null });
    appendInlines(node, c.tokens, ctx, depth);
    return node;
  };
  const head = el(ctx, 'thead');
  const headRow = el(ctx, 'tr');
  for (const c of token.header) headRow.append(cell('th', c));
  head.append(headRow);
  const body = el(ctx, 'tbody');
  for (const row of token.rows) {
    const tr = el(ctx, 'tr');
    for (const c of row) tr.append(cell('td', c));
    body.append(tr);
  }
  const node = el(ctx, 'table');
  node.append(head);
  if (token.rows.length > 0) node.append(body);
  // Wrapper scrolls wide tables instead of widening the reading column.
  const wrapper = el(ctx, 'div', { class: 'mdf-table' });
  wrapper.append(node);
  return wrapper;
}

function link(token, ctx, depth) {
  const href = safeHref(decodeEntities(token.href ?? ''), ctx.baseUrl);
  if (href === null) {
    // Unsafe or unparseable target: keep the words, drop the link.
    const span = el(ctx, 'span', { class: 'mdf-link-blocked' });
    appendInlines(span, token.tokens, ctx, depth);
    return span;
  }
  const node = el(ctx, 'a', {
    href,
    title: token.title ? decodeEntities(token.title) : null,
    rel: 'noopener noreferrer',
    referrerpolicy: 'no-referrer',
  });
  ctx.inLink = true;
  appendInlines(node, token.tokens, ctx, depth);
  ctx.inLink = false;
  return node;
}

function image(token, ctx) {
  const alt = plainText(token.tokens);
  const decision = classifyImage(decodeEntities(token.href ?? ''), ctx);
  if (decision.kind === 'show') {
    return el(ctx, 'img', {
      src: decision.src,
      alt,
      title: token.title ? decodeEntities(token.title) : null,
      loading: 'lazy',
      decoding: 'async',
      referrerpolicy: 'no-referrer',
    });
  }
  // Blocked: show what the image was, and let the reader open it deliberately
  // (inside a link, e.g. a README badge, the link's own target wins).
  const label = `Image not loaded${alt ? `: ${alt}` : ''}`;
  const href = decision.href && !ctx.inLink ? safeHref(decision.href, ctx.baseUrl) : null;
  const node = href
    ? el(ctx, 'a', {
        href,
        class: 'mdf-img-blocked',
        rel: 'noopener noreferrer',
        referrerpolicy: 'no-referrer',
        title: href,
      })
    : el(ctx, 'span', { class: 'mdf-img-blocked' });
  node.append(text(ctx, label));
  return node;
}

function rawHtml(token, ctx, isBlock) {
  if (HTML_COMMENT.test(token.text)) return null;
  if (!isBlock) return text(ctx, token.text);
  const node = el(ctx, 'pre', { class: 'mdf-raw-html' });
  node.textContent = token.text;
  return node;
}

/** Plain text of inline tokens, for heading ids. */
function plainText(tokens = []) {
  return tokens
    .map((t) => {
      if (t.tokens) return plainText(t.tokens);
      if (t.type === 'html') return '';
      return decodeEntities(t.text ?? '');
    })
    .join('');
}
