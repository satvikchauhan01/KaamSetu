// Earliest free slot for many providers at once: the stage-1 filter "enough free
// units around the requested time" and the input t of f_time (paper VI-B).
// Two queries in total (availability and locks), whatever the number of candidates.
import { EARLIEST_SLOT_HORIZON_HOURS, MAX_BOOKING_DAYS_AHEAD } from '../../config/constants.js';
import { Availability } from '../availability/availability.model.js';
import { SlotLock } from '../bookings/slotLock.model.js';
import { candidateStarts, earliestUnit } from '../bookings/slots.service.js';
import { addDays, dateText, daysBetween, platformDate, slotStart, unitLabel } from '../../utils/time.js';

const HOUR_MS = 60 * 60 * 1000;

export function slotLabel(date, unit, now) {
  const ahead = daysBetween(platformDate(now), date);
  const day = ahead === 0 ? 'today' : ahead === 1 ? 'tomorrow' : `on ${dateText(date)}`;
  return `${day} at ${unitLabel(unit)}`;
}

// `requested` is { date, unit, at? } in India time (`at` is the exact moment for "now"). Returns Map(providerId -> slot or null),
// where a slot is { date, startUnit, hoursToSlot, label }. Null means nothing free
// within EARLIEST_SLOT_HORIZON_HOURS, so the provider is filtered out.
export async function earliestSlots(candidates, requested, now) {
  const requestedAt = requested.at ?? slotStart(requested.date, requested.unit);
  const horizonEnd = new Date(requestedAt.getTime() + EARLIEST_SLOT_HORIZON_HOURS * HOUR_MS);
  const lastDate = platformDate(horizonEnd);
  const lastBookable = addDays(platformDate(now), MAX_BOOKING_DAYS_AHEAD);
  const dates = [];
  for (let d = requested.date; d <= lastDate && d <= lastBookable; d = addDays(d, 1)) dates.push(d);

  const ids = candidates.map((c) => c.providerId);
  const [availability, locks] = await Promise.all([
    Availability.find({ providerId: { $in: ids } }).lean(),
    SlotLock.find({ providerId: { $in: ids }, date: { $in: dates } }).select('providerId date unit').lean(),
  ]);
  const availOf = new Map(availability.map((a) => [String(a.providerId), a]));
  const locked = new Map();
  for (const l of locks) {
    const key = `${l.providerId}|${l.date}`;
    if (!locked.has(key)) locked.set(key, new Set());
    locked.get(key).add(l.unit);
  }

  const out = new Map();
  for (const c of candidates) {
    const id = String(c.providerId);
    const avail = availOf.get(id);
    let found = null;
    for (const date of avail ? dates : []) {
      const minUnit = Math.max(earliestUnit(date, now), date === requested.date ? requested.unit : 0);
      const units = c.workUnits + (avail.travelBufferUnits || 0);
      const [start] = candidateStarts({
        availability: avail, date, workUnits: c.workUnits, units, locked: locked.get(`${id}|${date}`) ?? new Set(), minUnit,
      });
      if (start === undefined) continue;
      const at = slotStart(date, start);
      if (at > horizonEnd) break;
      const hoursToSlot = Math.max(0, (at - requestedAt) / HOUR_MS);
      found = { date, startUnit: start, hoursToSlot: Math.round(hoursToSlot * 100) / 100, label: slotLabel(date, start, now) };
      break;
    }
    out.set(id, found);
  }
  return out;
}
