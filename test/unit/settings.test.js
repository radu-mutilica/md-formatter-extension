import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS, normalizeSettings } from '../../src/core/settings.js';

test('missing or garbage storage gives the defaults', () => {
  for (const raw of [undefined, null, 42, 'x', [], {}, { theme: 1, font: null }]) {
    assert.deepEqual(normalizeSettings(raw), DEFAULTS, JSON.stringify(raw));
  }
});

test('valid values are kept', () => {
  const s = {
    theme: 'nord',
    font: 'inter',
    fontSize: 20,
    measure: 100,
    fullWidth: true,
    remoteImages: true,
  };
  assert.deepEqual(normalizeSettings(s), s);
  assert.equal(normalizeSettings({ theme: 'auto' }).theme, 'auto');
});

test('numbers are clamped and snapped to the slider steps', () => {
  const cases = [
    [{ fontSize: 3 }, 'fontSize', 14],
    [{ fontSize: 99 }, 'fontSize', 24],
    [{ fontSize: 17.6 }, 'fontSize', 18],
    [{ fontSize: Number.NaN }, 'fontSize', DEFAULTS.fontSize],
    [{ fontSize: '20' }, 'fontSize', DEFAULTS.fontSize],
    [{ measure: 0 }, 'measure', 50],
    [{ measure: 1e9 }, 'measure', 140],
    [{ measure: 83 }, 'measure', 85],
    [{ measure: Number.POSITIVE_INFINITY }, 'measure', DEFAULTS.measure],
  ];
  for (const [raw, key, expected] of cases) {
    assert.equal(normalizeSettings(raw)[key], expected, JSON.stringify(raw));
  }
});

test('unknown ids, truthy non-booleans and extra keys are dropped', () => {
  const s = normalizeSettings({
    theme: 'evil',
    font: 'constructor',
    fullWidth: 'yes',
    remoteImages: 1,
    extra: '<script>',
    __proto__: { theme: 'nord' },
  });
  assert.deepEqual(s, DEFAULTS);
  assert.equal(normalizeSettings({ theme: 'toString' }).theme, 'auto');
});

test('non-string ids fall back without throwing', () => {
  const bad = [['nord'], { toString: 1 }, { toString: () => 'nord' }, Symbol('nord')];
  for (const value of bad) {
    assert.equal(normalizeSettings({ theme: value }).theme, DEFAULTS.theme);
    assert.equal(normalizeSettings({ font: value }).font, DEFAULTS.font);
  }
});
