// Phase 10 latency benchmark (paper Section VIII-B, Table VIII), plain Node instead of k6.
//
// Measures p50, p95, p99, mean and error rate under concurrent virtual users for:
//   1. GET  /api/v1/providers/search
//   2. POST /api/v1/bookings
//   3. POST /api/v1/bookings/:bookingId/accept
//   4. POST /api/v1/classify
//
// Usage:
//   node evaluation/latency.js [--concurrency 50] [--requests 200] [--out evaluation/results/latency.json]
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import {
  EVAL_DATE, EVAL_NOW, apiJson, createCustomers, latencyStats,
  parseArgs, rootPath, startEvalServer, systemMetadata,
} from './lib/evalServer.js';
import { loadDataset } from './classifier/dataset.js';
import { DEFAULT_DATASET, stratifiedSplit } from './classifier/split.js';

const { CATEGORIES, DEFAULT_WEEKLY_HOURS, ROLES } = await import('../server/src/config/constants.js');
const { DEMO_CITY, DEMO_HOURS, DEMO_PROVIDERS, DEMO_SERVICES } = await import('../server/src/seed/seed.data.js');
const { User } = await import('../server/src/modules/auth/user.model.js');
const { signToken } = await import('../server/src/modules/auth/auth.service.js');
const { Provider } = await import('../server/src/modules/providers/provider.model.js');
const { Offering } = await import('../server/src/modules/providers/offering.model.js');
const { Availability } = await import('../server/src/modules/availability/availability.model.js');
const { addDays } = await import('../server/src/utils/time.js');

const args = parseArgs(process.argv.slice(2));
const CONCURRENCY = Number(args.concurrency ?? 50);
const REQUESTS = Number(args.requests ?? 200);
const OUT_FILE = path.resolve(args.out ?? rootPath('evaluation', 'results', 'latency.json'));

async function runPool(total, concurrency, task) {
  let cursor = 0;
  const results = new Array(total);
  const worker = async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= total) break;
      results[idx] = await task(idx);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker));
  return results;
}

function summarizeEndpoint(name, method, endpointPath, results, wallMs) {
  const statusCounts = {};
  const latencies = [];
  let errors = 0;
  for (const r of results) {
    statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
    latencies.push(r.ms);
    if (r.status >= 400 || r.status === 0) errors++;
  }
  const stats = latencyStats(latencies);
  return {
    name,
    method,
    endpoint: endpointPath,
    concurrency: CONCURRENCY,
    requests: results.length,
    wallTimeMs: Math.round(wallMs),
    rps: Math.round((results.length / (wallMs / 1000)) * 100) / 100,
    errorCount: errors,
    errorRatePct: Math.round((errors / results.length) * 10000) / 100,
    statusCounts,
    ...stats,
  };
}

// Seeds the 47 verified demo providers from seed.data.js so search/rank runs over a realistic city.
async function seedProviders() {
  const passwordHash = await bcrypt.hash('eval1234', 4);
  const seeded = [];
  for (const [i, p] of DEMO_PROVIDERS.entries()) {
    if (!p.verified) continue;
    const user = await User.create({
      name: p.name,
      phone: `93000001${String(i).padStart(2, '0')}`,
      passwordHash,
      role: ROLES.PROVIDER,
    });
    const provider = await Provider.create({
      userId: user._id,
      bio: p.bio,
      categories: [p.category, ...(p.also ?? [])],
      experienceYears: p.experienceYears,
      area: `${p.area}, ${DEMO_CITY.name}`,
      serviceRadiusKm: p.radiusKm,
      location: { type: 'Point', coordinates: [DEMO_CITY.lng + p.dLng, DEMO_CITY.lat + p.dLat] },
      verification: { status: 'VERIFIED', note: 'Eval seed' },
    });
    const weekly = DEMO_HOURS[p.hours] ?? DEFAULT_WEEKLY_HOURS;
    await Availability.create({ providerId: provider._id, weekly, travelBufferUnits: 0 });
    const services = await Offering.insertMany(
      [p.category, ...(p.also ?? [])].flatMap((category) => DEMO_SERVICES[category].map((s) => ({
        ...s,
        category,
        providerId: provider._id,
      }))),
    );
    seeded.push({
      providerId: String(provider._id),
      token: signToken(user),
      weekly,
      lat: DEMO_CITY.lat + p.dLat,
      lng: DEMO_CITY.lng + p.dLng,
      services: services.map((s) => ({ id: String(s._id), durationMinutes: s.durationMinutes })),
    });
  }
  return seeded;
}

// Generates guaranteed non-overlapping bookable slots across the seeded providers so
// every POST /bookings request measures a real transactional booking (201) rather than 400/409.
function buildBookingPlans(providers, count) {
  const plans = [];
  for (let dayOffset = 1; dayOffset <= 20 && plans.length < count; dayOffset++) {
    const date = addDays(EVAL_DATE, dayOffset);
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    for (const p of providers) {
      const win = p.weekly.find((w) => w.day === dow);
      if (!win) continue;
      const service = p.services[0];
      const unitsNeeded = Math.ceil(service.durationMinutes / 30);
      for (let startUnit = win.startUnit; startUnit + unitsNeeded <= win.endUnit; startUnit += unitsNeeded) {
        plans.push({
          providerToken: p.token,
          body: {
            serviceId: service.id,
            date,
            startUnit,
            address: {
              line1: 'Flat 10, Latency Test Building',
              locality: 'Shivajinagar',
              city: 'Pune',
              pincode: '411005',
              location: { lat: p.lat, lng: p.lng },
            },
          },
        });
        if (plans.length >= count) break;
      }
      if (plans.length >= count) break;
    }
  }
  if (plans.length < count) throw new Error(`Only built ${plans.length} slots for ${count} requests`);
  return plans;
}

const startedAt = new Date();
const envServer = await startEvalServer({ now: () => EVAL_NOW, useMemory: Boolean(args.memory) });

try {
  const providers = await seedProviders();
  const customers = await createCustomers(REQUESTS);
  const plans = buildBookingPlans(providers, REQUESTS);
  const testRows = stratifiedSplit(loadDataset(DEFAULT_DATASET)).test;

  // Warmup: ensure M2 model file is loaded and connection pool is active before timing.
  await apiJson(envServer.baseUrl, `/api/v1/providers/search?category=electrician&lat=${DEMO_CITY.lat}&lng=${DEMO_CITY.lng}`);
  await apiJson(envServer.baseUrl, '/api/v1/classify', { method: 'POST', body: { text: testRows[0].text } });

  const endpoints = [];

  // 1. Search and rank providers
  let t0 = performance.now();
  const searchRes = await runPool(REQUESTS, CONCURRENCY, (i) => {
    const category = CATEGORIES[i % CATEGORIES.length];
    const urgent = i % 3 === 0 ? '&urgent=true' : '';
    return apiJson(
      envServer.baseUrl,
      `/api/v1/providers/search?category=${category}&lat=${DEMO_CITY.lat}&lng=${DEMO_CITY.lng}${urgent}`,
    );
  });
  endpoints.push(summarizeEndpoint('Search and rank providers', 'GET', '/api/v1/providers/search', searchRes, performance.now() - t0));

  // 2. Create booking
  t0 = performance.now();
  const createRes = await runPool(REQUESTS, CONCURRENCY, async (i) => {
    const res = await apiJson(envServer.baseUrl, '/api/v1/bookings', {
      method: 'POST',
      token: customers[i].token,
      body: plans[i].body,
    });
    return { ...res, bookingId: res.data?.id, providerToken: plans[i].providerToken };
  });
  endpoints.push(summarizeEndpoint('Create booking', 'POST', '/api/v1/bookings', createRes, performance.now() - t0));

  // 3. Update booking status (provider accepts the created bookings)
  const createdBookings = createRes.filter((r) => r.status === 201 && r.bookingId);
  t0 = performance.now();
  const acceptRes = await runPool(createdBookings.length, CONCURRENCY, (i) => apiJson(
    envServer.baseUrl,
    `/api/v1/bookings/${createdBookings[i].bookingId}/accept`,
    { method: 'POST', token: createdBookings[i].providerToken },
  ));
  endpoints.push(summarizeEndpoint('Update booking status (accept)', 'POST', '/api/v1/bookings/:id/accept', acceptRes, performance.now() - t0));

  // 4. Classify problem text
  t0 = performance.now();
  const classifyRes = await runPool(REQUESTS, CONCURRENCY, (i) => apiJson(
    envServer.baseUrl,
    '/api/v1/classify',
    { method: 'POST', body: { text: testRows[i % testRows.length].text } },
  ));
  endpoints.push(summarizeEndpoint('Classify problem text', 'POST', '/api/v1/classify', classifyRes, performance.now() - t0));

  const output = {
    script: 'evaluation/latency.js',
    ranAt: startedAt.toISOString(),
    note: 'Plain Node HTTP benchmark instead of k6 (ROADMAP Phase 10, PAPER_SYNC row 2); RATE_LIMIT_ENABLED=false; M3 classifier off.',
    environment: systemMetadata({
      dbSource: envServer.dbSource,
      mongoVersion: envServer.mongoVersion,
      seededVerifiedProviders: providers.length,
    }),
    config: { concurrency: CONCURRENCY, requestsPerEndpoint: REQUESTS },
    endpoints,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, `${JSON.stringify(output, null, 2)}\n`);

  console.log(`\nLatency benchmark (${CONCURRENCY} concurrent workers, ${REQUESTS} requests/endpoint, ${envServer.dbSource})`);
  for (const e of endpoints) {
    console.log(
      `- ${e.name.padEnd(32)} p50=${String(e.p50Ms).padEnd(7)}ms  p95=${String(e.p95Ms).padEnd(7)}ms  errors=${e.errorRatePct}% (${e.rps} req/s)`,
    );
  }
  console.log(`Saved: ${path.relative(rootPath(), OUT_FILE)}`);
} finally {
  await envServer.stop();
}
