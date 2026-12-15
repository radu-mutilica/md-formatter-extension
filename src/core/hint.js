// Toolbar icon hint. Chrome itself matches each tab's URL against these rules
// and swaps the icon, so the extension never learns which pages you visit.
// pathSuffix looks at the path only, so presigned links with a query match.

import { MARKDOWN_SUFFIXES } from './guard.js';

// The paths of assets/icons/icon.svg (a 128 x 128 viewBox).
export const LETTER_M = 'M17 88 V40 H31 L46 64 L61 40 H75 V88 H63 V62 L51 80 H41 L29 62 V88 Z';
export const ARROW = 'M91 46 H103 V72 H110 L97 88 L84 72 H91 Z';
const HIGHLIGHT = '#1f6feb';

/** PageStateMatcher options for http(s) URLs that look like Markdown files. */
export function hintConditions(extra = []) {
  const suffixes = [...MARKDOWN_SUFFIXES, ...extra].flatMap((s) => [s, s.toUpperCase()]);
  return suffixes.map((pathSuffix) => ({ pageUrl: { schemes: ['http', 'https'], pathSuffix } }));
}

/** The toolbar icon on a blue background, as ImageData (all SetIcon accepts). */
export function drawHighlightedIcon(size) {
  const canvas = new OffscreenCanvas(size, size);
  const g = canvas.getContext('2d');
  g.scale(size / 128, size / 128);
  g.fillStyle = HIGHLIGHT;
  g.beginPath();
  g.roundRect(0, 0, 128, 128, 28);
  g.fill();
  g.fillStyle = '#ffffff';
  g.fill(new Path2D(LETTER_M));
  g.fill(new Path2D(ARROW));
  return g.getImageData(0, 0, size, size);
}

/** Replaces the icon-hint rule. Rules persist, so this runs on install, update and when the extensions change. */
export function installIconHint(api = chrome.declarativeContent, extra = []) {
  const rule = {
    conditions: hintConditions(extra).map((c) => new api.PageStateMatcher(c)),
    actions: [
      new api.SetIcon({ imageData: { 16: drawHighlightedIcon(16), 32: drawHighlightedIcon(32) } }),
    ],
  };
  return new Promise((resolve, reject) => {
    api.onPageChanged.removeRules(undefined, () => {
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      api.onPageChanged.addRules([rule], () => {
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve();
      });
    });
  });
}

/** Reinstalls the rule if it is missing (rules should persist; this is a backstop). */
export function ensureIconHint(api = chrome.declarativeContent, extra = []) {
  return new Promise((resolve) => api.onPageChanged.getRules(undefined, resolve)).then((rules) =>
    rules?.length ? undefined : installIconHint(api, extra),
  );
}
