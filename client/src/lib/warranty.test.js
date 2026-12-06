import { expect, test } from 'vitest';
import { warrantyEnds } from './warranty.js';

const done = { workEndedAt: '2026-11-02T05:00:00Z', history: [], service: { warrantyDays: 7 } };

test('warranty runs from the finish OTP time', () => {
  expect(warrantyEnds(done).toISOString()).toBe('2026-11-09T05:00:00.000Z');
});

test('jobs without a finish OTP use the last event (a rejected quote)', () => {
  const b = { history: [{ at: '2026-11-02T06:00:00Z' }], service: { warrantyDays: 30 } };
  expect(warrantyEnds(b).toISOString()).toBe('2026-12-02T06:00:00.000Z');
});

test('no warranty for 0-day services or for free revisits', () => {
  expect(warrantyEnds({ ...done, service: { warrantyDays: 0 } })).toBeNull();
  expect(warrantyEnds({ ...done, revisitOf: 'abc' })).toBeNull();
});
