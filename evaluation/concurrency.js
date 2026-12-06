// Phase 10 concurrency experiment (paper Section VIII-A, Table VII).
//
// Compares:
//   1. naive_check_then_insert: checks Booking overlap, then inserts without
//      slot_locks or a transaction (demonstrates write-skew double bookings).
//   2. kaamsetu_same_unit: real POST /api/v1/bookings with slot_locks unique
//      index + MongoDB transaction on identical slot units.
//   3. kaamsetu_overlapping_lengths: real POST /api/v1/bookings with 90-min
//      (units 21..23) and 60-min (units 23..24) jobs racing on shared unit 23.
//
// Usage:
//   node evaluation/concurrency.js [--trials 50] [--requests 100] [--out evaluation/results/concurrency.json]
import fs from 'node:fs';
import path from 'node:path';
import {
  EVAL_DATE, EVAL_NOW, PUNE, apiJson, createCustomers, createVerifiedProvider,
  parseArgs, rootPath, startEvalServer, systemMetadata,
} from './lib/evalServer.js';

const { default: express } = await import('express');
const { errorHandler } = await import('../server/src/middleware/error.js');
const { requireAuth, requireRole } = await import('../server/src/middleware/auth.js');
const { validate } = await import('../server/src/middleware/validate.js');
const { createBookingSchema } = await import('../server/src/modules/bookings/bookings.validation.js');
const { Booking } = await import('../server/src/modules/bookings/booking.model.js');
const { ACTIVE_STATUSES, setInitialStatus } = await import('../server/src/modules/bookings/booking.state.js');
const { SlotLock } = await import('../server/src/modules/bookings/slotLock.model.js');
const { Offering } = await import('../server/src/modules/providers/offering.model.js');
const { Provider } = await import('../server/src/modules/providers/provider.model.js');
const { getAvailabilityForProvider } = await import('../server/src/modules/availability/availability.service.js');
const { assertBookable } = await import('../server/src/modules/bookings/slots.service.js');
const { ROLES } = await import('../server/src/config/constants.js');
const { conflict } = await import('../server/src/utils/errors.js');
const { toPoint } = await import('../server/src/utils/mongo.js');
const { slotStart, unitsForDuration } = await import('../server/src/utils/time.js');
const { settled } = await import('../server/src/utils/events.js');

const args = parseArgs(process.argv.slice(2));
const TRIALS = Number(args.trials ?? 50);
const REQUESTS_PER_TRIAL = Number(args.requests ?? 100);
const OUT_FILE = path.resolve(args.out ?? rootPath('evaluation', 'results', 'concurrency.json'));

// Naive check-then-insert baseline mounted on the same HTTP/Express stack.
function mountNaiveEndpoint(outerApp) {
  outerApp.use(express.json({ limit: '100kb' }));
  outerApp.post(
    '/api/v1/eval/naive-bookings',
    requireAuth,
    requireRole(ROLES.CUSTOMER),
    validate(createBookingSchema),
    async (req, res) => {
      const input = req.valid.body;
      const offering = await Offering.findById(input.serviceId);
      const provider = await Provider.findById(offering.providerId);
      const availability = await getAvailabilityForProvider(provider._id);
      const workUnits = unitsForDuration(offering.durationMinutes);
      const units = workUnits + availability.travelBufferUnits;
      assertBookable({ availability, date: input.date, startUnit: input.startUnit, workUnits, now: EVAL_NOW });

      // Classic check-then-insert race: reads active bookings without locking.
      const existing = await Booking.findOne({
        providerId: provider._id,
        date: input.date,
        status: { $in: ACTIVE_STATUSES },
        startUnit: { $lt: input.startUnit + units },
        $expr: { $gt: [{ $add: ['$startUnit', '$units'] }, input.startUnit] },
      }).lean();
      if (existing) throw conflict('SLOT_TAKEN', 'This time slot was just taken');

      const booking = new Booking({
        customerId: req.user.id,
        providerId: provider._id,
        providerUserId: provider.userId,
        serviceId: offering._id,
        service: offering.toObject(),
        date: input.date,
        startUnit: input.startUnit,
        workUnits,
        units,
        startsAt: slotStart(input.date, input.startUnit),
        endsAt: slotStart(input.date, input.startUnit + workUnits),
        holdExpiresAt: new Date(EVAL_NOW.getTime() + 15 * 60 * 1000),
        address: { ...input.address, location: toPoint(input.address.location) },
        notes: input.notes,
        urgent: input.urgent,
      });
      setInitialStatus(booking, { ...req.user, now: EVAL_NOW });
      await booking.save();
      res.status(201).json(booking);
    },
  );
  outerApp.use('/api/v1/eval', errorHandler);
}

const addressBody = {
  line1: 'Flat 4, Eval Building',
  locality: 'Shivajinagar',
  city: 'Pune',
  pincode: '411005',
  location: PUNE,
};

async function verifySlotLockInvariants(providerId) {
  const bookings = await Booking.find({ providerId }).lean();
  for (const b of bookings) {
    const locks = await SlotLock.find({ bookingId: b._id }).lean();
    if (locks.length !== b.units) return false;
    const valid = locks.every((l) => l.date === b.date && l.unit >= b.startUnit && l.unit < b.startUnit + b.units);
    if (!valid) return false;
  }
  const totalLocks = await SlotLock.countDocuments({ providerId });
  const expectedLocks = bookings.reduce((sum, b) => sum + b.units, 0);
  return totalLocks === expectedLocks;
}

async function runMode({ name, label, endpoint, baseUrl, provider, customers, requestFactory, checkInvariants }) {
  const trials = [];
  for (let t = 0; t < TRIALS; t++) {
    await settled();
    await Promise.all([
      Booking.deleteMany({ providerId: provider.providerId }),
      SlotLock.deleteMany({ providerId: provider.providerId }),
      Provider.updateOne({ _id: provider.providerId }, { $set: { 'stats.requests': 0 } }),
    ]);

    const responses = await Promise.all(
      Array.from({ length: REQUESTS_PER_TRIAL }, (_, i) => {
        const body = requestFactory(i);
        return apiJson(baseUrl, endpoint, { method: 'POST', token: customers[i].token, body });
      }),
    );

    const statusCounts = {};
    const conflictCodes = {};
    for (const r of responses) {
      statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
      if (r.status >= 400 && r.data?.error?.code) {
        conflictCodes[r.data.error.code] = (conflictCodes[r.data.error.code] || 0) + 1;
      }
    }

    const dbBookings = await Booking.countDocuments({ providerId: provider.providerId });
    const dbLocks = await SlotLock.countDocuments({ providerId: provider.providerId });
    const invariantOk = checkInvariants ? await verifySlotLockInvariants(provider.providerId) : null;
    trials.push({
      trial: t + 1,
      http201: statusCounts[201] || 0,
      http409: statusCounts[409] || 0,
      otherStatuses: Object.fromEntries(Object.entries(statusCounts).filter(([s]) => s !== '201' && s !== '409')),
      errorCodes: conflictCodes,
      dbBookings,
      dbLocks,
      doubleBooked: dbBookings > 1,
      invariantOk,
    });
  }

  const totalSuccess = trials.reduce((s, x) => s + x.dbBookings, 0);
  const doubleBookingTrials = trials.filter((x) => x.doubleBooked).length;
  const maxSuccessInTrial = Math.max(...trials.map((x) => x.dbBookings));
  const minSuccessInTrial = Math.min(...trials.map((x) => x.dbBookings));
  const allInvariantsOk = checkInvariants ? trials.every((x) => x.invariantOk) : null;

  return {
    mode: name,
    label,
    trials: TRIALS,
    requestsPerTrial: REQUESTS_PER_TRIAL,
    avgSuccessfulBookingsPerTrial: Math.round((totalSuccess / TRIALS) * 1000) / 1000,
    minSuccessfulBookingsPerTrial: minSuccessInTrial,
    maxSuccessfulBookingsPerTrial: maxSuccessInTrial,
    trialsWithDoubleBooking: doubleBookingTrials,
    doubleBookingRatePct: Math.round((doubleBookingTrials / TRIALS) * 10000) / 100,
    allSlotLockInvariantsHeld: allInvariantsOk,
    trialDetails: trials,
  };
}

const startedAt = new Date();
const envServer = await startEvalServer({
  now: () => EVAL_NOW,
  useMemory: Boolean(args.memory),
  beforeMount: mountNaiveEndpoint,
});

try {
  const customers = await createCustomers(REQUESTS_PER_TRIAL);
  const provider = await createVerifiedProvider();
  const fixedService = provider.services.find((s) => s.pricingModel === 'FIXED');
  const hourlyService = provider.services.find((s) => s.pricingModel === 'HOURLY');

  const modes = [];
  modes.push(await runMode({
    name: 'naive_check_then_insert',
    label: 'Naive check-then-insert',
    endpoint: '/api/v1/eval/naive-bookings',
    baseUrl: envServer.baseUrl,
    provider,
    customers,
    checkInvariants: false,
    requestFactory: () => ({ serviceId: fixedService.id, date: EVAL_DATE, startUnit: 21, address: addressBody }),
  }));

  modes.push(await runMode({
    name: 'kaamsetu_same_unit',
    label: 'KaamSetu slot locks (same unit)',
    endpoint: '/api/v1/bookings',
    baseUrl: envServer.baseUrl,
    provider,
    customers,
    checkInvariants: true,
    requestFactory: () => ({ serviceId: fixedService.id, date: EVAL_DATE, startUnit: 21, address: addressBody }),
  }));

  modes.push(await runMode({
    name: 'kaamsetu_overlapping_lengths',
    label: 'KaamSetu slot locks (overlapping lengths)',
    endpoint: '/api/v1/bookings',
    baseUrl: envServer.baseUrl,
    provider,
    customers,
    checkInvariants: true,
    requestFactory: (i) => (i % 2 === 0
      ? { serviceId: hourlyService.id, date: EVAL_DATE, startUnit: 21, address: addressBody } // 90m -> units 21,22,23
      : { serviceId: fixedService.id, date: EVAL_DATE, startUnit: 23, address: addressBody }), // 60m -> units 23,24
  }));

  const output = {
    script: 'evaluation/concurrency.js',
    ranAt: startedAt.toISOString(),
    environment: systemMetadata({ dbSource: envServer.dbSource, mongoVersion: envServer.mongoVersion }),
    config: { trials: TRIALS, requestsPerTrial: REQUESTS_PER_TRIAL },
    summary: modes.map(({ trialDetails, ...rest }) => rest),
    modes,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, `${JSON.stringify(output, null, 2)}\n`);

  console.log(`\nConcurrency experiment (${TRIALS} trials x ${REQUESTS_PER_TRIAL} parallel requests, ${envServer.dbSource})`);
  for (const s of output.summary) {
    console.log(
      `- ${s.label.padEnd(42)} avgSuccess=${String(s.avgSuccessfulBookingsPerTrial).padEnd(7)} doubleBookingTrials=${s.trialsWithDoubleBooking}/${s.trials}`
      + (s.allSlotLockInvariantsHeld !== null ? ` invariantsOk=${s.allSlotLockInvariantsHeld}` : ''),
    );
  }
  console.log(`Saved: ${path.relative(rootPath(), OUT_FILE)}`);
} finally {
  await envServer.stop();
}
