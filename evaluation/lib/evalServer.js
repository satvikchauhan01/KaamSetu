// Shared server harness for Phase 10 evaluation scripts.
// Uses the real Express app and real MongoDB replica set (Docker on 27018 by
// default, using a dedicated `kaamsetu_eval` database so dev data stays intact).
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.LOG_LEVEL = 'silent';
process.env.CLASSIFIER_LLM = 'off';
process.env.EMAIL_PROVIDER = 'mock';
process.env.PAYMENT_PROVIDER = 'mock';
process.env.JWT_SECRET ||= 'eval-only-jwt-secret';
process.env.OTP_SECRET ||= 'eval-only-otp-secret';
process.env.MONGO_URI ||= 'mongodb://127.0.0.1:27018/kaamsetu_eval?replicaSet=rs0';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { default: express } = await import('express');
const { default: mongoose } = await import('mongoose');
const { MongoMemoryReplSet } = await import('mongodb-memory-server-core');
const { connectDb, disconnectDb, rebuildCollections } = await import('../../server/src/config/db.js');
const { createApp } = await import('../../server/src/app.js');
const { settled } = await import('../../server/src/utils/events.js');
const { DEFAULT_WEEKLY_HOURS, ROLES } = await import('../../server/src/config/constants.js');
const { User } = await import('../../server/src/modules/auth/user.model.js');
const { signToken } = await import('../../server/src/modules/auth/auth.service.js');
const { Provider } = await import('../../server/src/modules/providers/provider.model.js');
const { Offering } = await import('../../server/src/modules/providers/offering.model.js');
const { Availability } = await import('../../server/src/modules/availability/availability.model.js');

export const PUNE = { lat: 18.5204, lng: 73.8567 };
export const EVAL_NOW = new Date('2026-11-02T02:30:00Z'); // Monday 08:00 IST
export const EVAL_DATE = '2026-11-02';

export function rootPath(...parts) {
  return path.join(rootDir, ...parts);
}

function isPortOpen(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (ok) => { socket.destroy(); resolve(ok); };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function loadAllModels() {
  const modulesDir = rootPath('server', 'src', 'modules');
  for (const file of fs.readdirSync(modulesDir, { recursive: true })) {
    if (String(file).endsWith('.model.js')) {
      await import(pathToFileURL(path.join(modulesDir, String(file))).href);
    }
  }
}

export async function startEvalServer({ now = () => EVAL_NOW, useMemory = false, beforeMount } = {}) {
  await loadAllModels();
  let replSet = null;
  let dbSource = 'docker-27018';
  const dockerUp = !useMemory && await isPortOpen('127.0.0.1', 27018);

  if (dockerUp) {
    await connectDb(process.env.MONGO_URI);
  } else {
    dbSource = 'mongodb-memory-server';
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    await connectDb(replSet.getUri('kaamsetu_eval'));
  }

  await mongoose.connection.db.dropDatabase();
  await rebuildCollections();

  const outer = express();
  if (beforeMount) beforeMount(outer);
  outer.use(createApp({ now }));

  const server = http.createServer(outer);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const adminStatus = await mongoose.connection.db.admin().serverStatus();

  async function resetDb() {
    await settled();
    await mongoose.connection.db.dropDatabase();
    await rebuildCollections();
  }

  async function stop() {
    await settled();
    await mongoose.connection.db.dropDatabase();
    await new Promise((resolve) => server.close(resolve));
    await disconnectDb();
    if (replSet) await replSet.stop();
  }

  return {
    baseUrl,
    dbSource,
    mongoVersion: adminStatus.version,
    mongoose,
    resetDb,
    stop,
  };
}

let cachedHash = null;
async function demoHash() {
  if (!cachedHash) cachedHash = await bcrypt.hash('eval1234', 4);
  return cachedHash;
}

export async function createCustomers(count, startIndex = 0) {
  const passwordHash = await demoHash();
  const docs = Array.from({ length: count }, (_, i) => {
    const idx = startIndex + i;
    return {
      name: `Eval Customer ${idx + 1}`,
      phone: `91${String(10000000 + idx).slice(-8)}`,
      passwordHash,
      role: ROLES.CUSTOMER,
    };
  });
  const users = await User.insertMany(docs);
  return users.map((u) => ({ id: String(u._id), token: signToken(u) }));
}

export async function createVerifiedProvider({
  name = 'Eval Provider',
  phone = '9200000001',
  category = 'electrician',
  lat = PUNE.lat,
  lng = PUNE.lng,
  radiusKm = 10,
  experienceYears = 6,
  travelBufferUnits = 0,
  weekly = DEFAULT_WEEKLY_HOURS,
  services = [
    { category: 'electrician', title: 'Fan installation', pricingModel: 'FIXED', pricePaise: 29900, durationMinutes: 60 },
    { category: 'electrician', title: 'Full house check', pricingModel: 'HOURLY', pricePaise: 40000, durationMinutes: 90 },
  ],
} = {}) {
  const passwordHash = await demoHash();
  const user = await User.create({ name, phone, passwordHash, role: ROLES.PROVIDER });
  const provider = await Provider.create({
    userId: user._id,
    categories: [...new Set([category, ...services.map((s) => s.category)])],
    experienceYears,
    area: 'Shivajinagar, Pune',
    serviceRadiusKm: radiusKm,
    location: { type: 'Point', coordinates: [lng, lat] },
    verification: { status: 'VERIFIED', note: 'Eval fixture' },
  });
  await Availability.create({ providerId: provider._id, weekly, travelBufferUnits });
  const offerings = await Offering.insertMany(services.map((s) => ({ ...s, providerId: provider._id })));
  return {
    userId: String(user._id),
    token: signToken(user),
    providerId: String(provider._id),
    services: offerings.map((o) => ({ id: String(o._id), ...o.toObject() })),
  };
}

export async function apiJson(baseUrl, pathName, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const started = performance.now();
  const res = await fetch(`${baseUrl}${pathName}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ms = performance.now() - started;
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, data, ms };
}

export function systemMetadata(extra = {}) {
  const cpus = os.cpus();
  return {
    platform: `${os.type()} ${os.release()} (${os.arch()})`,
    cpu: cpus[0]?.model ?? 'unknown',
    cpuCores: cpus.length,
    memoryGb: Number((os.totalmem() / (1024 ** 3)).toFixed(1)),
    node: process.version,
    ...extra,
  };
}

export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

export function latencyStats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const round2 = (x) => Math.round(x * 100) / 100;
  return {
    count: sorted.length,
    minMs: round2(sorted[0] ?? 0),
    meanMs: round2(sorted.length ? sum / sorted.length : 0),
    p50Ms: round2(percentile(sorted, 50)),
    p95Ms: round2(percentile(sorted, 95)),
    p99Ms: round2(percentile(sorted, 99)),
    maxMs: round2(sorted.at(-1) ?? 0),
  };
}

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq !== -1) {
      out[a.slice(2, eq)] = a.slice(eq + 1);
    } else {
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        out[a.slice(2)] = next;
        i++;
      } else {
        out[a.slice(2)] = true;
      }
    }
  }
  return out;
}
