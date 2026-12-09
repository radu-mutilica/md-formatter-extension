import { ensureIconHint, installIconHint } from './core/hint.js';
import { reloadPendingTab } from './core/pending.js';
import { syncRegistrations } from './core/sites.js';

function report(what) {
  return (error) => console.error(`md-formatter: ${what} failed`, error);
}

function resync() {
  return syncRegistrations().catch(report('site sync'));
}

chrome.runtime.onInstalled.addListener(() => {
  resync();
  installIconHint().catch(report('icon hint'));
});
chrome.runtime.onStartup.addListener(() => {
  resync();
  ensureIconHint().catch(report('icon hint'));
});
// A site granted from the popup: register it, then reload the tab it came from.
chrome.permissions.onAdded.addListener(() =>
  resync().then(reloadPendingTab).catch(report('reload')),
);
chrome.permissions.onRemoved.addListener(resync);
