// Per-site opt-in: content scripts for http(s) run only on origins the user has
// granted from the options page. Registrations are rebuilt from the granted
// permissions, which are the single source of truth.

import { loadSettings } from './settings.js';

const SCRIPT_ID = 'md-formatter-sites';
const FILE_SCRIPT_ID = 'md-formatter-files';
const LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const HOST = new RegExp(`^${LABEL}(?:\\.${LABEL})*$`);
// Bare input: a host, optionally with a port and a path. "javascript:1" fits
// this shape too, so a bare single-label host must be localhost.
const BARE = /^([^/?#:]+)(?::\d{1,5})?(?:[/?#].*)?$/;
const LOCAL = /^(?:localhost|127(?:\.\d{1,3}){3})$/;
// Two-label public suffixes such as co.uk or com.au. A heuristic, not the
// public suffix list; the browser's permission prompt still shows the pattern.
const SECOND_LEVEL_SUFFIX = /^(?:ac|co|com|edu|gov|ne|net|or|org)\.[a-z]{2}$/;

function wildcardOk(domain) {
  const labels = domain.split('.');
  return labels.length >= 2 && /^[a-z]+$/.test(labels.at(-1)) && !SECOND_LEVEL_SUFFIX.test(domain);
}

/**
 * Turns what a user types (a host, or any URL on the site) into a host match
 * pattern, e.g. "s3.example.com" or a full presigned URL -> "https://s3.example.com/*".
 * Bare hosts get https, except localhost; an http:// URL keeps http. A leading
 * "*." covers the subdomains of a registrable domain. Returns null for anything else.
 * @param {string} input
 */
export function originPattern(input) {
  const value = input.trim().toLowerCase();
  let scheme;
  let host;
  const url = value.match(/^(https?):\/\/([^/?#]*)/);
  if (url) {
    scheme = url[1];
    host = url[2].replace(/:\d{1,5}$/, '');
  } else {
    const bare = value.match(BARE);
    if (!bare) return null;
    host = bare[1];
    if (!host.includes('.') && host !== 'localhost') return null;
    scheme = LOCAL.test(host) ? 'http' : 'https';
  }
  const wildcard = host.startsWith('*.');
  const domain = wildcard ? host.slice(2) : host;
  if (domain.length > 253 || !HOST.test(domain)) return null;
  if (wildcard && !wildcardOk(domain)) return null;
  return `${scheme}://${host}/*`;
}

/**
 * Local-file match patterns for the extensions the user added. The manifest's
 * own script covers .md and .markdown; match paths are case-sensitive, so both
 * cases are listed.
 * @param {readonly string[]} extra such as [".txt"]
 */
export function fileMatches(extra) {
  return [...new Set(extra.flatMap((e) => [e, e.toUpperCase()]))].map((e) => `file:///*${e}`);
}

/** Granted http(s) origins, sorted. */
export async function grantedOrigins() {
  const { origins = [] } = await chrome.permissions.getAll();
  return origins.filter((o) => /^https?:\/\//.test(o)).sort();
}
let queue = Promise.resolve();

/**
 * Makes the registered content script match exactly the granted origins.
 * Calls are serialised: overlapping events (install, startup, several grants
 * in a row) would otherwise race and leave stale or duplicate registrations.
 */
export function syncRegistrations() {
  queue = queue.then(sync, sync);
  return queue;
}

async function sync() {
  await syncScript(SCRIPT_ID, await grantedOrigins());
  await syncScript(FILE_SCRIPT_ID, fileMatches((await loadSettings()).extraExtensions));
}

async function syncScript(id, matches) {
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });

  if (matches.length === 0) {
    if (existing.length > 0) await chrome.scripting.unregisterContentScripts({ ids: [id] });
    return;
  }
  const script = {
    id,
    matches,
    js: ['content.js'],
    runAt: 'document_idle',
    persistAcrossSessions: true,
  };
  // Versions before 0.2.1 registered content.css too, and an update keeps
  // properties it is not given, so replace such a registration once.
  if (existing[0]?.css?.length) {
    await chrome.scripting.unregisterContentScripts({ ids: [id] });
    existing.length = 0;
  }
  // Update in place, so there is never a moment with no script registered.
  if (existing.length > 0) await chrome.scripting.updateContentScripts([script]);
  else await chrome.scripting.registerContentScripts([script]);
}
