import { describe, expect, it } from 'vitest';
import { passwordStrength } from './password.js';
import { safeNext } from './roles.js';

describe('passwordStrength', () => {
  it('rates empty, short and common passwords', () => {
    expect(passwordStrength('').score).toBe(0);
    expect(passwordStrength('abc12').label).toBe('Too short');
    expect(passwordStrength('MyPassword99').label).toBe('Too common');
  });
  it('rewards length and mixed characters', () => {
    expect(passwordStrength('lowercaseonly').score).toBe(2);
    expect(passwordStrength('Mixed1case').score).toBe(3);
    expect(passwordStrength('Longer-Mixed-42').score).toBe(4);
  });
});

describe('safeNext', () => {
  it('keeps same-site paths', () => {
    expect(safeNext('/bookings/1?x=2')).toBe('/bookings/1?x=2');
  });
  it('refuses other sites and loops', () => {
    expect(safeNext('https://evil.example')).toBeNull();
    expect(safeNext('//evil.example')).toBeNull();
    expect(safeNext('/' + String.fromCharCode(92) + 'evil.example')).toBeNull();
    expect(safeNext('/login?next=/x')).toBeNull();
    expect(safeNext(null)).toBeNull();
  });
});
