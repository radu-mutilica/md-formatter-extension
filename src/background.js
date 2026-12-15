import { ensureIconHint, installIconHint } from './core/hint.js';
import { reloadPendingTab } from './core/pending.js';
import { loadSettings, normalizeSettings, STORAGE_KEY } from './core/settings.js';
import { syncRegistrations } from './core/sites.js';

function report(what) {
  return (error) => console.error(`md-formatter: ${what} failed`, error);
}

function resync() {
  return syncRegistrations().catch(report('site sync'));
}

const listOf = (stored) => JSON.stringify(normalizeSettings(stored).extraExtensions);

async function extensions() {
  return (await loadSettings()).extraExtensions;
}

const installHint = async () => installIconHint(undefined, await extensions());
const ensureHint = async () => ensureIconHint(undefined, await extensions());

chrome.runtime.onInstalled.addListener(() => {
  resync();
  installHint().catch(report('icon hint'));
});
chrome.runtime.onStartup.addListener(() => {
  resync();
  ensureHint().catch(report('icon hint'));
});
// A site granted from the popup: register it, then reload the tab it came from.
chrome.permissions.onAdded.addListener(() =>
  resync().then(reloadPendingTab).catch(report('reload')),
);
chrome.permissions.onRemoved.addListener(resync);
// File types added or removed in the settings. Other settings change often (a
// slider), so only a change to the list does any work.
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !changes[STORAGE_KEY]) return;
  if (listOf(changes[STORAGE_KEY].oldValue) === listOf(changes[STORAGE_KEY].newValue)) return;
  await resync();
  await installHint().catch(report('icon hint'));
});
