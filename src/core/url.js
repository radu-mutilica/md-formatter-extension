// URL policy for links and images. Every URL from Markdown passes through here
// before it reaches the DOM.

const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const DATA_IMAGE = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]*$/i;
const IMAGE_FILE = /\.(?:png|jpe?g|gif|webp|svg|avif)$/i;

/**
 * Returns a safe absolute href, or null if the link must be rendered as text.
 * Allowed: http, https, mailto, same-document fragments, and file: links from
 * a file: document.
 * @param {string} raw
 * @param {string} baseUrl the document URL
 */
export function safeHref(raw, baseUrl) {
  const value = raw.trim();
  if (value === '') return null;
  if (value.startsWith('#')) return value;
  let url;
  try {
    url = new URL(value, baseUrl);
  } catch {
    return null;
  }
  if (LINK_PROTOCOLS.has(url.protocol)) return url.href;
  if (url.protocol === 'file:' && new URL(baseUrl).protocol === 'file:' && isLocalPath(url)) {
    return url.href;
  }
  return null;
}

/**
 * Decides whether an image may load. Remote images are blocked by default:
 * loading one would tell its server that, and from where, the file was read.
 * @param {string} raw
 * @param {{ baseUrl: string, remoteImages: boolean }} ctx
 * @returns {{ kind: 'show', src: string } | { kind: 'blocked', href: string | null }}
 */
export function classifyImage(raw, { baseUrl, remoteImages }) {
  const value = raw.trim();
  if (DATA_IMAGE.test(value)) return { kind: 'show', src: value };
  let url;
  try {
    url = new URL(value, baseUrl);
  } catch {
    return { kind: 'blocked', href: null };
  }
  if (isLocalImage(url, baseUrl)) return { kind: 'show', src: url.href };
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    return remoteImages ? { kind: 'show', src: url.href } : { kind: 'blocked', href: url.href };
  }
  return { kind: 'blocked', href: null };
}

/**
 * A local image next to a local document. Anything that could reach the
 * network is refused: a host (file://server/...), a path starting with "//"
 * (Windows turns it into a \\server UNC path and connects over SMB), and
 * backslashes. Only image file extensions, so devices such as /dev/zero are out.
 */
function isLocalImage(url, baseUrl) {
  if (url.protocol !== 'file:' || new URL(baseUrl).protocol !== 'file:') return false;
  return isLocalPath(url) && IMAGE_FILE.test(url.pathname);
}

/** A file: URL on this machine, never a network share (see isLocalImage). */
function isLocalPath(url) {
  if (url.host !== '' || url.pathname.startsWith('//')) return false;
  return !/\\|%5c|%2f|%3f/i.test(url.pathname); // %3f: Windows \\?\ and \\??\ prefixes
}

/**
 * GitHub-style heading id, de-duplicated within one document.
 * @param {string} text
 * @param {Map<string, true>} seen ids already used in this document
 */
export function slugify(text, seen) {
  const base =
    text
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/\s/g, '-') || 'section';
  // `seen` maps each used id to the last suffix tried for it as a base, so
  // many equal headings cost linear time, not quadratic.
  let id = base;
  if (seen.has(base)) {
    let n = seen.get(base);
    do id = `${base}-${++n}`;
    while (seen.has(id));
    seen.set(base, n);
  }
  seen.set(id, 0);
  return id;
}
