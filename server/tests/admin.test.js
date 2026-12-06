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

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function pendingProvider() {
  const { agent, user } = await registerAs(app, 'provider');
  await agent.post('/api/v1/documents').field('docType', 'ID_PROOF')
    .attach('file', PNG, { filename: 'id.png', contentType: 'image/png' }).expect(201);
  const me = await agent.get('/api/v1/auth/me').expect(200);
  return { agent, user, providerId: me.body.providerId };
}

test('admin sees pending providers with their documents', async () => {
  const { providerId } = await pendingProvider();
  await registerAs(app, 'provider'); // UNSUBMITTED, must not appear under PENDING
  const { agent: admin } = await loginAsNewAdmin(app);
  const res = await admin.get('/api/v1/admin/providers').query({ status: 'PENDING' }).expect(200);
  assert.equal(res.body.providers.length, 1);
  assert.equal(res.body.providers[0].id, providerId);
  assert.equal(res.body.providers[0].documents.length, 1);
});

test('verify and reject change status and write the audit log', async () => {
  const { providerId } = await pendingProvider();
  const { agent: admin } = await loginAsNewAdmin(app);

  const ok = await admin.post(`/api/v1/admin/providers/${providerId}/verify`).send({ note: 'ID matches' }).expect(200);
  assert.equal(ok.body.verification.status, 'VERIFIED');

  const rejected = await admin.post(`/api/v1/admin/providers/${providerId}/reject`)
    .send({ note: 'ID photo was blurry' }).expect(200);
  assert.equal(rejected.body.verification.status, 'REJECTED');

  const logs = await admin.get('/api/v1/admin/audit-logs').expect(200);
  assert.deepEqual(logs.body.logs.map((l) => l.action), ['provider.reject', 'provider.approve']);
  assert.equal(logs.body.logs[1].meta.from, 'PENDING');
});

test('invalid review actions are refused', async () => {
  const { user } = await registerAs(app, 'provider');
  const { agent: admin } = await loginAsNewAdmin(app);
  const me = await admin.get('/api/v1/admin/providers').expect(200);
  const unsubmitted = me.body.providers.find((p) => p.userId === user.id);

  const res = await admin.post(`/api/v1/admin/providers/${unsubmitted.id}/verify`).send({}).expect(409);
  assert.equal(res.body.error.code, 'INVALID_TRANSITION');
  await admin.post(`/api/v1/admin/providers/${unsubmitted.id}/reject`).send({}).expect(400);
  await admin.post('/api/v1/admin/providers/123/verify').send({}).expect(400);
});

test('admin routes are closed to everyone else', async () => {
  const { agent: provider } = await registerAs(app, 'provider');
  await provider.get('/api/v1/admin/providers').expect(403);
  const { agent: customer } = await registerAs(app, 'customer');
  await customer.get('/api/v1/admin/audit-logs').expect(403);
});
