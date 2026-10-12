// Moves one account's records from the original document store into the feature tables
// used by the Next.js app.
//
//   npm run data:migrate -- you@example.com
//
// Safe to run again: day-by-day records are matched on their date, and lists that have no natural key
// (routines, medicines, books, meal times, meals, activities) are only filled when they are still empty.
// The original records are left in place.
import { PrismaClient } from '@prisma/client';
import { readFile } from 'node:fs/promises';

const [email] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run data:migrate -- <email>');
  process.exit(1);
}

// Load DATABASE_URL from .env when it is not already set.
if (!process.env.DATABASE_URL) {
  const env = await readFile(new URL('../.env', import.meta.url), 'utf8').catch(() => '');
  const line = env.split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='));
  if (line) process.env.DATABASE_URL = line.slice('DATABASE_URL='.length).trim().replace(/^"|"$/g, '');
}

const prisma = new PrismaClient();
const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
if (!user) {
  console.error(`No account for ${email}.`);
  process.exit(1);
}
const userId = user.id;

const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const day = (s) => (typeof s === 'string' && DAY.test(s) ? new Date(`${s}T00:00:00.000Z`) : null);
const todayUtc = day(new Date().toISOString().slice(0, 10));
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const int = (v, min, max) => {
  const n = num(v);
  return n === null ? null : Math.max(min, Math.min(max, Math.round(n)));
};
const rating = (v) => int(v, 1, 5);
const clock = (v) => (typeof v === 'string' && CLOCK.test(v) ? v : null);
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneOf = (v, list) => (list.includes(v) ? v : null);
/** Leaves out keys whose value is undefined or null, so table defaults apply. */
const present = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null));

const docs = await prisma.document.findMany({ where: { userId } });
const config = (id) => docs.find((d) => d.collection === 'config' && d.docId === id)?.data ?? {};
const days = docs.filter((d) => d.collection === 'days' && DAY.test(d.docId)).sort((a, b) => (a.docId < b.docId ? -1 : 1));
const earliest = day(days[0]?.docId) ?? todayUtc;
const done = {};
const count = (key, n = 1) => (done[key] = (done[key] ?? 0) + n);

/* ---- profile and targets ---- */
{
  const p = config('profile');
  const data = present({
    heightCm: int(p.heightCm, 80, 250),
    birthYear: num(p.age) === null ? null : new Date().getFullYear() - Math.round(num(p.age)),
    activityFactor: num(p.activity),
    startDate: day(p.startDate),
    startWeightKg: num(p.startWeight),
    goalDate: day(p.goalDate),
    goalWeightKg: num(p.goalWeight),
    calorieTarget: int(p.calorieTarget, 600, 6000),
    proteinTarget: int(p.proteinTarget, 0, 400),
    waterGlasses: int(p.waterGlasses, 1, 40),
    stepTarget: int(p.stepTarget, 0, 100000),
    sleepHours: num(p.sleepHours),
    bedTime: clock(p.bedTime),
    wakeTime: clock(p.wakeTime),
    screenLimitMin: int(config('screen').goalMin, 15, 1440),
    readingDailyPages: int(config('reading').dailyPages, 0, 1000),
    readingYearGoal: int(config('reading').yearGoal, 1, 500),
    gymSessionsPerWeek: int(config('activity').weekGoal, 1, 7),
    cardioMinutes: int(config('plan').cardioMin, 0, 180),
    cycleLength: int(config('cycle').cycleLen, 15, 60),
    periodLength: int(config('cycle').periodLen, 1, 12),
    activityTypes: Array.isArray(config('activity').types) ? config('activity').types.map((t) => text(t, 40)).filter(Boolean) : null,
  });
  // A profile is created with default targets the first time the app is opened, so one that has no
  // height, start or goal yet counts as untouched and is filled in.
  const existing = await prisma.profile.findUnique({ where: { userId } });
  const untouched = !existing || (existing.heightCm === null && existing.startWeightKg === null && existing.goalWeightKg === null);
  if (Object.keys(data).length && untouched) {
    await prisma.profile.upsert({ where: { userId }, update: data, create: { userId, ...data } });
    count('profile');
  }
}

/* ---- gym plan ---- */
for (const [key, value] of Object.entries(config('plan').gym ?? {})) {
  const weekday = WD.indexOf(key);
  if (weekday < 0 || (await prisma.planDay.findUnique({ where: { userId_weekday: { userId, weekday } } }))) continue;
  const exercises = [...new Set((value?.items ?? []).map((e) => text(e, 80)).filter(Boolean))];
  await prisma.planDay.create({ data: { userId, weekday, title: text(value?.title, 60), exercises } });
  count('gym plan days');
}

/* ---- self-care routines ---- */
const ICONS = { brush: 'tooth', tooth: 'tooth', shower: 'shower', bath: 'shower', drop: 'drop', sun: 'sun', moon: 'moon', scissors: 'scissors', nail: 'scissors', hair: 'shower', leaf: 'leaf', smile: 'smile', heart: 'heart' };
const CATEGORIES = ['Skin', 'Hair', 'Teeth', 'Body', 'Nails', 'Other'];
const routineIds = new Map();
if ((await prisma.routine.count({ where: { userId } })) === 0) {
  let position = 0;
  for (const p of config('plan').products ?? []) {
    const slots = ['am', 'mid', 'pm', 'any'].filter((s) => p[s]);
    if (!text(p.name, 80) || !slots.length) continue;
    const everyDays = num(p.every) > 1 ? int(p.every, 2, 60) : null;
    const row = await prisma.routine.create({
      data: {
        userId,
        name: text(p.name, 80),
        category: oneOf(p.type, CATEGORIES) ?? 'Other',
        icon: ICONS[p.icon] ?? 'sparkle',
        slots,
        weekdays: everyDays ? [] : (p.days ?? []).map((d) => WD.indexOf(d)).filter((d) => d >= 0).sort(),
        everyDays,
        fromDate: everyDays ? (day(p.from) ?? earliest) : null,
        position: position++,
        // Dated from the first logged day, so the ticks made before the move still show.
        createdOn: earliest,
      },
    });
    routineIds.set(p.id, row.id);
    count('routines');
  }
}

/* ---- diet plan ---- */
const slotIds = new Map();
if ((await prisma.dietSlot.count({ where: { userId } })) === 0) {
  let position = 0;
  const item = (i, weekday) => (i && text(i.text, 300) ? { weekday, text: text(i.text, 300), kcal: int(i.kcal, 0, 5000) ?? 0, protein: Math.round((num(i.pro) ?? 0) * 10) / 10 } : null);
  for (const s of config('diet').slots ?? []) {
    if (!text(s.name, 40)) continue;
    const items = [item(s.all, -1), ...Object.entries(s.days ?? {}).map(([k, v]) => (WD.indexOf(k) >= 0 ? item(v, WD.indexOf(k)) : null))].filter(Boolean);
    const row = await prisma.dietSlot.create({ data: { userId, name: text(s.name, 40), time: clock(s.time), position: position++, items: { create: items } } });
    slotIds.set(s.id, row.id);
    count('meal times');
  }
}

/* ---- medicines ---- */
const medicineIds = new Map();
if ((await prisma.medicine.count({ where: { userId } })) === 0) {
  let position = 0;
  for (const m of config('meds').list ?? []) {
    const slots = ['am', 'noon', 'eve', 'bed'].filter((s) => (m.slots ?? []).includes(s));
    if (!text(m.name, 80) || !slots.length) continue;
    const row = await prisma.medicine.create({
      data: {
        userId,
        name: text(m.name, 80),
        dose: text(m.dose, 60),
        slots,
        plan: oneOf(m.plan, ['daily', 'course', 'pack']) ?? 'daily',
        startDate: day(m.start) ?? earliest,
        ...present({ days: int(m.days, 1, 365), onDays: int(m.on, 1, 120), offDays: int(m.off, 0, 120), stock: int(m.stock, 0, 5000) }),
        note: text(m.note, 300),
        hormonal: !!m.hormonal,
        paused: !!m.paused,
        position: position++,
      },
    });
    medicineIds.set(m.id, row.id);
    count('medicines');
  }
}

/* ---- body parts ---- */
const typeIds = new Map((await prisma.measureType.findMany({ where: { userId } })).map((t) => [t.name.toLowerCase(), t.id]));
async function measureType(name) {
  const clean = text(name, 40);
  if (!clean) return null;
  if (!typeIds.has(clean.toLowerCase())) {
    const row = await prisma.measureType.create({ data: { userId, name: clean, position: typeIds.size } });
    typeIds.set(clean.toLowerCase(), row.id);
    count('body parts');
  }
  return typeIds.get(clean.toLowerCase());
}
for (const name of config('body').measures ?? []) await measureType(typeof name === 'string' ? name : name?.name);

/* ---- day by day ---- */
const MOODS = ['happy', 'calm', 'motivated', 'tired', 'sad', 'anxious', 'stressed', 'angry'];
const mealsEmpty = (await prisma.meal.count({ where: { userId } })) === 0;
const activitiesEmpty = (await prisma.activityLog.count({ where: { userId } })) === 0;

for (const doc of days) {
  const d = doc.data ?? {};
  const date = day(doc.docId);

  const kg = num(d.weight);
  if (kg !== null && kg >= 20 && kg <= 400 && !(await prisma.weightEntry.findUnique({ where: { userId_date: { userId, date } } }))) {
    await prisma.weightEntry.create({ data: { userId, date, kg } });
    count('weigh-ins');
  }

  const log = present({
    water: int(d.water, 0, 60),
    steps: int(d.steps, 0, 200000),
    screenMin: int(d.screen, 0, 1440),
    bedTime: clock(d.bed),
    wakeTime: clock(d.wake),
    sleepQuality: rating(d.sleepQ),
    journal: text(d.journal, 8000) || null,
    mood: oneOf(d.mood, MOODS),
    stress: rating(d.stress),
    energy: rating(d.energy),
    soreness: rating(d.sore),
    skinFeel: rating(d.skinFeel),
    readToday: d.read ? true : null,
    readPages: int(d.readPages, 0, 5000) || null,
    flow: oneOf(d.flow, ['spot', 'light', 'medium', 'heavy']),
    symptoms: Array.isArray(d.sym) && d.sym.length ? d.sym.map((s) => text(s, 40)).filter(Boolean) : null,
    cycleNote: text(d.cnote, 1000) || null,
    gymStart: clock(d.gymStart),
    gymEnd: clock(d.gymEnd),
    cardioDone: d.cardio ? true : null,
    cardioMin: int(d.cardioMin, 0, 600),
    gymExtra: d.gymX ? true : null,
  });
  if (Object.keys(log).length && !(await prisma.dayLog.findUnique({ where: { userId_date: { userId, date } } }))) {
    await prisma.dayLog.create({ data: { userId, date, ...log } });
    count('daily logs');
  }

  if (mealsEmpty) {
    for (const m of d.meals ?? []) {
      if (!text(m.name, 120)) continue;
      await prisma.meal.create({
        data: { userId, date, name: text(m.name, 120), slot: text(m.slot, 40) || 'Snack', kcal: int(m.kcal, 0, 10000) ?? 0, protein: Math.round((num(m.pro ?? m.protein) ?? 0) * 10) / 10, dietSlotId: slotIds.get(m.plan) ?? null },
      });
      count('meals');
    }
  }

  if (activitiesEmpty) {
    for (const a of d.acts ?? []) {
      const minutes = int(a.min, 1, 600);
      if (!text(a.name, 40) || !minutes) continue;
      await prisma.activityLog.create({ data: { userId, date, name: text(a.name, 40), minutes } });
      count('activities');
    }
  }

  const exercises = new Set([...(d.exDone ?? []), ...Object.keys(d.exKg ?? {})]);
  for (const raw of exercises) {
    const name = text(raw, 80);
    const weight = num((d.exKg ?? {})[raw]);
    if (!name || (await prisma.exerciseLog.findUnique({ where: { userId_date_name: { userId, date, name } } }))) continue;
    await prisma.exerciseLog.create({ data: { userId, date, name, done: (d.exDone ?? []).includes(raw), kg: weight } });
    count('exercises');
  }

  for (const [field, slot] of [['skinAM', 'am'], ['skinMid', 'mid'], ['skinPM', 'pm'], ['careAny', 'any']]) {
    for (const legacyId of d[field] ?? []) {
      const routineId = routineIds.get(legacyId);
      if (!routineId) continue;
      await prisma.routineCheck.upsert({ where: { userId_date_routineId_slot: { userId, date, routineId, slot } }, update: {}, create: { userId, date, routineId, slot } });
      count('routine ticks');
    }
  }

  for (const key of d.med ?? []) {
    const [legacyId, slot] = String(key).split('|');
    const medicineId = medicineIds.get(legacyId);
    if (!medicineId || !['am', 'noon', 'eve', 'bed'].includes(slot)) continue;
    await prisma.doseCheck.upsert({ where: { userId_date_medicineId_slot: { userId, date, medicineId, slot } }, update: {}, create: { userId, date, medicineId, slot } });
    count('doses');
  }

  const measures = { ...(d.meas ?? {}), ...(num(d.waist) !== null ? { Waist: d.waist } : {}) };
  for (const [name, value] of Object.entries(measures)) {
    const cm = num(value);
    const typeId = cm !== null && cm > 0 && cm <= 400 ? await measureType(name) : null;
    if (!typeId || (await prisma.measurement.findUnique({ where: { userId_date_typeId: { userId, date, typeId } } }))) continue;
    await prisma.measurement.create({ data: { userId, date, typeId, cm } });
    count('measurements');
  }
}

/* ---- books ---- */
const files = new Set((await prisma.storedFile.findMany({ where: { userId }, select: { id: true } })).map((f) => f.id));
/** A stored picture's id, from an id or an address ending in one. */
const fileId = (value) => (typeof value === 'string' && files.has(value.split('/').pop()) ? value.split('/').pop() : null);

if ((await prisma.book.count({ where: { userId } })) === 0) {
  for (const doc of docs.filter((d) => d.collection === 'books')) {
    const b = doc.data ?? {};
    if (!text(b.title, 200)) continue;
    const notes = (b.notes ?? [])
      .filter((n) => text(n.text, 2000))
      .map((n) => ({ type: String(n.t ?? '').startsWith('q') ? 'quote' : String(n.t ?? '').startsWith('w') ? 'word' : 'note', text: text(n.text, 2000), page: int(n.page, 0, 20000), ...present({ createdAt: n.ts ? new Date(n.ts) : null }) }));
    await prisma.book.create({
      data: {
        userId,
        title: text(b.title, 200),
        author: text(b.author, 120),
        pages: int(b.pages, 0, 20000) ?? 0,
        page: int(b.page, 0, 20000) ?? 0,
        genre: text(b.genre, 40),
        format: text(b.format, 40),
        shelf: oneOf(b.shelf, ['want', 'reading', 'done', 'paused']) ?? 'want',
        startedOn: day(b.started),
        finishedOn: day(b.finished),
        rating: rating(b.rating),
        review: text(b.review, 4000),
        coverFileId: fileId(b.cover),
        notes: { create: notes },
      },
    });
    count('books');
    count('book notes', notes.length);
  }
}

/* ---- photos ---- */
for (const doc of docs.filter((d) => d.collection === 'photos')) {
  const id = fileId(doc.data?.asset);
  const date = day(doc.data?.date);
  if (!id || !date || (await prisma.photo.findUnique({ where: { fileId: id } }))) continue;
  await prisma.photo.create({ data: { userId, fileId: id, date, kind: 'skin' } });
  count('photos');
}

const summary = Object.entries(done).filter(([, n]) => n > 0);
console.log(summary.length ? `Moved for ${email}:\n${summary.map(([k, n]) => `  ${n} ${k}`).join('\n')}` : `Nothing new to move for ${email}.`);
await prisma.$disconnect();
