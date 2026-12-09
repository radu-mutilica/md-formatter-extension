// Settings live in chrome.storage.local under one key. storage.sync is never
// used: it would copy settings to Google's servers. Stored values are treated
// as untrusted and normalised on every read.
import { THEMES } from './themes.js';

export const STORAGE_KEY = 'settings';

export const FONTS = {
  system: { label: 'System sans-serif' },
  inter: { label: 'Inter' },
  literata: { label: 'Literata' },
  atkinson: { label: 'Atkinson Hyperlegible Next' },
};

export const LIMITS = {
  fontSize: { min: 14, max: 24, step: 1 },
  measure: { min: 50, max: 140, step: 5 },
};

export const DEFAULTS = Object.freeze({
  theme: 'auto',
  font: 'system',
  fontSize: 17,
  measure: 80,
  fullWidth: false,
  remoteImages: false,
});

function clamp(value, { min, max, step }, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const snapped = Math.round((value - min) / step) * step + min;
  return Math.min(max, Math.max(min, snapped));
}

// Object.hasOwn coerces its key, so an array ['nord'] would pass and an object
// with a bad toString would throw: check the type first.
const isKeyOf = (table, value) => typeof value === 'string' && Object.hasOwn(table, value);

/**
 * Returns a complete, valid settings object whatever is passed in.
 * @param {unknown} raw
 */
export function normalizeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const own = (key) => (Object.hasOwn(s, key) ? s[key] : undefined);
  const theme = own('theme');
  const font = own('font');
  return {
    theme: theme === 'auto' || isKeyOf(THEMES, theme) ? theme : DEFAULTS.theme,
    font: isKeyOf(FONTS, font) ? font : DEFAULTS.font,
    fontSize: clamp(own('fontSize'), LIMITS.fontSize, DEFAULTS.fontSize),
    measure: clamp(own('measure'), LIMITS.measure, DEFAULTS.measure),
    fullWidth: own('fullWidth') === true,
    remoteImages: own('remoteImages') === true,
  };
}

export async function loadSettings() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return normalizeSettings(stored[STORAGE_KEY]);
}

/** Merges a partial update into the stored settings. */
export async function saveSettings(patch) {
  const next = normalizeSettings({ ...(await loadSettings()), ...patch });
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

/** Calls back with normalised settings whenever they change. */
export function onSettingsChanged(callback) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY]) {
      callback(normalizeSettings(changes[STORAGE_KEY].newValue));
    }
  });
}
