import { describe, expect, it } from 'vitest';
import { bookingSteps, nextStepHint } from './bookingSteps.js';

const h = (...statuses) => statuses.map((status) => ({ status, at: '2026-12-06T10:00:00Z' }));
const states = (steps) => steps.map((s) => `${s.status}:${s.state}`);

describe('bookingSteps', () => {
  it('skips the quote step for fixed-price jobs', () => {
    const steps = bookingSteps({ status: 'ACCEPTED', service: { pricingModel: 'FIXED' }, history: h('PENDING', 'ACCEPTED') });
    expect(states(steps)).toEqual(['PENDING:done', 'ACCEPTED:current', 'ON_THE_WAY:todo', 'IN_PROGRESS:todo', 'COMPLETED:todo']);
  });

  it('shows the quote step for inspection jobs', () => {
    const steps = bookingSteps({ status: 'QUOTED', service: { pricingModel: 'INSPECTION' }, history: h('PENDING', 'ACCEPTED', 'ON_THE_WAY', 'QUOTED') });
    expect(steps.map((s) => s.status)).toContain('QUOTED');
    expect(steps.find((s) => s.status === 'QUOTED').state).toBe('current');
  });

  it('marks work as skipped when a rejected quote ends the job', () => {
    const steps = bookingSteps({ status: 'COMPLETED', service: { pricingModel: 'INSPECTION' }, history: h('PENDING', 'ACCEPTED', 'ON_THE_WAY', 'QUOTED', 'COMPLETED') });
    expect(steps.find((s) => s.status === 'IN_PROGRESS').state).toBe('skipped');
    expect(steps.at(-1).state).toBe('done');
  });

  it('ends with a stopped step for cancelled bookings', () => {
    const steps = bookingSteps({ status: 'CANCELLED', service: { pricingModel: 'FIXED' }, history: h('PENDING', 'ACCEPTED', 'CANCELLED') });
    expect(states(steps)).toEqual(['PENDING:done', 'ACCEPTED:done', 'CANCELLED:stopped']);
  });
});

describe('nextStepHint', () => {
  it('tells each side what to do', () => {
    expect(nextStepHint({ status: 'PENDING' }, 'provider')).toMatch(/Accept/);
    expect(nextStepHint({ status: 'QUOTED', quote: {} }, 'customer')).toMatch(/Approve/);
    expect(nextStepHint({ status: 'CANCELLED' }, 'customer')).toBe('');
    expect(nextStepHint({ status: 'PENDING' }, 'admin')).toBe('');
  });
});
