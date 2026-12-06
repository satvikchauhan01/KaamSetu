import { describe, expect, test } from 'vitest';
import { parsePreference, resolveTheme, toggledPreference } from './theme.js';

describe('theme', () => {
  test('unknown or missing saved values fall back to the system setting', () => {
    expect(parsePreference(null)).toBe('system');
    expect(parsePreference('blue')).toBe('system');
    expect(parsePreference('dark')).toBe('dark');
  });

  test('system follows the device, explicit choices win', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  test('the toggle flips what is on screen', () => {
    expect(toggledPreference('dark')).toBe('light');
    expect(toggledPreference('light')).toBe('dark');
  });
});
