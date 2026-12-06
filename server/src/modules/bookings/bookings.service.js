import {
  BOOKING_HOLD_MINUTES, LATE_CANCEL_MINUTES, MAX_PENDING_PER_CUSTOMER, MAX_PENDING_PER_PROVIDER_PAIR, MAX_RESCHEDULES,
  PAGE_SIZE, ROLES, VERIFICATION,
} from '../../config/constants.js';
import { AppError, conflict, notFound } from '../../utils/errors.js';
import { distanceKm } from '../../utils/geo.js';
import { inTransaction, toPoint } from '../../utils/mongo.js';
import { publishBookingChange } from '../../utils/events.js';
import { slotStart, unitsForDuration } from '../../utils/time.js';
import { Booking } from './booking.model.js';
import { ACTIVE_STATUSES, BOOKING_STATUS, FINISHED_STATUSES, setInitialStatus, transition } from './booking.state.js';
import { LOCK_STATE } from './slotLock.model.js';
import { assertBookable, listFreeStarts, lockUnits, nextFreeSlot, releaseUnits } from './slots.service.js';
import { Offering } from '../providers/offering.model.js';
import { Provider } from '../providers/provider.model.js';
import { toLatLng } from '../providers/providers.service.js';
import { getAvailabilityForProvider } from '../availability/availability.service.js';
import { User } from '../auth/user.model.js';

const HOLD_MS = BOOKING_HOLD_MINUTES * 60 * 1000;

async function bookableOffering(serviceId) {
  const offering = await Offering.findById(serviceId);
  const provider = offering?.active ? await Provider.findById(offering.providerId) : null;
  // A suspended or deleted provider account is never bookable, even if its profile still says active.
  const owner = provider && await User.findById(provider.userId).select('active').lean();
  if (!provider || !provider.active || !owner?.active || provider.verification.status !== VERIFICATION.VERIFIED) {
    throw new AppError(404, 'SERVICE_UNAVAILABLE', 'This service is not available for booking');
  }
  const availability = await getAvailabilityForProvider(provider._id);
  const workUnits = unitsForDuration(offering.durationMinutes);
  return { offering, provider, availability, workUnits, units: workUnits + availability.travelBufferUnits };
}

// Adds "next free slot" to a SLOT_TAKEN error (computed after the transaction aborted).
async function withNextFree(err, ctx, date, fromUnit, now) {
  if (err.code === 'SLOT_TAKEN') {
    err.details = { nextFreeSlot: await nextFreeSlot({ ...ctx, providerId: ctx.provider._id, date, fromUnit, now }) };
  }
  return err;
}

export async function getFreeSlots({ serviceId, date }, now) {
  const ctx = await bookableOffering(serviceId);
  const starts = await listFreeStarts({ ...ctx, providerId: ctx.provider._id, date, now });
  return { date, workUnits: ctx.workUnits, units: ctx.units, starts };
}

// One customer cannot sit on a provider's calendar with unanswered requests
// (EC-14). These are soft limits checked before the transaction; the slot lock
// is still what prevents double booking.
async function assertPendingLimits(customer, provider) {
  const pending = await Booking.find({ customerId: customer.id, status: BOOKING_STATUS.PENDING }).select('providerId').lean();
  if (pending.length >= MAX_PENDING_PER_CUSTOMER) {
    throw conflict('TOO_MANY_PENDING', `You already have ${pending.length} requests waiting for an answer. Wait for a reply or cancel one first.`);
  }
  if (pending.filter((p) => p.providerId.equals(provider._id)).length >= MAX_PENDING_PER_PROVIDER_PAIR) {
    throw conflict('TOO_MANY_PENDING_WITH_PROVIDER', 'This provider has not answered your earlier requests yet.');
  }
}

// Paper Algorithm 1: lock the units and save the booking in one transaction.
// Used for normal bookings and for free warranty revisits. `onReserved` runs
// inside the same transaction, so a linked record (an issue) changes with it or not at all.
export async function reserveBooking(customer, {
  ctx, serviceId, service, date, startUnit, address, notes, urgent, revisitOf, issueId, onReserved,
}, now) {
  const { provider, availability, workUnits, units } = ctx;
  assertBookable({ availability, date, startUnit, workUnits, now });
  await assertPendingLimits(customer, provider);
  let created;
  try {
    created = await inTransaction(async (session) => {
      const holdExpiresAt = new Date(now.getTime() + HOLD_MS);
      const booking = new Booking({
        customerId: customer.id,
        providerId: provider._id,
        providerUserId: provider.userId,
        serviceId,
        service,
        date,
        startUnit,
        workUnits,
        units,
        startsAt: slotStart(date, startUnit),
        endsAt: slotStart(date, startUnit + workUnits),
        holdExpiresAt,
        address,
        notes,
        urgent,
        revisitOf,
        issueId,
      });
      setInitialStatus(booking, { ...customer, now });
      await lockUnits({
        providerId: provider._id, date, startUnit, units,
        state: LOCK_STATE.HELD, bookingId: booking._id, expiresAt: holdExpiresAt,
      }, session);
      await booking.save({ session });
      await Provider.updateOne({ _id: provider._id }, { $inc: { 'stats.requests': 1 } }, { session });
      await onReserved?.(booking, session);
      return booking;
    });
  } catch (err) {
    throw await withNextFree(err, ctx, date, startUnit, now);
  }
  publishBookingChange(created, 'create', customer);
  return created;
}

export async function createBooking(customer, input, now) {
  const ctx = await bookableOffering(input.serviceId);
  const providerAt = toLatLng(ctx.provider.location);
  if (!providerAt || distanceKm(providerAt, input.address.location) > ctx.provider.serviceRadiusKm) {
    throw new AppError(400, 'OUT_OF_AREA', 'This provider does not travel to your address');
  }
  return reserveBooking(customer, {
    ctx,
    serviceId: ctx.offering._id,
    service: ctx.offering.toObject(),
    date: input.date,
    startUnit: input.startUnit,
    address: { ...input.address, location: toPoint(input.address.location) },
    notes: input.notes,
    urgent: input.urgent,
  }, now);
}

// Booking context for a free warranty revisit: same provider, same length of work.
export async function revisitContext(original) {
  const provider = await Provider.findById(original.providerId);
  if (!provider || !provider.active || provider.verification.status !== VERIFICATION.VERIFIED) {
    throw conflict('PROVIDER_UNAVAILABLE', 'This provider is not taking bookings now. Raise a complaint instead.');
  }
  const availability = await getAvailabilityForProvider(provider._id);
  const { workUnits } = original;
  return { provider, availability, workUnits, units: workUnits + availability.travelBufferUnits };
}

// When the job ended: the finish OTP time, or the last event (a rejected quote).
export const completedAt = (b) => b.workEndedAt ?? b.history.at(-1)?.at ?? b.updatedAt;

// Customers and providers see only their own bookings; admins can read all.
// Everyone else gets 404, so booking ids cannot be probed (R5.4).
export async function loadBookingFor(user, bookingId, session) {
  const booking = await Booking.findById(bookingId).session(session ?? null);
  const own = booking && (
    user.role === ROLES.ADMIN
    || (user.role === ROLES.CUSTOMER && booking.customerId.equals(user.id))
    || (user.role === ROLES.PROVIDER && booking.providerUserId.equals(user.id))
  );
  if (!own) throw notFound('Booking');
  return booking;
}

// Moves a booking to a new slot in one transaction: old locks go, new locks come,
// and the provider has to accept again. If the new slot is taken nothing changes.
export async function rescheduleBooking(customer, bookingId, { date, startUnit }, now) {
  const current = await loadBookingFor(customer, bookingId);
  if (current.rescheduleCount >= MAX_RESCHEDULES) {
    throw conflict('RESCHEDULE_LIMIT', `A booking can be moved ${MAX_RESCHEDULES} times. Cancel and book again instead.`);
  }
  if (current.startsAt.getTime() - now.getTime() < LATE_CANCEL_MINUTES * 60 * 1000) {
    throw conflict('TOO_LATE_TO_RESCHEDULE', `Rescheduling closes ${LATE_CANCEL_MINUTES / 60} hours before the job`);
  }
  const availability = await getAvailabilityForProvider(current.providerId);
  assertBookable({ availability, date, startUnit, workUnits: current.workUnits, now });
  const ctx = { availability, workUnits: current.workUnits, units: current.units, provider: { _id: current.providerId } };

  let moved;
  try {
    moved = await inTransaction(async (session) => {
      const booking = await loadBookingFor(customer, bookingId, session);
      transition(booking, 'reschedule', { ...customer, now }, `to ${date} unit ${startUnit}`);
      await releaseUnits({ bookingId: booking._id }, session);
      const holdExpiresAt = new Date(now.getTime() + HOLD_MS);
      await lockUnits({
        providerId: booking.providerId, date, startUnit, units: booking.units,
        state: LOCK_STATE.HELD, bookingId: booking._id, expiresAt: holdExpiresAt,
      }, session);
      booking.set({
        date,
        startUnit,
        startsAt: slotStart(date, startUnit),
        endsAt: slotStart(date, startUnit + booking.workUnits),
        holdExpiresAt,
        rescheduleCount: booking.rescheduleCount + 1,
      });
      await booking.save({ session });
      return booking;
    });
  } catch (err) {
    throw await withNextFree(err, ctx, date, startUnit, now);
  }
  publishBookingChange(moved, 'reschedule', customer);
  return moved;
}

const SCOPES = { upcoming: { $in: ACTIVE_STATUSES }, past: { $in: FINISHED_STATUSES } };

// Paged (EC-31): `page` starts at 1; `hasMore` tells the client whether to offer "Load more".
export async function listBookings(user, { scope = 'all', status, page = 1, limit = PAGE_SIZE }) {
  const owner = {
    [ROLES.CUSTOMER]: { customerId: user.id },
    [ROLES.PROVIDER]: { providerUserId: user.id },
  }[user.role] ?? {};
  const statusFilter = status ?? SCOPES[scope];
  const filter = { ...owner, ...(statusFilter && { status: statusFilter }) };
  const sort = scope === 'upcoming' ? { startsAt: 1 } : { startsAt: -1 };
  const rows = await Booking.find(filter).sort(sort).skip((page - 1) * limit).limit(limit + 1);
  return { items: rows.slice(0, limit), page, hasMore: rows.length > limit };
}
