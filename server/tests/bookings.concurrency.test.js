// The core research claim (paper Section VI-A, Rule Book R4.1/R4.2): no matter how
// many requests arrive at the same moment, a provider is never booked twice.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import {
  MONDAY, MONDAY_8AM, TUESDAY, appWithClock, assertSlotInvariants, book, customers, setupProvider,
} from './helpers/booking.js';
import { Booking } from '../src/modules/bookings/booking.model.js';
import { SlotLock } from '../src/modules/bookings/slotLock.model.js';
import { expireStaleHolds } from '../src/modules/bookings/expiry.service.js';

const { app, clock } = appWithClock();
let provider;
let agents;

before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  clock.t = new Date(MONDAY_8AM);
  provider = await setupProvider(app);
  agents = await customers(app, 10);
});

const statusCounts = (responses) => responses.reduce((acc, r) => {
  const key = r.status === 409 ? `409 ${r.body.error.code}` : String(r.status);
  acc[key] = (acc[key] || 0) + 1;
  return acc;
}, {});

test('40 simultaneous requests for one slot: exactly one wins, five rounds in a row', async () => {
  // Fresh customers each round: a round's winner now holds a pending request, and the
  // per-provider pending limit (EC-14) would answer its next requests before the slot lock.
  const pool = [...agents, ...await customers(app, 40)];
  for (const [round, startUnit] of [19, 22, 25, 28, 31].entries()) {
    const roundAgents = pool.slice(round * 10, round * 10 + 10);
    const responses = await Promise.all(Array.from({ length: 40 }, (_, i) =>
      book(roundAgents[i % roundAgents.length], { serviceId: provider.fixed.id, startUnit })));
    assert.deepEqual(statusCounts(responses), { 201: 1, '409 SLOT_TAKEN': 39 }, `round at unit ${startUnit}`);
  }
  assert.equal(await Booking.countDocuments(), 5);
  assert.equal(await SlotLock.countDocuments(), 10);
  await assertSlotInvariants();
});

test('overlapping jobs of different lengths cannot both win; separate slots both can', async () => {
  const requests = [
    // 90-minute job at 10:30 uses units 21, 22, 23
    ...Array.from({ length: 15 }, (_, i) => book(agents[i % 10], { serviceId: provider.hourly.id, startUnit: 21 })),
    // 60-minute job at 11:30 uses units 23, 24: overlaps the job above at unit 23
    ...Array.from({ length: 15 }, (_, i) => book(agents[(i + 3) % 10], { serviceId: provider.fixed.id, startUnit: 23 })),
    // 60-minute job at 13:00 uses units 26, 27: does not overlap anything above
    ...Array.from({ length: 10 }, (_, i) => book(agents[(i + 5) % 10], { serviceId: provider.fixed.id, startUnit: 26 })),
  ];
  const responses = await Promise.all(requests);
  const won = (from, to) => responses.slice(from, to).filter((r) => r.status === 201).length;
  assert.equal(won(0, 30), 1, 'exactly one of the two overlapping jobs wins');
  assert.equal(won(30, 40), 1, 'the separate slot is booked once');
  assert.ok(responses.every((r) => r.status === 201 || r.body.error?.code === 'SLOT_TAKEN'));
  await assertSlotInvariants();
});

test('accept and expiry racing on the same booking always end in a consistent state', async () => {
  for (let i = 0; i < 8; i++) {
    clock.t = new Date(MONDAY_8AM);
    const { body: b } = await book(agents[i], { serviceId: provider.fixed.id, date: TUESDAY, startUnit: 18 + i * 2 }).expect(201);
    const holdEnd = new Date(b.holdExpiresAt);
    clock.t = new Date(holdEnd.getTime() - 1000); // the provider presses accept one second before the hold ends
    const [acceptRes] = await Promise.all([
      provider.agent.post(`/api/v1/bookings/${b.id}/accept`),
      expireStaleHolds(new Date(holdEnd.getTime() + 1000)), // the sweeper runs one second after
    ]);
    const final = await Booking.findById(b.id);
    assert.ok(['ACCEPTED', 'EXPIRED'].includes(final.status));
    assert.equal(acceptRes.status === 200, final.status === 'ACCEPTED', 'the API answer matches what was saved');
  }
  await assertSlotInvariants();
});

test('a reschedule and a new booking racing for the same slot: one wins', async () => {
  // 12:30 is more than two hours away, so rescheduling is allowed.
  const { body: existing } = await book(agents[0], { serviceId: provider.fixed.id, startUnit: 25 }).expect(201);
  for (const target of [30, 32, 34]) {
    const [moved, fresh] = await Promise.all([
      agents[0].post(`/api/v1/bookings/${existing.id}/reschedule`).send({ date: MONDAY, startUnit: target }),
      book(agents[1], { serviceId: provider.fixed.id, startUnit: target }),
    ]);
    const winners = [moved, fresh].filter((r) => r.status === 200 || r.status === 201);
    const losers = [moved, fresh].filter((r) => r.status === 409);
    assert.equal(winners.length, 1, `target unit ${target}`);
    assert.equal(losers[0].body.error.code, 'SLOT_TAKEN');
  }
  await assertSlotInvariants();
});
