// Toolbar popup. Opening it is a click on the extension, so Chrome lends it
// the current tab (activeTab): its address, and the right to inject into it
// until the tab navigates. Nothing is read from a tab without that click.
import { forgetPendingReload, rememberPendingReload } from './core/pending.js';
import { classifyTab, removeMessage, webState } from './core/popup-state.js';
import { loadSettings } from './core/settings.js';

const message = document.getElementById('message');
const actions = document.getElementById('actions');
const errorBox = document.getElementById('error');

function say(text) {
  message.textContent = text;
}

function showError(text) {
  errorBox.textContent = text;
  errorBox.hidden = false;
}

function button(label, onClick, primary = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (primary) b.className = 'primary';
  b.addEventListener('click', onClick);
  actions.append(b);
  return b;
}

/**
 * Whether the page is a raw Markdown file and whether it is rendered; null if
 * not readable. The injected function must be self-contained, so it repeats
 * the content-type and single-<pre> test of core/guard.js.
 */
async function inspect(tabId) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const body = document.body;
        return {
          rendered: document.documentElement.hasAttribute('data-mdf'),
          raw:
            ['text/markdown', 'text/x-markdown', 'text/plain'].includes(document.contentType) &&
            body?.childElementCount === 1 &&
            body.firstElementChild.tagName === 'PRE',
        };
      },
    });
    return result;
  } catch {
    return null;
  }
}

/** Renders the tab; resolves true if the page is now rendered. */
async function renderNow(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  // content.js finishes asynchronously (it reads the settings first).
  for (let i = 0; i < 20; i++) {
    if ((await inspect(tabId))?.rendered) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}

function renderButton(tabId, label, primary) {
  button(
    label,
    (event) => {
      // A second click while this one runs would inject a second time.
      const b = event.currentTarget;
      b.disabled = true;
      return renderNow(tabId)
        .then((ok) => {
          if (ok) return window.close();
          showError('This file is too large or too complex to render, so it stays plain text.');
          b.disabled = false;
        })
        .catch(() => {
          showError('This tab could not be rendered.');
          b.disabled = false;
        });
    },
    primary,
  );
}

function allowButton(tabId, host, pattern) {
  button(
    `Allow ${host}`,
    () => {
      // The request must run inside the click. The background worker
      // reloads the tab once the grant arrives, even if this popup closes.
      rememberPendingReload(tabId, pattern);
      chrome.permissions
        .request({ origins: [pattern] })
        .then((ok) => {
          if (ok) return window.close();
          forgetPendingReload();
          say(`${host} was not allowed.`);
        })
        .catch(() => {
          forgetPendingReload();
          showError(`Could not ask for access to ${host}.`);
        });
    },
    true,
  );
}

async function showWeb(tabId, { host, pattern }) {
  const granted = pattern ? await chrome.permissions.contains({ origins: [pattern] }) : false;
  const state = webState({ granted, page: await inspect(tabId) });

  if (state === 'allow') {
    if (pattern) {
      say(`Render Markdown files from ${host}?`);
      allowButton(tabId, host, pattern);
    } else {
      say('This address cannot be allowed as a site, but this tab can be rendered.');
    }
    renderButton(tabId, 'Render once', !pattern);
  } else if (state === 'render') {
    say(`${host} is allowed. This tab was opened before that.`);
    renderButton(tabId, 'Render', true);
  } else if (state === 'rendered' && granted) {
    say(`Markdown files from ${host} are rendered.`);
    button(`Remove ${host}`, async () => {
      await chrome.permissions.remove({ origins: [pattern] }).catch(() => false);
      const stillGranted = await chrome.permissions.contains({ origins: [pattern] });
      actions.replaceChildren();
      if (stillGranted) showError(removeMessage(host, true));
      else say(removeMessage(host, false));
    });
  } else if (state === 'rendered') {
    say('Rendered for this tab only.');
    if (pattern) allowButton(tabId, host, pattern);
  } else {
    say(
      'This page is a web page about a Markdown file, not the raw file, so there is nothing to render.',
    );
  }
}

async function showFile(tabId) {
  if (!(await chrome.extension.isAllowedFileSchemeAccess())) {
    say('To render local files, turn on "Allow access to file URLs" for md-formatter.');
    button(
      'Open extension details',
      () => chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` }),
      true,
    );
    return;
  }
  const page = await inspect(tabId);
  if (page?.raw && !page.rendered) {
    // The content script already acted on every file type it is set to render, so a raw
    // page left here has a type that is not on the list.
    say('This file was not rendered automatically.');
    renderButton(tabId, 'Render', true);
  } else {
    say('Local Markdown files render automatically.');
  }
}

async function main() {
  document.getElementById('settings').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });
  document.getElementById('viewer').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') });
    window.close();
  });

  // ?tab= lets the end-to-end tests point the popup at a tab; Chrome opens it
  // without. popup.html is not web-accessible, so no web page can open it.
  const fromQuery = Number(new URLSearchParams(location.search).get('tab'));
  const tab = fromQuery
    ? await chrome.tabs.get(fromQuery)
    : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  const { extraExtensions } = await loadSettings();
  const target = classifyTab(tab?.url, extraExtensions);

  if (target.kind === 'web') await showWeb(tab.id, target);
  else if (target.kind === 'file') await showFile(tab.id);
  else say('Open a Markdown file (.md) to render it. More file types can be added in Settings.');
}

main().catch((error) => {
  console.error('md-formatter popup', error);
  showError('Something went wrong. Settings still work.');
});
