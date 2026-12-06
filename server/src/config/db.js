import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

mongoose.set('strictQuery', true);

// Builds collections and indexes up front. The slot_locks unique index must
// exist before the first booking, otherwise two early bookings could both win.
export async function initModels() {
  for (const name of mongoose.modelNames()) {
    await mongoose.model(name).init();
  }
}

// Model.init() runs once per process, so after dropDatabase() (seed --reset) it would
// not rebuild anything. This creates every collection and index again explicitly;
// without it the geo search fails with "$geoNear requires a 2dsphere index".
export async function rebuildCollections() {
  for (const name of mongoose.modelNames()) {
    const model = mongoose.model(name);
    await model.createCollection();
    await model.createIndexes();
  }
}

export async function connectDb(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName) {
    logger.warn('MongoDB is not a replica set. Bookings need transactions; run `npm run db:start`.');
  }
  await initModels();
  logger.info(`MongoDB connected (${hello.setName ? `replica set ${hello.setName}` : 'standalone'})`);
}

export async function disconnectDb() {
  await mongoose.disconnect();
}
