// Fills the development database with clearly fake demo data (R8.4).
// Usage: npm run seed -- --reset      (wipes the KaamSetu dev database first)
//        --city lpu                    (place the providers around LPU, Phagwara; default pune)
//        --lock-demo-admin             (create the demo admin switched off: use on a public site,
//                                       since its password is in the repository)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { BCRYPT_COST, DEFAULT_WEEKLY_HOURS, ROLES } from '../config/constants.js';
import { connectDb, rebuildCollections } from '../config/db.js';
import { logger } from '../utils/logger.js';
import { User } from '../modules/auth/user.model.js';
import { Provider } from '../modules/providers/provider.model.js';
import { Offering } from '../modules/providers/offering.model.js';
import { Availability } from '../modules/availability/availability.model.js';
import { applyVerification } from '../modules/providers/verification.state.js';
import { ProviderDocument } from '../modules/documents/document.model.js';
import { documentsDir } from '../modules/documents/upload.js';
import { DEMO_HOURS, DEMO_PASSWORD, DEMO_PROVIDERS, DEMO_SERVICES } from './seed.data.js';
import { areaLabel, demoCity, pointFor } from './seed.cities.js';
import { makeDemoPdf } from './demoPdf.js';

async function saveDemoDocument(providerId, name) {
  const storedName = `${crypto.randomBytes(16).toString('hex')}.pdf`;
  const pdf = makeDemoPdf(name);
  fs.mkdirSync(documentsDir, { recursive: true });
  fs.writeFileSync(path.join(documentsDir, storedName), pdf);
  await ProviderDocument.create({
    providerId, docType: 'ID_PROOF', originalName: 'demo-id-not-real.pdf', storedName, mimeType: 'application/pdf', sizeBytes: pdf.length,
  });
}

// A provider's own price: the category's standard price scaled, rounded to Rs. 10.
const scaled = (paise, factor = 1) => (paise === undefined ? undefined : Math.round((paise * factor) / 1000) * 1000);
const offeringsFor = (p, providerId) => [p.category, ...(p.also ?? [])].flatMap((category) => DEMO_SERVICES[category].map((s) => ({
  ...s,
  pricePaise: scaled(s.pricePaise, p.price),
  visitChargePaise: scaled(s.visitChargePaise, p.price),
  category,
  providerId,
})));

// Registers every model, so a reset rebuilds all collections and indexes, not only
// the ones the seed writes to. Without this the unique slot lock index (R4.2) would
// be missing after a reset until the server was restarted.
async function loadAllModels() {
  const modulesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'modules');
  for (const file of fs.readdirSync(modulesDir, { recursive: true })) {
    if (String(file).endsWith('.model.js')) await import(pathToFileURL(path.join(modulesDir, file)).href);
  }
}

const option = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function main() {
  if (env.isProduction) throw new Error('Refusing to seed a production database');
  const city = demoCity(option('city'));
  const lockDemoAdmin = process.argv.includes('--lock-demo-admin');
  await loadAllModels();
  await connectDb(env.mongoUri);

  const hasData = await User.exists({});
  if (hasData && !process.argv.includes('--reset')) {
    throw new Error('Database is not empty. Run `npm run seed -- --reset` to wipe it and seed again.');
  }
  if (hasData) {
    await mongoose.connection.db.dropDatabase();
    await rebuildCollections();
    // Uploaded files belong to the wiped records, so they go too.
    fs.rmSync(documentsDir, { recursive: true, force: true });
    logger.info('Dev database and uploaded documents wiped');
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_COST);
  const admin = await User.create({ name: 'Demo Admin', phone: '9000000001', passwordHash, role: ROLES.ADMIN, active: !lockDemoAdmin });
  await User.create([
    { name: 'Demo Customer One', phone: '9000000002', passwordHash, role: ROLES.CUSTOMER },
    { name: 'Demo Customer Two', phone: '9000000003', passwordHash, role: ROLES.CUSTOMER },
  ]);

  for (const [i, p] of DEMO_PROVIDERS.entries()) {
    const user = await User.create({
      name: p.name, phone: `90000001${String(i).padStart(2, '0')}`, passwordHash, role: ROLES.PROVIDER,
    });
    const provider = new Provider({
      userId: user._id,
      bio: p.bio,
      categories: [p.category, ...(p.also ?? [])],
      experienceYears: p.experienceYears,
      area: areaLabel(city, p),
      serviceRadiusKm: p.radiusKm,
      location: { type: 'Point', coordinates: [pointFor(city, p).lng, pointFor(city, p).lat] },
    });
    // Same path as a real provider: a document is uploaded, which submits the
    // profile; then the admin approves. The document says it is not a real ID.
    await saveDemoDocument(provider._id, p.name);
    applyVerification(provider, 'submit');
    if (p.verified) applyVerification(provider, 'approve', { by: admin._id, note: 'Demo document checked (seed data)' });
    await provider.save();
    await Availability.create({ providerId: provider._id, weekly: DEMO_HOURS[p.hours] ?? DEFAULT_WEEKLY_HOURS });
    await Offering.create(offeringsFor(p, provider._id));
  }

  logger.info(`Seeded ${DEMO_PROVIDERS.length} providers around ${city.name} (${city.lat}, ${city.lng})`);
  if (lockDemoAdmin) logger.info('Demo admin 9000000001 is switched off; create your own with `npm run create-admin`');
  logger.info(`Logins (password "${DEMO_PASSWORD}"): ${lockDemoAdmin ? '' : 'admin 9000000001, '}customers 9000000002 / 9000000003, providers 9000000100 to 90000001${String(DEMO_PROVIDERS.length - 1).padStart(2, '0')}`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  logger.error(err.message);
  await mongoose.disconnect();
  process.exitCode = 1;
});
