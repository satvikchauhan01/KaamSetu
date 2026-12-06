import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { registerAs } from './helpers/factory.js';
import { MONDAY, MONDAY_8AM, appWithClock, book, setupProvider } from './helpers/booking.js';
import { SlotLock } from '../src/modules/bookings/slotLock.model.js';

const { app, clock } = appWithClock();
let provider;
let customer;

before(startDb);
after(stopDb);
beforeEach(async () => {
  await clearDb();
  clock.t = new Date(MONDAY_8AM);
  provider = await setupProvider(app);
  customer = (await registerAs(app, 'customer')).agent;
});

test('blocked time is locked and cannot be booked', async () => {
  const res = await provider.agent.post('/api/v1/availability/blocks')
    .send({ date: MONDAY, startUnit: 24, endUnit: 28, reason: 'Family function' }).expect(201);
  assert.equal(await SlotLock.countDocuments({ blockId: res.body.id, state: 'BLOCKED' }), 4);

  const slots = await customer.get('/api/v1/bookings/slots').query({ serviceId: provider.fixed.id, date: MONDAY }).expect(200);
  assert.ok([23, 24, 25, 26, 27].every((u) => !slots.body.starts.includes(u)));
  const taken = await book(customer, { serviceId: provider.fixed.id, startUnit: 25 }).expect(409);
  assert.equal(taken.body.error.code, 'SLOT_TAKEN');

  const list = await provider.agent.get('/api/v1/availability/blocks').expect(200);
  assert.equal(list.body.blocks.length, 1);
});

test('time with a booking cannot be blocked; deleting a block frees the time', async () => {
  await book(customer, { serviceId: provider.fixed.id, startUnit: 21 }).expect(201);
  const clash = await provider.agent.post('/api/v1/availability/blocks')
    .send({ date: MONDAY, startUnit: 20, endUnit: 23 }).expect(409);
  assert.equal(clash.body.error.code, 'SLOT_TAKEN');

  const { body: block } = await provider.agent.post('/api/v1/availability/blocks')
    .send({ date: MONDAY, startUnit: 30, endUnit: 34 }).expect(201);
  await provider.agent.delete(`/api/v1/availability/blocks/${block.id}`).expect(204);
  await book(customer, { serviceId: provider.fixed.id, startUnit: 31 }).expect(201);
  await provider.agent.delete(`/api/v1/availability/blocks/${block.id}`).expect(404);
});

test('block input is validated and limited to providers', async () => {
  await provider.agent.post('/api/v1/availability/blocks').send({ date: MONDAY, startUnit: 30, endUnit: 30 }).expect(400);
  const past = await provider.agent.post('/api/v1/availability/blocks')
    .send({ date: '2026-10-30', startUnit: 20, endUnit: 22 }).expect(400);
  assert.equal(past.body.error.code, 'BAD_DATE');
  await customer.post('/api/v1/availability/blocks').send({ date: MONDAY, startUnit: 20, endUnit: 22 }).expect(403);
});
