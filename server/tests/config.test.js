// A production server with settings that would silently break must refuse to
// start (docs/EDGE_CASES.md EC-34). Each case loads env.js in a fresh process,
// from an empty folder so no .env file can fill the gaps.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const envFile = new URL('../src/config/env.js', import.meta.url).href;
const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-config-'));
after(() => fs.rmSync(emptyDir, { recursive: true, force: true }));
const good = { NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), OTP_SECRET: 'y'.repeat(40), CLIENT_URL: 'https://kaamsetu.example' };

function load(vars) {
  const code = `import(${JSON.stringify(envFile)}).then((m) => console.log(JSON.stringify(m.envWarnings)))`;
  return spawnSync(process.execPath, ['-e', code], { cwd: emptyDir, env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...vars }, encoding: 'utf8' });
}

test('a complete production configuration starts, with warnings for test-only adapters', () => {
  const run = load(good);
  assert.equal(run.status, 0, run.stderr);
  const warnings = JSON.parse(run.stdout);
  assert.ok(warnings.some((w) => /e-mail/.test(w)));
  assert.ok(warnings.some((w) => /PAYMENT_PROVIDER=mock/.test(w)));
});

test('CLIENT_URL tolerates a trailing slash and capitals, as pasted from a browser bar', () => {
  const code = `import(${JSON.stringify(envFile)}).then((m) => console.log(JSON.stringify([m.env.clientUrl, m.env.clientOrigins])))`;
  const run = spawnSync(process.execPath, ['-e', code], {
    cwd: emptyDir, encoding: 'utf8',
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...good, CLIENT_URL: 'https://KaamSetu-App.vercel.app/ , http://localhost:5173/' },
  });
  assert.equal(run.status, 0, run.stderr);
  const [clientUrl, origins] = JSON.parse(run.stdout);
  assert.equal(clientUrl, 'https://KaamSetu-App.vercel.app');
  assert.deepEqual(origins, ['https://kaamsetu-app.vercel.app', 'http://localhost:5173']);
});

test('TRUST_PROXY=2 (Vercel rewrites in front of Render) is accepted', () => {
  const run = load({ ...good, TRUST_PROXY: '2' });
  assert.equal(run.status, 0, run.stderr);
});

test('missing or contradictory production settings stop the server at start-up', () => {
  const cases = [
    [{ JWT_SECRET: undefined }, /JWT_SECRET must be set/],
    [{ JWT_SECRET: 'change-me-please' }, /JWT_SECRET must be set/],
    [{ CLIENT_URL: undefined }, /CLIENT_URL must be set/],
    [{ COOKIE_SAMESITE: 'none' }, /COOKIE_SECURE=true/],
    [{ COOKIE_SAMESITE: 'loose' }, /lax, strict or none/],
    [{ PAYMENT_PROVIDER: 'paypal' }, /mock or razorpay/],
    [{ PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_ID: 'rzp_test_1' }, /needs RAZORPAY_KEY_ID/],
    [{ TRUST_PROXY: 'yes' }, /TRUST_PROXY must be a whole number/],
    [{ TRUST_PROXY: '-1' }, /TRUST_PROXY must be a whole number/],
  ];
  for (const [change, message] of cases) {
    const vars = { ...good, ...change };
    for (const k of Object.keys(vars)) if (vars[k] === undefined) delete vars[k];
    const run = load(vars);
    assert.notEqual(run.status, 0, `${JSON.stringify(change)} should fail`);
    assert.match(run.stderr, message);
  }
});
