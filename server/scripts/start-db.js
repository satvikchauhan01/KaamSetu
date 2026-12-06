// Starts the local MongoDB replica set used in development (port 27018).
// Transactions (needed for slot locking, R4.1) do not work on a standalone
// mongod, so the database always runs as a one-node replica set "rs0".
//
// - If `mongod` is installed, it runs here with its data in .mongo-data/ and
//   this window must stay open.
// - Otherwise, if Docker is available, it runs the official mongo:8 image in a
//   container named kaamsetu-mongo (data kept in a Docker volume) and exits;
//   the container keeps running in the background.
// It never touches a MongoDB service you already have on port 27017.
import { execSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const PORT = 27018;
const SET = 'rs0';
const CONTAINER = 'kaamsetu-mongo';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const has = (cmd) => {
  try {
    execSync(process.platform === 'win32' ? `where ${cmd}` : `command -v ${cmd}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

const docker = (args) => spawnSync('docker', args, { encoding: 'utf8' });

function startWithMongod() {
  const dbPath = path.join(root, '.mongo-data', 'db');
  const logPath = path.join(root, '.mongo-data', 'mongod.log');
  fs.mkdirSync(dbPath, { recursive: true });
  const mongod = spawn('mongod', [
    '--replSet', SET, '--port', String(PORT), '--bind_ip', '127.0.0.1',
    '--dbpath', dbPath, '--logpath', logPath, '--logappend',
  ], { stdio: 'inherit' });
  mongod.on('exit', (code) => {
    console.info(`mongod exited with code ${code}. Log: ${logPath}`);
    process.exit(code ?? 0);
  });
  process.on('SIGINT', () => mongod.kill('SIGINT'));
  return { keepOpen: true, stop: () => mongod.kill() };
}

function startWithDocker() {
  if (docker(['info']).status !== 0) {
    throw new Error('Docker is installed but not running. Start Docker Desktop and try again.');
  }
  const inspect = docker(['inspect', '-f', '{{.State.Running}}', CONTAINER]);
  if (inspect.status !== 0) {
    console.info('Creating the kaamsetu-mongo container (first run downloads the mongo:8 image)...');
    const run = docker([
      'run', '-d', '--name', CONTAINER, '--restart', 'unless-stopped',
      '-p', `127.0.0.1:${PORT}:${PORT}`, '-v', 'kaamsetu-mongo-data:/data/db',
      'mongo:8', 'mongod', '--replSet', SET, '--port', String(PORT), '--bind_ip_all',
    ]);
    if (run.status !== 0) throw new Error(`docker run failed: ${run.stderr}`);
  } else if (inspect.stdout.trim() !== 'true') {
    docker(['start', CONTAINER]);
  }
  return { keepOpen: false, stop: () => {} };
}

async function initiate() {
  const uri = `mongodb://127.0.0.1:${PORT}/admin?directConnection=true`;
  for (let i = 0; i < 60; i++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 1000 });
      break;
    } catch {
      await sleep(1000);
    }
  }
  const admin = mongoose.connection.db.admin();
  try {
    await admin.command({ replSetGetStatus: 1 });
  } catch (err) {
    if (err.codeName !== 'NotYetInitialized') throw err;
    await admin.command({ replSetInitiate: { _id: SET, members: [{ _id: 0, host: `127.0.0.1:${PORT}` }] } });
    console.info('Replica set initiated');
  }
  for (let i = 0; i < 30; i++) {
    const hello = await admin.command({ hello: 1 });
    if (hello.isWritablePrimary) break;
    await sleep(1000);
  }
  await mongoose.disconnect();
}

let runner;
try {
  if (has('mongod')) runner = startWithMongod();
  else if (has('docker')) runner = startWithDocker();
  else throw new Error('Neither mongod nor Docker was found. Install MongoDB 8 or Docker Desktop.');
  await initiate();
  console.info(`MongoDB replica set ready: mongodb://127.0.0.1:${PORT}/kaamsetu?replicaSet=${SET}`);
  console.info(runner.keepOpen
    ? 'Keep this window open. Press Ctrl+C to stop.'
    : `Running in Docker container "${CONTAINER}". Stop it with: docker stop ${CONTAINER}`);
} catch (err) {
  console.error('Could not start the database:', err.message);
  runner?.stop();
  process.exitCode = 1;
}
