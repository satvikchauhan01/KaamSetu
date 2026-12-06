import assert from 'node:assert/strict';
import { createApp } from '../../src/app.js';
import { Booking } from '../../src/modules/bookings/booking.model.js';
import { SlotLock } from '../../src/modules/bookings/slotLock.model.js';
import { ACTIVE_STATUSES } from '../../src/modules/bookings/booking.state.js';
import { makeReadyProvider, registerAs } from './factory.js';

export const PUNE = { lat: 18.5204, lng: 73.8567 };

// Monday 2 November 2026, 08:00 India time. Default hours are Mon-Sat 09:00-18:00.
export const MONDAY = '2026-11-02';
export const TUESDAY = '2026-11-03';
export const SUNDAY = '2026-11-08';
export const MONDAY_8AM = new Date('2026-11-02T02:30:00Z');

export function appWithClock(start = MONDAY_8AM) {
  const clock = { t: new Date(start) };
  const app = createApp({ now: () => clock.t });
  clock.advanceMinutes = (m) => { clock.t = new Date(clock.t.getTime() + m * 60 * 1000); };
  return { app, clock };
}

export const address = (location = PUNE) => ({
  line1: 'Flat 4, Test Building', locality: 'Shivajinagar', city: 'Pune', pincode: '411005', location,
});

// Provider with three services: FIXED 60 min (2 units), INSPECTION 60 min, HOURLY 90 min (3 units).
export async function setupProvider(app, opts = {}) {
  const p = await makeReadyProvider(app, { lat: PUNE.lat + 0.01, lng: PUNE.lng, ...opts });
  const add = async (body) => (await p.agent.post('/api/v1/providers/me/services')
    .send({ category: 'electrician', ...body }).expect(201)).body;
  p.fixed = p.offering;
  p.inspection = await add({ title: 'Wiring fault check', pricingModel: 'INSPECTION', visitChargePaise: 14900, durationMinutes: 60 });
  p.hourly = await add({ title: 'Full house check', pricingModel: 'HOURLY', pricePaise: 40000, durationMinutes: 90 });
  return p;
}

export const book = (agent, { serviceId, date = MONDAY, startUnit = 21, location = PUNE, ...rest }) =>
  agent.post('/api/v1/bookings').send({ serviceId, date, startUnit, address: address(location), ...rest });

export async function customers(app, n) {
  const list = [];
  for (let i = 0; i < n; i++) list.push((await registerAs(app, 'customer')).agent);
  return list;
}

// Takes a fixed-price booking all the way to COMPLETED using the real OTP flow.
// Completed jobs keep their slot locks, so a second job in one test needs another startUnit.
export async function completeBooking(customer, provider, serviceId, startUnit = 21) {
  const { body: b } = await book(customer, { serviceId, startUnit }).expect(201);
  const url = `/api/v1/bookings/${b.id}`;
  await provider.post(`${url}/accept`).expect(200);
  await provider.post(`${url}/depart`).expect(200);
  const start = (await customer.get(`${url}/otp`).expect(200)).body.otp;
  await provider.post(`${url}/start`).send({ otp: start }).expect(200);
  const finish = (await customer.get(`${url}/otp`).expect(200)).body.otp;
  await provider.post(`${url}/complete`).send({ otp: finish }).expect(200);
  return b.id;
}

// Invariants that must hold after any sequence of operations:
// every active booking owns exactly its units, and no finished booking owns any.
export async function assertSlotInvariants() {
  const bookings = await Booking.find().lean();
  for (const b of bookings) {
    const locks = await SlotLock.find({ bookingId: b._id }).lean();
    if (ACTIVE_STATUSES.includes(b.status) || b.status === 'COMPLETED') {
      assert.equal(locks.length, b.units, `booking ${b._id} (${b.status}) should own ${b.units} units`);
      assert.ok(locks.every((l) => l.date === b.date && l.unit >= b.startUnit && l.unit < b.startUnit + b.units));
    } else {
      assert.equal(locks.length, 0, `finished booking ${b._id} (${b.status}) still owns units`);
    }
  }
}
