import { expect, test } from 'vitest';
import { daysToWeekly, groupStarts, upcomingDates, weeklyToDays } from './slots.js';

test('groupStarts splits morning, afternoon and evening and drops empty groups', () => {
  expect(groupStarts([18, 23, 24, 33, 34])).toEqual([
    ['Morning', [18, 23]],
    ['Afternoon', [24, 33]],
    ['Evening', [34]],
  ]);
  expect(groupStarts([30])).toEqual([['Afternoon', [30]]]);
  expect(groupStarts([])).toEqual([]);
});

test('upcomingDates starts today', () => {
  expect(upcomingDates(3, '2026-12-31')).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
});

test('weekly hours round-trip through the day editor', () => {
  const weekly = [{ day: 1, startUnit: 18, endUnit: 36 }, { day: 6, startUnit: 20, endUnit: 30 }];
  const days = weeklyToDays(weekly);
  expect(days).toHaveLength(7);
  expect(days[0].on).toBe(false);
  expect(days[6]).toEqual({ day: 6, on: true, startUnit: 20, endUnit: 30 });
  expect(daysToWeekly(days)).toEqual(weekly);
});
