import { applySettings } from './core/apply.js';
import { ensureFonts } from './core/fonts.js';
import { hasMarkdownSuffix, isRawTextDocument } from './core/guard.js';
import { parse } from './core/parse.js';
import { render } from './core/render.js';
import { loadSettings, onSettingsChanged } from './core/settings.js';
import contentCss from './styles/content.css';
import { mount } from './ui/mount.js';

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

const CLAIM = 'data-mdf-claimed';

// Each injection re-runs this file, so the sheet is marked rather than kept
// in a variable; a retry after a failure then adds no second copy. The mark
// lives on this isolated world's wrapper, which the page cannot see.
function addStylesheet(doc) {
  if (doc.adoptedStyleSheets.some((s) => s.mdfContent)) return;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(contentCss);
  sheet.mdfContent = true;
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
}

function style(root, settings) {
  ensureFonts(document, settings.font, chrome.runtime.getURL);
  applySettings(root, settings, darkQuery.matches);
}

function renderInto(document, source, settings) {
  const parsed = parse(source);
  if (parsed.tooLarge) return null; // Leave very large files as plain text.
  return render(parsed.tokens, {
    document,
    baseUrl: location.href,
    remoteImages: settings.remoteImages,
  });
}

async function run() {
  const root = document.documentElement;
  // Top frame only, and only once per document. The claim is taken before the
  // first await, so two injections running at once cannot both render.
  if (window.top !== window || root.hasAttribute('data-mdf') || root.hasAttribute(CLAIM)) return;
  // Only the shape of the page is checked before the claim; whether its name
  // is one to render depends on the settings, read below. The claim lasts one
  // storage read on a plain-text page, which is a document with no page script.
  if (!isRawTextDocument(document)) return;
  root.setAttribute(CLAIM, '');

  const source = document.body.firstElementChild.textContent;
  let settings;
  let main;

  // Listen before the first read so a change made meanwhile is not lost.
  // Restyle live, and re-render only when the image policy changed.
  onSettingsChanged((next) => {
    if (!main) {
      settings = next;
      return;
    }
    if (next.remoteImages !== settings.remoteImages) {
      const updated = renderInto(document, source, next);
      if (updated) main.replaceChildren(updated);
    }
    settings = next;
    style(root, settings);
  });

  try {
    const loaded = await loadSettings();
    settings ??= loaded;
    if (!hasMarkdownSuffix(location.pathname, settings.extraExtensions)) return;
    const fragment = renderInto(document, source, settings);
    if (!fragment) return;

    // The stylesheet is added only here, after the guard, so other pages on
    // an allowed site cannot detect the extension through its rules.
    addStylesheet(document);
    // Style first, then reveal, so the default colours never flash.
    style(root, settings);
    main = mount(document, fragment);
  } finally {
    // A run that did not render releases the page, so Render once can retry.
    if (!main) root.removeAttribute(CLAIM);
  }

  darkQuery.addEventListener('change', () => style(root, settings));
}

run().catch((error) => {
  // Any failure leaves the browser's plain-text view untouched.
  console.warn('md-formatter: could not render this file', error);
});
