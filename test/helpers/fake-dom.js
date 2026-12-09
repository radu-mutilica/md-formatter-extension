// The smallest DOM the renderer needs. It deliberately has no innerHTML,
// outerHTML or insertAdjacentHTML, so a renderer that tried to use an HTML
// string sink would fail here rather than in a browser. It also refuses any
// element or attribute outside the renderer's allowlist, so every unit test
// enforces the allowlist, not only the security corpus.

export const ALLOWED_TAGS = new Set([
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'P',
  'EM',
  'STRONG',
  'DEL',
  'CODE',
  'PRE',
  'BR',
  'HR',
  'BLOCKQUOTE',
  'UL',
  'OL',
  'LI',
  'INPUT',
  'DIV',
  'TABLE',
  'THEAD',
  'TBODY',
  'TR',
  'TH',
  'TD',
  'A',
  'IMG',
  'SPAN',
]);
export const ALLOWED_ATTRS = new Set([
  'id',
  'class',
  'href',
  'title',
  'rel',
  'referrerpolicy',
  'src',
  'alt',
  'loading',
  'decoding',
  'type',
  'disabled',
  'checked',
  'start',
]);

class Node {
  constructor() {
    this.childNodes = [];
  }
  append(...nodes) {
    for (const node of nodes) {
      if (node instanceof Fragment) this.childNodes.push(...node.childNodes.splice(0));
      else if (node instanceof Node) this.childNodes.push(node);
      else throw new TypeError(`append() only takes nodes, got ${typeof node}`);
    }
  }
  get textContent() {
    return this.childNodes.map((n) => n.textContent).join('');
  }
  set textContent(value) {
    this.childNodes = [new Text(String(value))];
  }
}

class Text extends Node {
  constructor(data) {
    super();
    this.data = data;
  }
  get textContent() {
    return this.data;
  }
}

class Fragment extends Node {}

class Element extends Node {
  constructor(tagName) {
    super();
    this.tagName = tagName.toUpperCase();
    if (!ALLOWED_TAGS.has(this.tagName)) throw new Error(`element <${tagName}> not allowed`);
    this.attributes = new Map();
  }
  setAttribute(name, value) {
    if (!ALLOWED_ATTRS.has(name)) throw new Error(`attribute ${name} not allowed`);
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }
}

export function createDocument() {
  return {
    createElement: (tag) => new Element(tag),
    createTextNode: (data) => new Text(String(data)),
    createDocumentFragment: () => new Fragment(),
  };
}

const escapeText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s) => escapeText(s).replace(/"/g, '&quot;');
const VOID = new Set(['BR', 'HR', 'IMG', 'INPUT']);

/** Serialises a fake node to HTML, for readable assertions. */
export function toHtml(node) {
  if (node instanceof Text) return escapeText(node.data);
  const inner = node.childNodes.map(toHtml).join('');
  if (!(node instanceof Element)) return inner;
  const tag = node.tagName.toLowerCase();
  const attrs = [...node.attributes].map(([k, v]) =>
    v === '' ? ` ${k}` : ` ${k}="${escapeAttr(v)}"`,
  );
  return VOID.has(node.tagName)
    ? `<${tag}${attrs.join('')}>`
    : `<${tag}${attrs.join('')}>${inner}</${tag}>`;
}

/** Yields every element in the tree. */
export function* elements(node) {
  if (node instanceof Element) yield node;
  for (const child of node.childNodes) yield* elements(child);
}
