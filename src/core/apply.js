// Applies settings to a rendered document (or the settings preview) through
// CSS custom properties and two attributes. No style strings are built.
import { resolveTheme, THEMES, themeVariables } from './themes.js';

const FONT_STACKS = {
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif',
  inter: '"Inter", system-ui, sans-serif',
  literata: '"Literata", Georgia, "Times New Roman", serif',
  atkinson: '"Atkinson Hyperlegible Next", system-ui, sans-serif',
};

/**
 * @param {HTMLElement} target element that carries the variables
 * @param {ReturnType<import('./settings.js').normalizeSettings>} settings
 * @param {boolean} prefersDark
 */
export function applySettings(target, settings, prefersDark) {
  const id = resolveTheme(settings.theme, prefersDark);
  for (const [name, value] of Object.entries(themeVariables(id))) {
    target.style.setProperty(name, value);
  }
  target.style.setProperty('color-scheme', THEMES[id].dark ? 'dark' : 'light');
  target.style.setProperty('--mdf-measure', `${settings.measure}ch`);
  target.style.setProperty('--mdf-font-size', `${settings.fontSize}px`);
  target.style.setProperty('--mdf-font-body', FONT_STACKS[settings.font]);
  target.setAttribute('data-mdf-theme', id);
  target.toggleAttribute('data-mdf-full', settings.fullWidth);
}
