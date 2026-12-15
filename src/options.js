import { applySettings } from './core/apply.js';
import { ensureFonts } from './core/fonts.js';
import { parse } from './core/parse.js';
import { render } from './core/render.js';
import {
  DEFAULTS,
  FONTS,
  LIMITS,
  loadSettings,
  MAX_EXTENSIONS,
  normalizeExtension,
  normalizeSettings,
  onSettingsChanged,
  saveSettings,
} from './core/settings.js';
import { grantedOrigins, originPattern } from './core/sites.js';
import { AUTO_THEMES, THEMES, themeVariables } from './core/themes.js';

const SAMPLE = `# Sample document

Body text with a [link](https://example.com), **bold**, *italic* and \`inline code\`.

> A quote, for good measure.

| Setting | Stored in |
|---------|-----------|
| Theme   | this browser only |

\`\`\`js
const greeting = 'hello';
\`\`\`
`;

const form = document.getElementById('settings');
const preview = document.getElementById('preview');
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
let current;

function themeOption(id, label, colours) {
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'theme';
  input.value = id;
  input.id = `theme-${id}`;

  const swatch = document.createElement('span');
  swatch.className = 'swatch';
  swatch.setAttribute('aria-hidden', 'true');
  for (const [name, value] of Object.entries(colours)) swatch.style.setProperty(name, value);

  const text = document.createElement('span');
  text.textContent = label;

  const option = document.createElement('label');
  option.className = 'theme';
  option.append(input, swatch, text);
  return option;
}

function buildForm() {
  const themes = document.getElementById('themes');
  const autoColours = {
    ...themeVariables(AUTO_THEMES.light),
    '--swatch-bg-2': THEMES[AUTO_THEMES.dark].bg,
  };
  themes.append(themeOption('auto', 'Match system', autoColours));
  for (const [id, theme] of Object.entries(THEMES)) {
    themes.append(themeOption(id, theme.label, themeVariables(id)));
  }

  const font = document.getElementById('font');
  for (const [id, { label }] of Object.entries(FONTS)) font.append(new Option(label, id));

  for (const name of ['fontSize', 'measure']) {
    const input = document.getElementById(name);
    Object.assign(input, {
      min: LIMITS[name].min,
      max: LIMITS[name].max,
      step: LIMITS[name].step,
    });
  }
}

function showSettings(settings) {
  current = settings;
  form.elements.theme.value = settings.theme;
  form.elements.font.value = settings.font;
  form.elements.fontSize.value = settings.fontSize;
  form.elements.measure.value = settings.measure;
  form.elements.fullWidth.checked = settings.fullWidth;
  form.elements.remoteImages.checked = settings.remoteImages;
  showExtensions(settings.extraExtensions);
  showDerived(settings);
}

// Everything that follows from the settings but is not a form value.
function showDerived(settings) {
  form.elements.measure.disabled = settings.fullWidth;
  document.getElementById('fontSize-value').value = `${settings.fontSize}px`;
  document.getElementById('measure-value').value = settings.fullWidth
    ? 'full'
    : `${settings.measure} characters`;
  ensureFonts(document, settings.font, chrome.runtime.getURL);
  applySettings(preview, settings, darkQuery.matches);
}

function readForm() {
  const e = form.elements;
  return {
    theme: e.theme.value,
    font: e.font.value,
    fontSize: Number(e.fontSize.value),
    measure: Number(e.measure.value),
    fullWidth: e.fullWidth.checked,
    remoteImages: e.remoteImages.checked,
  };
}

async function showSites() {
  const list = document.getElementById('sites');
  const origins = await grantedOrigins();
  list.replaceChildren(
    ...origins.map((origin) => {
      const name = document.createElement('span');
      name.textContent = origin.replace(/\/\*$/, '');
      const revoke = document.createElement('button');
      revoke.type = 'button';
      revoke.textContent = 'Remove';
      revoke.setAttribute('aria-label', `Remove ${name.textContent}`);
      revoke.addEventListener('click', () => chrome.permissions.remove({ origins: [origin] }));
      const item = document.createElement('li');
      item.append(name, revoke);
      return item;
    }),
  );
  document.getElementById('sites-empty').hidden = origins.length > 0;
}

function setUpSites() {
  const input = document.getElementById('site');
  const error = document.getElementById('site-error');
  const grant = () => {
    const pattern = originPattern(input.value);
    error.hidden = pattern !== null;
    if (pattern === null) {
      error.textContent =
        'Enter a site such as s3.example.com, or a link to a file on it. A host with no dot needs http:// in front; Unicode hosts must be punycode (xn--).';
      return;
    }
    // Must run inside the click: Chrome only shows the prompt for a user gesture.
    chrome.permissions.request({ origins: [pattern] }).then(
      (granted) => {
        if (granted) input.value = '';
      },
      (reason) => {
        error.textContent = `Could not ask for access to ${pattern}: ${reason?.message ?? reason}`;
        error.hidden = false;
      },
    );
  };
  document.getElementById('site-grant').addEventListener('click', grant);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      grant();
    }
  });
  chrome.permissions.onAdded.addListener(showSites);
  chrome.permissions.onRemoved.addListener(showSites);
  showSites();
}

function showExtensions(list) {
  document.getElementById('exts').replaceChildren(
    ...list.map((ext) => {
      const name = document.createElement('span');
      name.textContent = ext;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove ${ext}`);
      remove.addEventListener('click', () =>
        saveExtensions((current?.extraExtensions ?? []).filter((e) => e !== ext)),
      );
      const item = document.createElement('li');
      item.append(name, remove);
      return item;
    }),
  );
  document.getElementById('exts-empty').hidden = list.length > 0;
}

function saveExtensions(list) {
  const error = document.getElementById('ext-error');
  return saveSettings({ extraExtensions: list })
    .then((saved) => {
      current = saved;
      showExtensions(saved.extraExtensions);
    })
    .catch((reason) => {
      error.textContent = `Could not save: ${reason?.message ?? reason}`;
      error.hidden = false;
    });
}

function setUpExtensions() {
  const input = document.getElementById('ext');
  const error = document.getElementById('ext-error');
  const add = async () => {
    if (!current) return; // the settings are still loading
    const ext = normalizeExtension(input.value);
    const list = current.extraExtensions;
    error.hidden = true;
    if (ext === null) {
      error.textContent =
        'Enter an ending of 1 to 10 letters or digits, such as txt. The Markdown endings are always on.';
      error.hidden = false;
    } else if (!list.includes(ext) && list.length >= MAX_EXTENSIONS) {
      error.textContent = `At most ${MAX_EXTENSIONS} file types.`;
      error.hidden = false;
    } else {
      if (!list.includes(ext)) await saveExtensions([...list, ext]);
      if (error.hidden) input.value = '';
    }
  };
  document.getElementById('ext-add').addEventListener('click', add);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      add();
    }
  });
}

async function showFileAccess() {
  const allowed = await chrome.extension.isAllowedFileSchemeAccess();
  document.getElementById('file-access').textContent = allowed
    ? 'Local Markdown files open rendered.'
    : 'To render local Markdown files, open the extensions page, choose Details for md-formatter, and turn on “Allow access to file URLs”.';
}

async function main() {
  buildForm();
  const doc = document.createElement('main');
  doc.className = 'mdf-doc';
  doc.append(render(parse(SAMPLE).tokens, { document, baseUrl: location.href }));
  preview.append(doc);
  document.documentElement.setAttribute('data-mdf', '');

  setUpSites();
  setUpExtensions();
  showFileAccess();

  // Apply the form as it is now and save it. Echoes of our own saves are not
  // written back into the form: a late one would move a slider being dragged.
  // An identical write fires no onChanged, so it must not be recorded.
  const ownWrites = new Map();
  let stored;
  const forget = (key) => {
    const left = (ownWrites.get(key) ?? 0) - 1;
    if (left > 0) ownWrites.set(key, left);
    else ownWrites.delete(key);
  };
  form.addEventListener('input', () => {
    // The list has its own buttons and is never written from the form, so a form
    // save cannot bring back a list that another tab has since changed.
    current = normalizeSettings({ ...readForm(), extraExtensions: current.extraExtensions });
    showDerived(current);
    const key = JSON.stringify(current);
    if (key === stored) return;
    stored = key;
    ownWrites.set(key, (ownWrites.get(key) ?? 0) + 1);
    const { extraExtensions: _kept, ...fromForm } = current;
    saveSettings(fromForm).catch((error) => {
      forget(key);
      console.warn('md-formatter: could not save', error);
    });
  });
  onSettingsChanged((next) => {
    const key = JSON.stringify(next);
    if (ownWrites.has(key)) {
      forget(key);
      return;
    }
    stored = key;
    showSettings(next);
  });
  darkQuery.addEventListener('change', () => showSettings(current));

  const loaded = await loadSettings().catch(() => DEFAULTS);
  stored = JSON.stringify(loaded);
  showSettings(loaded);
}

main().catch((error) => {
  console.warn('md-formatter: could not load settings', error);
  showSettings(DEFAULTS);
});
