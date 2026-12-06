import { ROLES } from '../../config/constants.js';
import { unitLabel } from '../../utils/time.js';
import { User } from '../auth/user.model.js';
import { BOOKING_STATUS, CONTACT_VISIBLE_STATUSES } from './booking.state.js';

const latLng = (p) => (p?.coordinates ? { lat: p.coordinates[1], lng: p.coordinates[0] } : null);

// Contact masking (R6.4): the provider's phone and the customer's exact address
// and phone are shared only after acceptance, and only with the two parties.
export function bookingView(b, viewer, { customer, providerUser }) {
  const reveal = CONTACT_VISIBLE_STATUSES.includes(b.status);
  const isAdmin = viewer.role === ROLES.ADMIN;
  const isCustomer = viewer.role === ROLES.CUSTOMER;
  const isProvider = viewer.role === ROLES.PROVIDER;
  const a = b.address;
  const address = isCustomer || isAdmin || reveal
    ? { line1: a.line1, landmark: a.landmark, locality: a.locality, city: a.city, pincode: a.pincode, location: latLng(a.location) }
    : { locality: a.locality, city: a.city };

  return {
    id: String(b._id),
    status: b.status,
    serviceId: String(b.serviceId),
    service: b.service,
    date: b.date,
    startUnit: b.startUnit,
    workUnits: b.workUnits,
    units: b.units,
    timeLabel: `${unitLabel(b.startUnit)} to ${unitLabel(b.startUnit + b.workUnits)}`,
    startsAt: b.startsAt,
    endsAt: b.endsAt,
    holdExpiresAt: b.status === BOOKING_STATUS.PENDING ? b.holdExpiresAt : null,
    urgent: b.urgent,
    notes: b.notes,
    address,
    customer: {
      name: customer?.name ?? 'Customer',
      ...((isProvider && reveal) || isAdmin ? { phone: customer?.phone } : {}),
    },
    provider: {
      id: String(b.providerId),
      name: providerUser?.name ?? 'Provider',
      ...((isCustomer && reveal) || isAdmin ? { phone: providerUser?.phone } : {}),
    },
    quote: b.quote?.sentAt ? b.quote : null,
    cancel: b.cancel?.by ? b.cancel : null,
    workStartedAt: b.workStartedAt ?? null,
    workEndedAt: b.workEndedAt ?? null,
    rescheduleCount: b.rescheduleCount,
    revisitOf: b.revisitOf ? String(b.revisitOf) : null,
    issueId: b.issueId ? String(b.issueId) : null,
    history: b.history,
    createdAt: b.createdAt,
  };
}

async function usersById(ids) {
  const users = await User.find({ _id: { $in: ids } }).select('name phone').lean();
  return new Map(users.map((u) => [String(u._id), u]));
}

export async function viewMany(bookings, viewer) {
  const users = await usersById(bookings.flatMap((b) => [b.customerId, b.providerUserId]));
  return bookings.map((b) => bookingView(b, viewer, {
    customer: users.get(String(b.customerId)),
    providerUser: users.get(String(b.providerUserId)),
  }));
}

export async function viewOne(booking, viewer) {
  return (await viewMany([booking], viewer))[0];
}
