// Sets a new password for an account, for when the reset email cannot be used.
//
//   npm run set-password -- you@example.com
//
// It asks for the new password without showing it, and signs the account out everywhere.
// Uses DATABASE_URL from the environment, or from .env when it is not set.
import { PrismaClient } from '@prisma/client';
import { randomBytes, scrypt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';

const [email] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run set-password -- <email>');
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  const env = await readFile(new URL('../.env', import.meta.url), 'utf8').catch(() => '');
  const line = env.split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='));
  if (line) process.env.DATABASE_URL = line.slice('DATABASE_URL='.length).trim().replace(/^"|"$/g, '');
}

/** One prompt for both questions, with typing hidden. */
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let muted = false;
rl._writeToOutput = (text) => {
  if (!muted) process.stdout.write(text);
};
const lines = rl[Symbol.asyncIterator]();
async function askHidden(question) {
  muted = false;
  process.stdout.write(question);
  muted = true;
  const { value = '' } = await lines.next();
  muted = false;
  process.stdout.write('\n');
  return value;
}

// The same format as src/auth/password.ts, so the app can check it.
function hashPassword(password) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) =>
      err ? reject(err) : resolve(['scrypt', 16384, 8, 1, salt.toString('base64'), key.toString('base64')].join('$')),
    ),
  );
}

const prisma = new PrismaClient();
const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
if (!user) {
  console.error(`No account for ${email}. Use "Create account" on the site instead.`);
  process.exit(1);
}

const password = await askHidden('New password (at least 8 characters): ');
if (password.length < 8 || password.length > 128) {
  console.error('The password must be 8 to 128 characters. Nothing was changed.');
  rl.close();
  process.exit(1);
}
if ((await askHidden('Type it again: ')) !== password) {
  console.error('The two passwords did not match. Nothing was changed.');
  process.exit(1);
}

rl.close();
await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password), tokenVersion: { increment: 1 } } });
console.log(`Password changed for ${user.email}. Sign in with the new password.`);
await prisma.$disconnect();
