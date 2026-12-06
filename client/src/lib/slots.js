import { addDays, indiaToday } from './format.js';

// Splits free start units into the three groups the slot picker shows.
export function groupStarts(starts) {
  const groups = { Morning: [], Afternoon: [], Evening: [] };
  for (const unit of starts) {
    if (unit < 24) groups.Morning.push(unit); // before 12:00
    else if (unit < 34) groups.Afternoon.push(unit); // 12:00 to 16:59
    else groups.Evening.push(unit);
  }
  return Object.entries(groups).filter(([, units]) => units.length > 0);
}

export const upcomingDates = (count, today = indiaToday()) =>
  Array.from({ length: count }, (_, i) => addDays(today, i));

// Weekly hours editor works with one window per day; the API allows more.
export function weeklyToDays(weekly) {
  return Array.from({ length: 7 }, (_, day) => {
    const w = weekly.find((x) => x.day === day);
    return w ? { day, on: true, startUnit: w.startUnit, endUnit: w.endUnit } : { day, on: false, startUnit: 18, endUnit: 36 };
  });
}

export const daysToWeekly = (days) =>
  days.filter((d) => d.on).map(({ day, startUnit, endUnit }) => ({ day, startUnit, endUnit }));

// Shown through t(), so each name has a Hindi entry (see i18n/hi.test.js).
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
