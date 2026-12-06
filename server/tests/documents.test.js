import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createApp } from '../src/app.js';
import { documentsDir } from '../src/modules/documents/upload.js';
import { startDb, stopDb, clearDb } from './helpers/db.js';
import { loginAsNewAdmin, registerAs } from './helpers/factory.js';

const app = createApp();
before(startDb);
after(async () => {
  await stopDb();
  fs.rmSync(documentsDir, { recursive: true, force: true });
});
beforeEach(clearDb);

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const filesOnDisk = () => (fs.existsSync(documentsDir) ? fs.readdirSync(documentsDir).length : 0);

test('uploading an ID proof puts the provider in the review queue', async () => {
  const { agent } = await registerAs(app, 'provider');
  const res = await agent.post('/api/v1/documents')
    .field('docType', 'ID_PROOF')
    .attach('file', PNG, { filename: 'aadhaar.png', contentType: 'image/png' })
    .expect(201);
  assert.equal(res.body.verificationStatus, 'PENDING');
  assert.equal(res.body.document.storedName, undefined, 'stored file name must not leak');
  const list = await agent.get('/api/v1/documents/me').expect(200);
  assert.equal(list.body.documents.length, 1);
});

test('a file whose content does not match its type is rejected and deleted', async () => {
  const { agent } = await registerAs(app, 'provider');
  const before = filesOnDisk();
  const res = await agent.post('/api/v1/documents')
    .field('docType', 'ID_PROOF')
    .attach('file', Buffer.from('not really a png'), { filename: 'fake.png', contentType: 'image/png' })
    .expect(400);
  assert.equal(res.body.error.code, 'UNSUPPORTED_FILE');
  assert.equal(filesOnDisk(), before);
});

test('wrong file types and missing docType are rejected without leaving files behind', async () => {
  const { agent } = await registerAs(app, 'provider');
  const before = filesOnDisk();
  await agent.post('/api/v1/documents').field('docType', 'ID_PROOF')
    .attach('file', Buffer.from('hello'), { filename: 'a.txt', contentType: 'text/plain' }).expect(400);
  await agent.post('/api/v1/documents')
    .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' }).expect(400);
  assert.equal(filesOnDisk(), before);
});

test('only the owner and admins can open a document', async () => {
  const { agent: owner } = await registerAs(app, 'provider');
  const up = await owner.post('/api/v1/documents').field('docType', 'ID_PROOF')
    .attach('file', PNG, { filename: 'id.png', contentType: 'image/png' }).expect(201);
  const url = `/api/v1/documents/${up.body.document.id}/file`;

  const file = await owner.get(url).expect(200);
  assert.equal(file.headers['content-type'], 'image/png');
  const { agent: admin } = await loginAsNewAdmin(app);
  await admin.get(url).expect(200);
  const { agent: other } = await registerAs(app, 'provider');
  await other.get(url).expect(404);
  const { agent: customer } = await registerAs(app, 'customer');
  await customer.get(url).expect(403);
  await customer.post('/api/v1/documents').field('docType', 'ID_PROOF').expect(403);
});

test('a provider can keep at most 10 documents (EC-11)', async () => {
  const { agent } = await registerAs(app, 'provider');
  const upload = () => agent.post('/api/v1/documents')
    .field('docType', 'SKILL_CERTIFICATE')
    .attach('file', PNG, { filename: 'extra.png', contentType: 'image/png' });
  for (let i = 0; i < 10; i++) await upload().expect(201);
  const before = filesOnDisk();
  const res = await upload().expect(409);
  assert.equal(res.body.error.code, 'TOO_MANY_DOCUMENTS');
  assert.equal(filesOnDisk(), before, 'the refused file is removed from disk');
});
