import { describe, expect, test } from 'vitest';
import { DEMO_CITIES, apiPath, normalizeOrigin, pickDemoCity } from './config.js';

describe('API origin helpers', () => {
  test('strips whitespace and trailing slashes from VITE_API_URL', () => {
    expect(normalizeOrigin(undefined)).toBe('');
    expect(normalizeOrigin('  https://kaamsetu-api.onrender.com/// ')).toBe('https://kaamsetu-api.onrender.com');
  });

  test('builds relative /api/v1 paths by default and prefixed URLs when given an origin', () => {
    expect(apiPath('/bookings', '')).toBe('/api/v1/bookings');
    expect(apiPath('/payments/123/invoice', 'https://kaamsetu-api.onrender.com'))
      .toBe('https://kaamsetu-api.onrender.com/api/v1/payments/123/invoice');
  });
});

describe('demo city', () => {
  test('VITE_DEMO_CITY picks the seeded city; anything else falls back to Pune', () => {
    expect(pickDemoCity('lpu').name).toBe('LPU, Phagwara');
    expect(pickDemoCity(' LPU ').lat).toBeCloseTo(31.256, 3);
    expect(pickDemoCity(undefined)).toBe(DEMO_CITIES.pune);
    expect(pickDemoCity('mars')).toBe(DEMO_CITIES.pune);
  });
});
