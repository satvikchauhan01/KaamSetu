import { describe, expect, it } from 'vitest';
import { normalizeWeights, sumIsValid, weightSum } from './weights.js';

describe('ranking weight helpers', () => {
  it('adds and checks the sum with the server tolerance', () => {
    expect(weightSum({ a: 0.5, b: 0.5 })).toBe(1);
    expect(sumIsValid({ a: 0.5, b: 0.5005 })).toBe(true);
    expect(sumIsValid({ a: 0.5, b: 0.6 })).toBe(false);
  });

  it('scales any positive weights to add up to exactly 1', () => {
    const w = normalizeWeights({ a: 1, b: 1, c: 1 });
    expect(weightSum(w)).toBe(1);
    expect(sumIsValid(w)).toBe(true);
    expect(normalizeWeights({ a: 2, b: 6 })).toEqual({ a: 0.25, b: 0.75 });
  });

  it('turns all zeros into equal weights', () => {
    const w = normalizeWeights({ a: 0, b: 0, c: 0, d: 0 });
    expect(w).toEqual({ a: 0.25, b: 0.25, c: 0.25, d: 0.25 });
  });
});
