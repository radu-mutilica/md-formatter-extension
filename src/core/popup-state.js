// What the toolbar popup offers for a tab, decided from facts the popup has
// gathered. Pure, so it is unit-tested without a browser.
import { hasMarkdownSuffix } from './guard.js';
import { originPattern } from './sites.js';

/**
 * @param {string | undefined} url the tab's URL (undefined if not readable)
 * @param {readonly string[]} [extra] extensions the user added, such as ".txt"
 * @returns {{ kind: 'web', host: string, pattern: string | null } | { kind: 'file' } | { kind: 'other' }}
 *   pattern is null for addresses that cannot be allowed (IPv6, a trailing dot)
 */
export function classifyTab(url, extra = []) {
  let parsed;
  try {
    parsed = new URL(url ?? '');
  } catch {
    return { kind: 'other' };
  }
  if (!hasMarkdownSuffix(parsed.pathname, extra)) return { kind: 'other' };
  if (parsed.protocol === 'file:') return { kind: 'file' };
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { kind: 'other' };
  const pattern = originPattern(`${parsed.protocol}//${parsed.host}/`);
  return { kind: 'web', host: parsed.hostname, pattern };
}

/**
 * @param {{ granted: boolean, page: { rendered: boolean, raw: boolean } | null }} facts
 *   page is null when the tab could not be inspected
 * @returns {'allow' | 'render' | 'rendered' | 'not-markdown'}
 */
export function webState({ granted, page }) {
  if (page?.rendered) return 'rendered';
  if (page && !page.raw) return 'not-markdown'; // e.g. a GitHub page for a .md file
  return granted ? 'render' : 'allow';
}

/**
 * The message after Remove. Chrome resolves permissions.remove() with true
 * even when nothing was removed, so the popup checks again afterwards.
 * @param {string} host @param {boolean} stillGranted
 */
export function removeMessage(host, stillGranted) {
  return stillGranted
    ? `${host} is allowed by a wider rule. Remove it in Settings.`
    : `${host} removed. Reload the tab to see the plain text.`;
}
