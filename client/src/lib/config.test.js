import { describe, expect, test } from 'vitest';
import { apiPath, normalizeOrigin } from './config.js';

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
