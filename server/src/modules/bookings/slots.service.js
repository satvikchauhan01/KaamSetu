import {
  MAX_BOOKING_DAYS_AHEAD, MIN_BOOKING_LEAD_MINUTES, NEXT_FREE_SEARCH_DAYS, SLOT_MINUTES, UNITS_PER_DAY,
} from '../../config/constants.js';
import { AppError, conflict } from '../../utils/errors.js';
import {
  addDays, dayOfWeek, daysBetween, isRealDate, platformDate, range, slotStart, unitLabel,
} from '../../utils/time.js';
import { LOCK_STATE, SlotLock } from './slotLock.model.js';

const UNIT_MS = SLOT_MINUTES * 60 * 1000;

const isDuplicateKey = (err) =>
  err?.code === 11000 || err?.writeErrors?.some?.((e) => (e.code ?? e.err?.code) === 11000);

// Buffer units that would run past midnight are dropped; work units never do,
// because they must fit inside a working window.
export const unitsToLock = (startUnit, units) => range(startUnit, units).filter((u) => u < UNITS_PER_DAY);

// Paper Algorithm 1, lines 4-8. Must run inside the caller's transaction (R4.1).
// The unique index on (providerId, date, unit) decides who wins (R4.2).
export async function lockUnits({ providerId, date, startUnit, units, state, bookingId, blockId, expiresAt }, session) {
  if (!session) throw new Error('lockUnits must run inside a transaction');
  const docs = unitsToLock(startUnit, units).map((unit) => ({
    providerId, date, unit, state, bookingId, blockId, expiresAt,
  }));
  try {
    await SlotLock.insertMany(docs, { session, ordered: true });
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict('SLOT_TAKEN', 'This time slot was just taken');
    throw err;
  }
}

export async function confirmUnits(bookingId, session) {
  await SlotLock.updateMany(
    { bookingId, state: LOCK_STATE.HELD },
    { $set: { state: LOCK_STATE.CONFIRMED }, $unset: { expiresAt: 1 } },
    { session },
  );
}

export async function releaseUnits(filter, session) {
  if (!session) throw new Error('releaseUnits must run inside a transaction');
  await SlotLock.deleteMany(filter, { session });
}

export async function lockedUnitSet(providerId, date) {
  const locks = await SlotLock.find({ providerId, date }).select('unit').lean();
  return new Set(locks.map((l) => l.unit));
}

// First unit on `date` that starts at least MIN_BOOKING_LEAD_MINUTES from now.
export function earliestUnit(date, now) {
  const minStart = now.getTime() + MIN_BOOKING_LEAD_MINUTES * 60 * 1000;
  const dayStart = slotStart(date, 0).getTime();
  return Math.max(0, Math.ceil((minStart - dayStart) / UNIT_MS));
}

const windowsOn = (availability, date) => availability.weekly.filter((w) => w.day === dayOfWeek(date));

// Start units whose work fits in one working window and whose locked units are all free.
export function candidateStarts({ availability, date, workUnits, units, locked, minUnit = 0 }) {
  const starts = [];
  for (const w of windowsOn(availability, date)) {
    for (let s = Math.max(w.startUnit, minUnit); s + workUnits <= w.endUnit; s++) {
      if (unitsToLock(s, units).every((u) => !locked.has(u))) starts.push(s);
    }
  }
  return starts;
}

// Checks everything except "is it free" (that is the index's job). Throws 400s.
export function assertBookable({ availability, date, startUnit, workUnits, now }) {
  if (!isRealDate(date)) throw new AppError(400, 'BAD_DATE', 'That date does not exist');
  const ahead = daysBetween(platformDate(now), date);
  if (ahead < 0) throw new AppError(400, 'TOO_SOON', 'That date is in the past');
  if (ahead > MAX_BOOKING_DAYS_AHEAD) {
    throw new AppError(400, 'TOO_FAR_AHEAD', `Bookings can be made up to ${MAX_BOOKING_DAYS_AHEAD} days ahead`);
  }
  if (startUnit < earliestUnit(date, now)) {
    throw new AppError(400, 'TOO_SOON', `Bookings must start at least ${MIN_BOOKING_LEAD_MINUTES} minutes from now`);
  }
  const fits = windowsOn(availability, date).some((w) => startUnit >= w.startUnit && startUnit + workUnits <= w.endUnit);
  if (!fits) throw new AppError(400, 'OUTSIDE_HOURS', 'The provider does not work at that time');
}

export async function listFreeStarts({ providerId, availability, date, workUnits, units, now }) {
  if (!isRealDate(date)) throw new AppError(400, 'BAD_DATE', 'That date does not exist');
  const ahead = daysBetween(platformDate(now), date);
  if (ahead < 0 || ahead > MAX_BOOKING_DAYS_AHEAD) return [];
  const locked = await lockedUnitSet(providerId, date);
  return candidateStarts({ availability, date, workUnits, units, locked, minUnit: earliestUnit(date, now) });
}

// Used in the 409 response: the first free slot of the same length, at or
// after the requested time, looking up to NEXT_FREE_SEARCH_DAYS ahead.
export async function nextFreeSlot({ providerId, availability, date, fromUnit, workUnits, units, now }) {
  for (let i = 0; i <= NEXT_FREE_SEARCH_DAYS; i++) {
    const day = addDays(date, i);
    const starts = (await listFreeStarts({ providerId, availability, date: day, workUnits, units, now }))
      .filter((s) => i > 0 || s >= fromUnit);
    if (starts.length) return { date: day, startUnit: starts[0], label: unitLabel(starts[0]) };
  }
  return null;
}
