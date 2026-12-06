import { PLATFORM_UTC_OFFSET_MINUTES, SLOT_MINUTES, UNITS_PER_DAY } from '../config/constants.js';

// Slot dates are India-time calendar days (R4.5). India has no daylight saving,
// so a fixed +05:30 offset is exact and no timezone library is needed.
const OFFSET_MS = PLATFORM_UTC_OFFSET_MINUTES * 60 * 1000;
const UNIT_MS = SLOT_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function isRealDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  return new Date(parseDate(date)).toISOString().slice(0, 10) === date;
}

// Paper eq. (1): k = ceil(d / 30) + b
export const unitsForDuration = (minutes, bufferUnits = 0) => Math.ceil(minutes / SLOT_MINUTES) + bufferUnits;

export const slotStart = (date, unit) => new Date(parseDate(date) + unit * UNIT_MS - OFFSET_MS);

export const platformDate = (now) => new Date(now.getTime() + OFFSET_MS).toISOString().slice(0, 10);

export function platformUnit(now) {
  const ms = (now.getTime() + OFFSET_MS) % DAY_MS;
  return Math.floor(ms / UNIT_MS);
}

export const addDays = (date, days) => new Date(parseDate(date) + days * DAY_MS).toISOString().slice(0, 10);

export const dayOfWeek = (date) => new Date(parseDate(date)).getUTCDay();

export const daysBetween = (from, to) => Math.round((parseDate(to) - parseDate(from)) / DAY_MS);

export function unitLabel(unit) {
  const minutes = (unit % UNITS_PER_DAY) * SLOT_MINUTES;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export const range = (start, count) => Array.from({ length: count }, (_, i) => start + i);

// "2026-10-20" -> "Tue, 20 Oct", for notification text.
export const dateText = (date) => new Date(parseDate(date)).toLocaleDateString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
});
