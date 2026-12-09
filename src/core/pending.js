// The tab to reload once the user grants a site from the popup. Chrome may
// close the popup while its permission prompt is open, so the background
// worker does the reload when the grant arrives. Kept in session storage:
// memory only, cleared when the browser closes.
import { originPattern } from './sites.js';

const KEY = 'pendingReload';
// A grant much later (say, from the settings page) must not reload the tab.
export const PENDING_TTL_MS = 5 * 60_000;

/** @param {number} tabId @param {string} origin a match pattern such as https://host/* */
export function rememberPendingReload(tabId, origin, api = chrome) {
  return api.storage.session.set({ [KEY]: { tabId, origin, at: Date.now() } });
}

export function forgetPendingReload(api = chrome) {
  return api.storage.session.remove(KEY);
}

/**
 * Reloads the remembered tab if its site is now granted, the request is
 * recent, and the tab still shows that site; forgets it either way.
 */
export async function reloadPendingTab(api = chrome, now = Date.now()) {
  const { [KEY]: pending } = await api.storage.session.get(KEY);
  if (!pending) return false;
  await api.storage.session.remove(KEY);
  const { tabId, origin, at } = pending;
  if (!Number.isInteger(tabId) || typeof origin !== 'string' || typeof at !== 'number')
    return false;
  if (now - at > PENDING_TTL_MS || now < at) return false;
  if (!(await api.permissions.contains({ origins: [origin] }))) return false;
  const tab = await api.tabs.get(tabId).catch(() => null); // the tab may be gone
  if (!tab?.url || originPattern(tab.url) !== origin) return false; // it moved on
  await api.tabs.reload(tabId).catch(() => {});
  return true;
}
