import { describe, expect, test } from 'vitest';
import { pickLanguage } from './language.js';
import { currentLocale, tr, setHelperLanguage } from './i18nText.js';

describe('pickLanguage', () => {
  test('a saved choice wins', () => {
    expect(pickLanguage('hi', ['en-US'])).toBe('hi');
    expect(pickLanguage('en', ['hi-IN'])).toBe('en');
  });
  test('ignores a saved value that is not a language we have', () => {
    expect(pickLanguage('fr', ['en-IN'])).toBe('en');
  });
  test('falls back to the browser language, then English', () => {
    expect(pickLanguage(null, ['hi-IN', 'en'])).toBe('hi');
    expect(pickLanguage(null, ['mr-IN', 'en-GB'])).toBe('en');
    expect(pickLanguage(undefined)).toBe('en');
  });
});

describe('helper translation', () => {
  test('fills values without i18next', () => {
    expect(tr('{{n}} jobs today', { n: 3 })).toBe('3 jobs today');
    expect(tr('Missing {{x}}')).toBe('Missing ');
  });
  test('uses the installed translator and locale, and can be reset', () => {
    setHelperLanguage((s) => `hi:${s}`, 'hi');
    expect(tr('Today')).toBe('hi:Today');
    expect(currentLocale()).toBe('hi-IN');
    setHelperLanguage(null, 'en');
    expect(tr('Today')).toBe('Today');
    expect(currentLocale()).toBe('en-IN');
  });
});
