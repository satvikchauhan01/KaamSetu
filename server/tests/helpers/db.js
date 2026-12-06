// In-memory MongoDB replica set for tests (R7.1). Uses the mongod installed on
// the machine when there is one; otherwise mongodb-memory-server downloads the
// official MongoDB binary once and caches it (~/.cache/mongodb-binaries).
import { execSync } from 'node:child_process';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { connectDb } from '../../src/config/db.js';

process.env.MONGOMS_SYSTEM_BINARY_VERSION_CHECK = 'false';

function findMongod() {
  if (process.env.MONGOMS_SYSTEM_BINARY) return process.env.MONGOMS_SYSTEM_BINARY;
  const cmd = process.platform === 'win32' ? 'where mongod' : 'command -v mongod';
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/)[0].trim() || undefined;
  } catch {
    return undefined;
  }
}

let replSet;

export async function startDb() {
  const systemBinary = findMongod();
  replSet = await MongoMemoryReplSet.create({
    binary: systemBinary ? { systemBinary } : {},
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await connectDb(replSet.getUri('kaamsetu_test'));
}

export async function stopDb() {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
}

export async function clearDb() {
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }
}
