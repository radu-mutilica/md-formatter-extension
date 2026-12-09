// Viewer page: renders a Markdown file the reader opens, drops or pastes.
// The text is read with File.text() in this tab; the page's CSP forbids any
// connection, so nothing it renders can reach the network.
import { applySettings } from './core/apply.js';
import { ensureFonts } from './core/fonts.js';
import { MAX_BYTES, parse } from './core/parse.js';
import { render } from './core/render.js';
import { loadSettings, onSettingsChanged } from './core/settings.js';

const doc = document.getElementById('doc');
const empty = document.getElementById('empty');
const error = document.getElementById('error');
const root = document.documentElement;
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
let settings;

function style() {
  ensureFonts(document, settings.font, chrome.runtime.getURL);
  applySettings(root, settings, darkQuery.matches);
}

let opened = 0; // so a slow read cannot replace a later file

function plain(text) {
  const pre = document.createElement('pre');
  pre.textContent = text;
  return pre;
}

function show(text, name) {
  opened += 1;
  let content;
  try {
    const parsed = parse(text);
    content = parsed.tooLarge
      ? plain(text)
      : render(parsed.tokens, { document, baseUrl: location.href });
  } catch (err) {
    console.warn('md-formatter: could not render this file', err);
    content = plain(text);
  }
  doc.replaceChildren(content);
  doc.hidden = false;
  empty.hidden = true;
  error.hidden = true;
  root.setAttribute('data-mdf', '');
  document.title = doc.querySelector('h1')?.textContent || name || 'md-formatter viewer';
}

function refuse(name) {
  error.textContent = `${name} is too large to open here (the limit is ${MAX_BYTES / 1e6} million characters).`;
  error.hidden = false;
}

async function openFile(file) {
  if (!file) return;
  // Refuse before reading: File.text() would load all of it into memory. A
  // character is at most 2 bytes of UTF-16 here, so this never refuses a file
  // parse would accept; parse's own length check is the exact one.
  const ticket = ++opened; // also cancels an earlier read, even if this file is refused
  if (file.size > MAX_BYTES * 2) return refuse(file.name);
  let text;
  try {
    text = await file.text();
  } catch {
    if (ticket !== opened) return;
    error.textContent = `${file.name} could not be read.`;
    error.hidden = false;
    return;
  }
  if (ticket !== opened) return;
  if (text.length > MAX_BYTES) return refuse(file.name);
  show(text, file.name);
}

function setUp() {
  document.getElementById('file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // so choosing the same file again fires 'change'
    openFile(file);
  });

  const pasteArea = document.getElementById('paste-area');
  const toggle = document.getElementById('paste-toggle');
  toggle.addEventListener('click', () => {
    pasteArea.hidden = !pasteArea.hidden;
    toggle.setAttribute('aria-expanded', String(!pasteArea.hidden));
    if (!pasteArea.hidden) document.getElementById('paste').focus();
  });
  document.getElementById('paste-render').addEventListener('click', () => {
    show(document.getElementById('paste').value, 'Pasted text');
    pasteArea.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  });

  // On window, so a drop anywhere (even below a short page) is caught rather
  // than making the browser navigate to the file.
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    root.classList.add('dragging');
  });
  window.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) root.classList.remove('dragging'); // left the window
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    root.classList.remove('dragging');
    openFile(e.dataTransfer.files[0]);
  });
}

async function main() {
  setUp();
  settings = await loadSettings();
  style();
  // Rendering does not depend on settings (remote images stay blocked here),
  // so a change only restyles; scroll position and title are kept.
  onSettingsChanged((next) => {
    settings = next;
    style();
  });
  darkQuery.addEventListener('change', style);
}

main().catch((err) => console.warn('md-formatter: viewer setup failed', err));
