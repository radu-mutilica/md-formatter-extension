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

// Hint updates run one after another: removing and adding the rule must not interleave.
let hintQueue = Promise.resolve();
const installHint = () => {
  const run = async () => installIconHint(undefined, await extensions());
  hintQueue = hintQueue.then(run, run);
  return hintQueue;
};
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
// File types added or removed in the settings: the icon hint follows the list.
// Other settings change often (a slider), so only a change to the list does any work.
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !changes[STORAGE_KEY]) return;
  if (listOf(changes[STORAGE_KEY].oldValue) === listOf(changes[STORAGE_KEY].newValue)) return;
  await installHint().catch(report('icon hint'));
});
