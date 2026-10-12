// Creates (or resets) one test account for trying the app locally.
//
//   npm run seed:test-user
//
// The email, password and name come from TEST_USER_EMAIL, TEST_USER_PASSWORD and TEST_USER_NAME in backend/.env.
// Running it again sets the password back to the value in .env. It refuses to run in production.
import { PrismaClient } from '@prisma/client';
import { randomBytes, scrypt } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const env = await readFile(new URL('../.env', import.meta.url), 'utf8').catch(() => '');
for (const line of env.split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim();
}

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to create a test account in production.');
  process.exit(1);
}
const email = (process.env.TEST_USER_EMAIL || '').toLowerCase();
const password = process.env.TEST_USER_PASSWORD || '';
if (!email || password.length < 8) {
  console.error('Set TEST_USER_EMAIL and TEST_USER_PASSWORD (8+ characters) in backend/.env first.');
  process.exit(1);
}

// Same format as src/auth/password.ts: scrypt$N$r$p$salt$hash
const N = 16384, R = 8, P = 1;
const salt = randomBytes(16);
const key = await new Promise((resolve, reject) => scrypt(password, salt, 64, { N, r: R, p: P }, (e, k) => (e ? reject(e) : resolve(k))));
const passwordHash = ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');

const prisma = new PrismaClient();
const name = process.env.TEST_USER_NAME || 'Test User';
await prisma.user.upsert({
  where: { email },
  // Raising the token version signs out any session that used the old password.
  update: { passwordHash, name, emailVerified: true, tokenVersion: { increment: 1 } },
  create: { email, name, passwordHash, emailVerified: true },
});
console.log(`Test account ready: ${email}. The password is TEST_USER_PASSWORD in backend/.env.`);
await prisma.$disconnect();
