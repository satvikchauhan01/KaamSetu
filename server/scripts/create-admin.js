// Creates the first admin account on a fresh database (EC-35), since sign-up
// never creates admins.
//
//   npm run create-admin -- --phone 9xxxxxxxxx --name "Your Name"
//
// The password is read from the ADMIN_PASSWORD environment variable if set,
// otherwise it is asked for interactively (it is never passed on the command line,
// where it would end up in shell history).
import readline from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { BCRYPT_COST, ROLES } from '../src/config/constants.js';
import { connectDb } from '../src/config/db.js';
import { User } from '../src/modules/auth/user.model.js';
import { normalizePhone } from '../src/utils/zod.js';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function main() {
  const phone = normalizePhone(arg('phone') ?? '');
  const name = (arg('name') ?? '').trim();
  if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Give a 10-digit Indian mobile number with --phone');
  if (name.length < 2) throw new Error('Give a name with --name');

  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    password = await rl.question('Password for the new admin (at least 12 characters): ');
    rl.close();
  }
  if (!password || password.length < 12) throw new Error('Admin passwords need at least 12 characters');

  await connectDb(env.mongoUri);
  if (await User.exists({ phone })) throw new Error('An account with this phone number already exists');
  await User.create({ name, phone, role: ROLES.ADMIN, passwordHash: await bcrypt.hash(password, BCRYPT_COST) });
  console.info(`Admin ${name} (${phone}) created. Log in with this phone number.`);
}

main()
  .catch((err) => {
    console.error(`Could not create the admin: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
