// Explainable ranking, paper Section VI-B: formulas, stage-1 filters, weight
// profiles, admin-edited weights and reason labels.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { loginAsNewAdmin, makeReadyProvider, registerAs } from './helpers/factory.js';
import { MONDAY, MONDAY_8AM, PUNE, appWithClock, book } from './helpers/booking.js';
import { settled } from '../src/utils/events.js';
import { DEFAULT_RANKING_WEIGHTS } from '../src/config/constants.js';
import { bayesianRating, factorsFor, rankCandidates, reasonsFor } from '../src/modules/ranking/ranking.js';
import { AuditLog } from '../src/modules/admin/audit.model.js';
import { Booking } from '../src/modules/bookings/booking.model.js';
import { Provider } from '../src/modules/providers/provider.model.js';

const { app, clock } = appWithClock();
before(startDb);
after(stopDb);
beforeEach(async () => {
  await settled();
  await clearDb();
  clock.t = new Date(MONDAY_8AM);
});

const search = (q = {}) => request(app).get('/api/v1/providers/search').query({ category: 'electrician', ...PUNE, ...q });
const near = (km) => ({ lat: PUNE.lat + km / 111, lng: PUNE.lng }); // 1 degree of latitude is about 111 km
const base = {
  distanceKm: 2, serviceRadiusKm: 10, ratingSum: 0, ratingCount: 0, pricePaise: 30000, experienceYears: 0,
  reliability: { acceptanceRate: 1, cancellationRate: 0, fromPlatform: true }, hoursToSlot: 0, slotLabel: 'today at 10:00',
};

test('the Bayesian rating matches the paper example', () => {
  // Platform average 4.2, one 5-star review: (5 x 4.2 + 5) / 6 = 4.33
  assert.equal(bayesianRating({ ratingSum: 5, ratingCount: 1 }, 4.2).toFixed(2), '4.33');
  // Many good reviews keep their own average.
  assert.ok(bayesianRating({ ratingSum: 4.8 * 200, ratingCount: 200 }, 4.2) > 4.78);
  assert.equal(bayesianRating({ ratingSum: 0, ratingCount: 0 }, null), null, 'no prior without any reviews');
});

test('each factor is scaled to 0..1 as written in the paper', () => {
  const f = factorsFor({
    ...base, distanceKm: 2.5, ratingSum: 9, ratingCount: 2, pricePaise: 40000, experienceYears: 4,
    reliability: { acceptanceRate: 0.9, cancellationRate: 0.1 }, hoursToSlot: 12,
  }, { priceRange: { min: 30000, max: 50000 }, platformMean: 4 });
  assert.equal(f.distance, 0.75); // 1 - 2.5 / 10
  assert.equal(f.rating.toFixed(4), ((5 * 4 + 9) / 7 / 5).toFixed(4));
  assert.equal(f.price, 0.5); // halfway between the cheapest and the dearest
  assert.equal(f.reliability.toFixed(2), '0.81'); // 0.9 x (1 - 0.1)
  assert.equal(f.time, 0.75); // 1 - 12 / 48
  assert.equal(f.experience, 0.4); // 4 / 10
  const same = factorsFor({ ...base, hoursToSlot: 100, experienceYears: 25 }, { priceRange: { min: 1, max: 1 }, platformMean: 4 });
  assert.deepEqual([same.price, same.time, same.experience], [1, 0, 1]);
});

test('urgent requests favour the nearer provider who is free sooner', () => {
  const cheapLater = { ...base, providerId: 'a', distanceKm: 6, pricePaise: 20000, hoursToSlot: 30 };
  const closeNow = { ...base, providerId: 'b', distanceKm: 1, pricePaise: 45000, hoursToSlot: 0.5 };
  const order = (w) => rankCandidates([cheapLater, closeNow], w).map((r) => r.providerId);
  assert.equal(order(DEFAULT_RANKING_WEIGHTS.urgent)[0], 'b');
  const weights = { distance: 0, rating: 0, price: 1, reliability: 0, time: 0, experience: 0 };
  assert.equal(order(weights)[0], 'a', 'price alone puts the cheaper one first');
});

test('reason labels come from the largest weighted terms, and new providers say so', () => {
  const c = { ...base, distanceKm: 0.8, ratingSum: 46 * 4, ratingCount: 40, experienceYears: 12 };
  const f = factorsFor(c, { priceRange: { min: 30000, max: 30000 }, platformMean: 4.2 });
  const reasons = reasonsFor(c, f, DEFAULT_RANKING_WEIGHTS.normal);
  assert.equal(reasons.length, 3);
  assert.deepEqual(reasons.map((r) => r.factor), ['rating', 'distance', 'price']);
  assert.equal(reasons[0].text, '4.6 / 5 from 40 reviews');

  const fresh = { ...base, ratingSum: 5, ratingCount: 1 };
  const labels = reasonsFor(fresh, factorsFor(fresh, { priceRange: { min: 1, max: 1 }, platformMean: 4.2 }), DEFAULT_RANKING_WEIGHTS.normal);
  assert.equal(labels.at(-1).text, 'New');
  assert.ok(!labels.some((l) => l.factor === 'rating'), 'one review is not shown as a rating reason');
  assert.ok(!labels.some((l) => l.factor === 'reliability'), 'platform-average reliability is not a reason');
});

test('search ranks by score and explains each result', async () => {
  const close = await makeReadyProvider(app, near(1));
  const far = await makeReadyProvider(app, near(8));
  const res = await search().expect(200);
  assert.equal(res.body.profile, 'normal');
  assert.deepEqual(res.body.results.map((r) => r.id), [String(close.provider._id), String(far.provider._id)]);
  const top = res.body.results[0];
  assert.ok(top.score > res.body.results[1].score);
  assert.deepEqual(Object.keys(top.factors), ['distance', 'rating', 'price', 'reliability', 'time', 'experience']);
  assert.equal(top.isNew, true);
  assert.equal(top.reasons.at(-1).text, 'New');
  assert.deepEqual(top.earliestSlot, { date: MONDAY, startUnit: 18, label: 'today at 09:00' });
});

test('a provider with no free time within 48 hours is filtered out', async () => {
  const busy = await makeReadyProvider(app, near(1));
  const free = await makeReadyProvider(app, near(3));
  // Busy is off all week except Monday 09:00-10:00, which is already taken.
  await busy.agent.put('/api/v1/availability/me').send({ weekly: [{ day: 1, startUnit: 18, endUnit: 20 }], travelBufferUnits: 0 }).expect(200);
  const customer = (await registerAs(app, 'customer')).agent;
  await book(customer, { serviceId: busy.offering.id, startUnit: 18 }).expect(201);
  const ids = (await search().expect(200)).body.results.map((r) => r.id);
  assert.deepEqual(ids, [String(free.provider._id)]);
  // Asked for next week instead, the busy provider is free again on Monday.
  const later = (await search({ date: '2026-11-09', startUnit: 18 }).expect(200)).body.results.map((r) => r.id);
  assert.ok(later.includes(String(busy.provider._id)));
});

test('the earliest slot moves with the requested time; urgent means now', async () => {
  await makeReadyProvider(app, near(1));
  const asked = (await search({ date: '2026-11-04', startUnit: 28 }).expect(200)).body.results[0];
  assert.deepEqual([asked.earliestSlot.date, asked.earliestSlot.startUnit], ['2026-11-04', 28]);
  const urgent = (await search({ urgent: 'true', date: '2026-11-04', startUnit: 28 }).expect(200)).body;
  assert.equal(urgent.profile, 'urgent');
  assert.equal(urgent.results[0].earliestSlot.date, MONDAY);
  await search({ date: '2026-12-30' }).expect(400);
  await search({ startUnit: 20 }).expect(400);
});

test('reliability uses the last decided requests and counts no-shows against the provider', async () => {
  const p = await makeReadyProvider(app, near(1));
  const customer = (await registerAs(app, 'customer')).agent;
  // Five decided requests: 4 accepted (one of them a no-show), 1 rejected.
  const history = (actions) => actions.map((action) => ({ action, status: 'PENDING', role: 'provider', at: clock.t }));
  const rows = [
    ...[1, 2, 3].map(() => ({ status: 'COMPLETED', history: history(['create', 'accept', 'complete']) })),
    { status: 'CANCELLED', history: history(['create', 'accept', 'noShow']), cancel: { by: 'system' } },
    { status: 'REJECTED', history: history(['create', 'reject']) },
    { status: 'CANCELLED', history: history(['create', 'cancel']), cancel: { by: 'customer' } }, // not decided
  ];
  const { body: template } = await book(customer, { serviceId: p.offering.id }).expect(201);
  const doc = (await Booking.findById(template.id)).toObject();
  await Booking.deleteMany({});
  await Booking.insertMany(rows.map((r, i) => ({ ...doc, _id: undefined, startUnit: 20 + i, ...r })));
  const top = (await search().expect(200)).body.results[0];
  assert.equal(top.factors.reliability, 0.6); // a = 4/5, c = 1/4 -> 0.8 x 0.75
  assert.ok(top.reasons.every((r) => r.factor !== 'reliability' || r.text === 'Accepts 80% of requests'));
});

test('admins change the weights with an audit trail, and search follows them', async () => {
  // Two candidates always span the whole price range, so the price terms differ by 0.15;
  // the distance terms must differ by more for the nearer one to win by default.
  const cheapFar = await makeReadyProvider(app, { ...near(9), service: { category: 'electrician', title: 'Fan', pricingModel: 'FIXED', pricePaise: 19900, durationMinutes: 60 } });
  const dearNear = await makeReadyProvider(app, { ...near(0.5), service: { category: 'electrician', title: 'Fan', pricingModel: 'FIXED', pricePaise: 59900, durationMinutes: 60 } });
  assert.equal((await search().expect(200)).body.results[0].id, String(dearNear.provider._id));

  const { agent: admin } = await loginAsNewAdmin(app);
  const view = (await admin.get('/api/v1/admin/ranking-weights').expect(200)).body;
  assert.deepEqual(view.weights, view.defaults);
  const bad = await admin.put('/api/v1/admin/ranking-weights')
    .send({ profile: 'normal', weights: { ...view.defaults.normal, price: 0.5 } }).expect(400);
  assert.equal(bad.body.error.code, 'VALIDATION_ERROR');

  const priceFirst = { distance: 0.05, rating: 0.05, price: 0.8, reliability: 0.04, time: 0.03, experience: 0.03 };
  const saved = (await admin.put('/api/v1/admin/ranking-weights').send({ profile: 'normal', weights: priceFirst }).expect(200)).body;
  assert.deepEqual(saved.weights.normal, priceFirst);
  assert.deepEqual(saved.weights.urgent, view.defaults.urgent, 'the other profile is untouched');
  assert.equal((await search().expect(200)).body.results[0].id, String(cheapFar.provider._id));
  const log = await AuditLog.findOne({ action: 'ranking.weights' });
  assert.deepEqual([log.meta.profile, log.meta.to.price, log.meta.from.price], ['normal', 0.8, 0.15]);

  const customer = (await registerAs(app, 'customer')).agent;
  await customer.get('/api/v1/admin/ranking-weights').expect(403);
});

test('ratings shift the order once a provider has reviews', async () => {
  const a = await makeReadyProvider(app, near(2));
  const b = await makeReadyProvider(app, near(2.2));
  await Provider.updateOne({ _id: b.provider._id }, { ratingSum: 235, ratingCount: 49 }); // 4.8 from 49 reviews
  await Provider.updateOne({ _id: a.provider._id }, { ratingSum: 30, ratingCount: 10 }); // 3.0 from 10 reviews
  const res = (await search().expect(200)).body.results;
  assert.equal(res[0].id, String(b.provider._id));
  assert.equal(res[0].isNew, false);
  assert.ok(res[0].reasons.some((r) => r.factor === 'rating'));
});

test('"Lowest price" is said only when prices differ', () => {
  const a = { ...base, providerId: 'a', pricePaise: 14900 };
  const b = { ...base, providerId: 'b', pricePaise: 14900, distanceKm: 3 };
  const w = { distance: 0, rating: 0, price: 1, reliability: 0, time: 0, experience: 0 };
  assert.ok(rankCandidates([a, b], w).every((r) => r.reasons[0].text === 'From Rs. 149'));
  const ranked = rankCandidates([a, { ...b, pricePaise: 19900 }], w);
  assert.equal(ranked[0].reasons[0].text, 'Lowest price here, Rs. 149');
});
