import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AVATAR_SCALE_DEFAULT,
  AVATAR_SCALE_MAX,
  AVATAR_SCALE_MIN,
  BUTTON_COLOR_PRESETS,
  BUTTON_STYLE_DEFAULT,
  buttonStyleVars,
  clampAvatarScale,
  hexToRgb,
  normalizeHexColor,
  parseAvatarScale,
  parseButtonStyle,
  sanitizeButtonStyle,
} from '../src/client/appearance.js';

test('avatar scale clamps to the slider window and snaps to 5% steps', () => {
  assert.equal(clampAvatarScale(1), 1);
  assert.equal(clampAvatarScale('1.5'), 1.5);
  assert.equal(clampAvatarScale(0.1), AVATAR_SCALE_MIN);
  assert.equal(clampAvatarScale(99), AVATAR_SCALE_MAX);
  assert.equal(clampAvatarScale(1.234), 1.25);
  assert.equal(clampAvatarScale('nope'), AVATAR_SCALE_DEFAULT);
  assert.equal(clampAvatarScale(NaN), AVATAR_SCALE_DEFAULT);
});

test('avatar scale parsing tolerates corrupt storage', () => {
  assert.equal(parseAvatarScale(null), 1);
  assert.equal(parseAvatarScale(''), 1);
  assert.equal(parseAvatarScale('1.35'), 1.35);
  assert.equal(parseAvatarScale('{"value":1.4}'), 1);
  assert.equal(parseAvatarScale('{not json'), 1);
  assert.equal(parseAvatarScale(2), AVATAR_SCALE_MAX);
});

test('button colors accept hex and fall back to the default', () => {
  assert.equal(normalizeHexColor('#6B85FF'), '#6b85ff');
  assert.equal(normalizeHexColor('#abc'), '#aabbcc');
  assert.equal(normalizeHexColor('red'), BUTTON_STYLE_DEFAULT.color);
  assert.equal(normalizeHexColor(null), BUTTON_STYLE_DEFAULT.color);
  assert.deepEqual(hexToRgb('#39c5cf'), [57, 197, 207]);
  for (const preset of BUTTON_COLOR_PRESETS) assert.match(preset.value, /^#[0-9a-f]{6}$/);
});

test('button style sanitizes radius and size, preserving valid input', () => {
  assert.deepEqual(sanitizeButtonStyle(null), BUTTON_STYLE_DEFAULT);
  assert.deepEqual(sanitizeButtonStyle({ color: '#ABC', radius: 12.6, size: 48 }), { color: '#aabbcc', radius: 13, size: 48 });
  assert.deepEqual(sanitizeButtonStyle({ color: 'not-a-color', radius: 200, size: 1 }), { color: '#6b85ff', radius: 50, size: 32 });
  assert.deepEqual(sanitizeButtonStyle({ radius: -4, size: 100 }), { color: '#6b85ff', radius: 0, size: 56 });
  assert.deepEqual(sanitizeButtonStyle(['#fff']), BUTTON_STYLE_DEFAULT);
});

test('button style parsing handles JSON, objects and corrupt values', () => {
  assert.deepEqual(parseButtonStyle('{"color":"#39c5cf","radius":10,"size":36}'), { color: '#39c5cf', radius: 10, size: 36 });
  assert.deepEqual(parseButtonStyle({ color: '#fff' }), { color: '#ffffff', radius: 50, size: 42 });
  assert.deepEqual(parseButtonStyle('{broken'), BUTTON_STYLE_DEFAULT);
  assert.deepEqual(parseButtonStyle(''), BUTTON_STYLE_DEFAULT);
});

test('button style vars drive accent, radius and size', () => {
  assert.deepEqual(buttonStyleVars({ color: '#39c5cf', radius: 8, size: 48 }), {
    '--vc-ui-accent': '#39c5cf',
    '--vc-ui-accent-rgb': '57, 197, 207',
    '--vc-ui-radius': '8%',
    '--vc-ui-btn-size': '48px',
  });
  assert.equal(buttonStyleVars(null)['--vc-ui-accent'], BUTTON_STYLE_DEFAULT.color);
});
