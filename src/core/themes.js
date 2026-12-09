// Colour schemes, as data. This file is the single source for the CSS custom
// properties and for the contrast test (test/unit/themes.test.js), which keeps
// every scheme at WCAG AA. Four stock colours were darkened or lightened to
// pass AA on the code background; the comments note the originals.

export const THEMES = {
  'github-light': {
    label: 'GitHub Light',
    dark: false,
    bg: '#ffffff',
    fg: '#1f2328',
    heading: '#1f2328',
    link: '#0969da',
    codeBg: '#f6f8fa',
    codeInline: '#1f2328',
    border: '#d0d7de',
    accent: '#0969da',
  },
  'solarized-light': {
    label: 'Solarized Light',
    dark: false,
    bg: '#fdf6e3',
    fg: '#52676e' /* base01 #586e75 */,
    heading: '#8a6500',
    link: '#1d6aa5',
    codeBg: '#eee8d5',
    codeInline: '#1a6b65' /* cyan #2aa198 */,
    border: '#93a1a1',
    accent: '#cb4b16',
  },
  'solarized-dark': {
    label: 'Solarized Dark',
    dark: true,
    bg: '#002b36',
    fg: '#93a1a1',
    heading: '#b58900',
    link: '#6c9fd0',
    codeBg: '#073642',
    codeInline: '#35b8ad' /* cyan #2aa198 */,
    border: '#586e75',
    accent: '#cb4b16',
  },
  dracula: {
    label: 'Dracula',
    dark: true,
    bg: '#282a36',
    fg: '#f8f8f2',
    heading: '#bd93f9',
    link: '#8be9fd',
    codeBg: '#44475a',
    codeInline: '#50fa7b',
    border: '#6272a4',
    accent: '#ff79c6',
  },
  monokai: {
    label: 'Monokai',
    dark: true,
    bg: '#272822',
    fg: '#f8f8f2',
    heading: '#a6e22e',
    link: '#66d9ef',
    codeBg: '#3e3d32',
    codeInline: '#e6db74',
    border: '#75715e',
    accent: '#f92672',
  },
  nord: {
    label: 'Nord',
    dark: true,
    bg: '#2e3440',
    fg: '#d8dee9',
    heading: '#88c0d0',
    link: '#93b4d6' /* nord9 #81a1c1 */,
    codeBg: '#3b4252',
    codeInline: '#a3be8c',
    border: '#4c566a',
    accent: '#ebcb8b',
  },
  'one-dark': {
    label: 'One Dark',
    dark: true,
    bg: '#282c34',
    fg: '#abb2bf',
    heading: '#e5c07b',
    link: '#61afef',
    codeBg: '#2c313a',
    codeInline: '#98c379',
    border: '#4b5263',
    accent: '#c678dd',
  },
};

/** What "Match system" resolves to. */
export const AUTO_THEMES = { light: 'github-light', dark: 'dracula' };

/** @param {string} theme a theme id or 'auto' */
export function resolveTheme(theme, prefersDark) {
  if (theme === 'auto') return AUTO_THEMES[prefersDark ? 'dark' : 'light'];
  return theme;
}

/** CSS custom properties for a theme id. */
export function themeVariables(id) {
  const t = THEMES[id];
  return {
    '--mdf-bg': t.bg,
    '--mdf-fg': t.fg,
    '--mdf-heading': t.heading,
    '--mdf-link': t.link,
    '--mdf-code-bg': t.codeBg,
    '--mdf-code-inline': t.codeInline,
    '--mdf-border': t.border,
    '--mdf-accent': t.accent,
  };
}

/** WCAG 2.x contrast ratio of two #rrggbb colours. */
export function contrast(a, b) {
  const luminance = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
