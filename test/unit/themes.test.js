import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUTO_THEMES, contrast, resolveTheme, THEMES } from '../../src/core/themes.js';

const AA = 4.5;

test('contrast() matches known WCAG values', () => {
  assert.equal(contrast('#000000', '#ffffff').toFixed(2), '21.00');
  assert.equal(contrast('#777777', '#ffffff').toFixed(2), '4.48');
});

test('every theme passes WCAG AA for text on both backgrounds', () => {
  for (const [id, t] of Object.entries(THEMES)) {
    // Body text, links and inline code appear on the page and inside code
    // blocks / table headers; headings only on the page background.
    for (const fg of ['fg', 'link', 'codeInline']) {
      for (const bg of ['bg', 'codeBg']) {
        const ratio = contrast(t[fg], t[bg]);
        assert.ok(ratio >= AA, `${id}: ${fg} on ${bg} is ${ratio.toFixed(2)}`);
      }
    }
    const heading = contrast(t.heading, t.bg);
    assert.ok(heading >= AA, `${id}: heading on bg is ${heading.toFixed(2)}`);
  }
});

test('themes are complete and well-formed', () => {
  const keys = [
    'label',
    'dark',
    'bg',
    'fg',
    'heading',
    'link',
    'codeBg',
    'codeInline',
    'border',
    'accent',
  ];
  for (const [id, t] of Object.entries(THEMES)) {
    assert.deepEqual(Object.keys(t).sort(), [...keys].sort(), id);
    for (const key of keys.slice(2)) assert.match(t[key], /^#[0-9a-f]{6}$/, `${id}.${key}`);
  }
  assert.equal(Object.keys(THEMES).length, 7);
});

test('auto resolves to a light and a dark scheme', () => {
  assert.equal(resolveTheme('auto', false), AUTO_THEMES.light);
  assert.equal(resolveTheme('auto', true), AUTO_THEMES.dark);
  assert.equal(THEMES[AUTO_THEMES.light].dark, false);
  assert.equal(THEMES[AUTO_THEMES.dark].dark, true);
  assert.equal(resolveTheme('nord', false), 'nord');
});
