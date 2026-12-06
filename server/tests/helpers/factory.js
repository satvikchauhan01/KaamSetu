// Test fixtures. Tests may set up database state directly; the Rule Book
// limits on status changes (R4.3) apply to server/src, not to fixtures.
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { User } from '../../src/modules/auth/user.model.js';
import { Provider } from '../../src/modules/providers/provider.model.js';
import { Offering } from '../../src/modules/providers/offering.model.js';

let counter = 0;
export const nextPhone = () => `9${String(100000000 + ++counter).slice(-9)}`;
export const PASSWORD = 'password123';

export async function registerAs(app, role, overrides = {}) {
  const agent = request.agent(app);
  const body = { name: `Test ${role} ${counter + 1}`, phone: nextPhone(), password: PASSWORD, role, ...overrides };
  const res = await agent.post('/api/v1/auth/register').send(body);
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  // The raw "ks_token=..." pair, for Socket.IO clients that need the same session.
  const cookie = res.headers['set-cookie'][0].split(';')[0];
  return { agent, user: res.body.user, phone: body.phone, cookie };
}

export async function loginAsNewAdmin(app) {
  const phone = nextPhone();
  await User.create({ name: 'Test Admin', phone, passwordHash: await bcrypt.hash(PASSWORD, 4), role: 'admin' });
  const agent = request.agent(app);
  await agent.post('/api/v1/auth/login').send({ phone, password: PASSWORD }).expect(200);
  return { agent };
}

// A provider who is ready to appear in search: profile, location, one service, verified.
export async function makeReadyProvider(app, {
  categories = ['electrician'],
  lat = 18.5204,
  lng = 73.8567,
  radiusKm = 10,
  service = { category: 'electrician', title: 'Fan installation', pricingModel: 'FIXED', pricePaise: 29900, durationMinutes: 60 },
  verified = true,
} = {}) {
  const { agent, user, cookie } = await registerAs(app, 'provider');
  await agent.patch('/api/v1/providers/me')
    .send({ categories, location: { lat, lng }, area: 'Test Area', serviceRadiusKm: radiusKm }).expect(200);
  let offering = null;
  if (service) offering = (await agent.post('/api/v1/providers/me/services').send(service).expect(201)).body;
  const provider = await Provider.findOne({ userId: user.id });
  if (verified) {
    provider.verification.status = 'VERIFIED';
    await provider.save();
  }
  return { agent, user, cookie, provider, offering };
}

export async function setOfferingActive(id, active) {
  await Offering.updateOne({ _id: id }, { active });
}
