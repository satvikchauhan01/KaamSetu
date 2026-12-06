import { describe, expect, test } from 'vitest';
import { reasonText, slotWhen } from './reasons.js';
import { setHelperLanguage } from './i18nText.js';

const r = (factor, text) => ({ factor, text });

describe('reasonText', () => {
  test('keeps the English meaning and writes rupees with the sign', () => {
    expect(reasonText(r('distance', '2.2 km away'))).toBe('2.2 km away');
    expect(reasonText(r('price', 'From Rs. 1,499'))).toBe('From ₹1,499');
    expect(reasonText(r('price', 'Lowest price here, Rs. 149'))).toBe('Lowest price here, ₹149');
    expect(reasonText(r('rating', '4.6 / 5 from 12 reviews'))).toBe('4.6 / 5 from 12 reviews');
    expect(reasonText(r('experience', "7 years' experience"))).toBe("7 years' experience");
  });

  test('builds the time label from the slot, not from the server text', () => {
    const slot = { date: '2026-12-08', startUnit: 18 };
    expect(slotWhen(slot)).toMatch(/at 9:00 AM$/);
    expect(reasonText(r('time', 'Free on Tue 8 Dec at 09:00'), slot)).toBe(`Free ${slotWhen(slot)}`);
  });

  test('passes unknown text through instead of hiding it', () => {
    expect(reasonText(r('other', 'Something new, Rs.50'))).toBe('Something new, ₹50');
  });

  test('uses the translator with the matched values', () => {
    const calls = [];
    setHelperLanguage((key, vars) => { calls.push([key, vars]); return 'X'; }, 'hi');
    expect(reasonText(r('reliability', 'Accepts 92% of requests'))).toBe('X');
    setHelperLanguage(null, 'en');
    expect(calls).toEqual([['Accepts {{n}}% of requests', { n: '92' }]]);
  });
});
