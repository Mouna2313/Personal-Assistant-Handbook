// Loads exported records into one user's account.
//
//   npm run data:import -- you@example.com ../data-export
//
// The folder holds one sub-folder per collection (config, days, books, photos), each with one JSON file per record,
// named after the record id. The user must have signed in once, so the account exists.
import { PrismaClient } from '@prisma/client';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [email, dir = '../data-export'] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run data:import -- <email> [folder]');
  process.exit(1);
}

// Load DATABASE_URL from .env when it is not already set.
if (!process.env.DATABASE_URL) {
  const env = await readFile(new URL('../.env', import.meta.url), 'utf8').catch(() => '');
  const line = env.split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='));
  if (line) process.env.DATABASE_URL = line.slice('DATABASE_URL='.length).trim();
}

const prisma = new PrismaClient();
const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
if (!user) {
  console.error(`No account for ${email}. Sign in to the app once, then run this again.`);
  process.exit(1);
}

const root = resolve(dir);
let count = 0;
for (const collection of ['config', 'days', 'books', 'photos']) {
  const files = await readdir(join(root, collection)).catch(() => []);
  for (const file of files.filter((f) => f.endsWith('.json'))) {
    const docId = file.slice(0, -5);
    const parsed = JSON.parse(await readFile(join(root, collection, file), 'utf8'));
    // An export may wrap the record as { id, data, version }; plain records are used as they are.
    const data = parsed && typeof parsed.data === 'object' && 'id' in parsed ? parsed.data : parsed;
    await prisma.document.upsert({
      where: { userId_collection_docId: { userId: user.id, collection, docId } },
      update: { data },
      create: { userId: user.id, collection, docId, data },
    });
    count++;
  }
}
console.log(`Imported ${count} records for ${email}.`);
await prisma.$disconnect();
