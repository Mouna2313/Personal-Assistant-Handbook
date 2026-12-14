import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Account, AccountType, Budget, Category, Prisma, Transaction } from '@prisma/client';
import { dayString, dayStringOrNull, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import {
  SaveAccountDto,
  SaveAccountTypeDto,
  SaveCategoryDto,
  SaveTransactionDto,
  SummaryQueryDto,
  TransactionQueryDto,
  UpdateFinanceSettingsDto,
} from './finance.dto';

const { Decimal } = Prisma;
type Money = Prisma.Decimal;

/** Where a change came from, kept with every change to a transaction. */
export type ChangeSource = 'app' | 'assistant';

/**
 * A first set of account types and categories, so a new person is not starting from a blank page.
 * They are ordinary rows: every one can be renamed, changed or removed.
 */
const STARTER_ACCOUNT_TYPES = [
  { name: 'Bank', icon: 'bank', available: true },
  { name: 'Cash', icon: 'cash', available: true },
  { name: 'Wallet', icon: 'wallet', available: true },
  { name: 'Reserve', icon: 'lock', available: false },
];
const STARTER_CATEGORIES: { kind: 'expense' | 'income'; name: string; icon: string; children?: string[] }[] = [
  { kind: 'expense', name: 'Food', icon: 'food', children: ['Groceries', 'Eating out'] },
  { kind: 'expense', name: 'Travel', icon: 'travel', children: ['Fuel', 'Cab and auto'] },
  { kind: 'expense', name: 'Rent', icon: 'home' },
  { kind: 'expense', name: 'Bills', icon: 'bolt', children: ['Electricity', 'Phone and internet'] },
  { kind: 'expense', name: 'EMI', icon: 'bank' },
  { kind: 'expense', name: 'Shopping', icon: 'bag' },
  { kind: 'expense', name: 'Health', icon: 'pill' },
  { kind: 'expense', name: 'Other', icon: 'tag' },
  { kind: 'income', name: 'Salary', icon: 'cash' },
  { kind: 'income', name: 'Received', icon: 'smile' },
  { kind: 'income', name: 'Other income', icon: 'tag' },
];

const money = (d: Money) => d.toNumber();

const typeView = (t: AccountType) => ({ id: t.id, name: t.name, icon: t.icon, available: t.available });

const categoryView = (c: Category) => ({
  id: c.id,
  kind: c.kind,
  name: c.name,
  parentId: c.parentId,
  icon: c.icon,
  color: c.color,
  archivedOn: dayStringOrNull(c.archivedOn),
});

const budgetView = (b: Budget) => ({ categoryId: b.categoryId, amount: money(b.amount) });

export const transactionView = (t: Transaction) => ({
  id: t.id,
  date: dayString(t.date),
  kind: t.kind,
  amount: money(t.amount),
  accountId: t.accountId,
  toAccountId: t.toAccountId,
  categoryId: t.categoryId,
  payee: t.payee,
  note: t.note,
  tags: t.tags,
  deletedAt: t.deletedAt?.toISOString() ?? null,
  updatedAt: t.updatedAt.toISOString(),
});

/** What a change records about a transaction, in plain JSON. */
const snapshot = (t: Transaction): Prisma.InputJsonValue => {
  const { deletedAt: _d, updatedAt: _u, ...rest } = transactionView(t);
  return rest;
};

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  /* ---------------- settings and setup ---------------- */

  private async settings(userId: string) {
    return this.prisma.financeSettings.upsert({ where: { userId }, update: {}, create: { userId } });
  }

  async updateSettings(userId: string, dto: UpdateFinanceSettingsDto) {
    if (dto.currency || dto.locale) {
      // Refuse a currency or number format the server cannot write, so the screens never break on it.
      try {
        new Intl.NumberFormat(dto.locale ?? 'en-IN', { style: 'currency', currency: dto.currency ?? 'INR' });
      } catch {
        throw new BadRequestException('That currency or number format is not recognised');
      }
    }
    await this.settings(userId);
    const s = await this.prisma.financeSettings.update({ where: { userId }, data: dto });
    return { currency: s.currency, locale: s.locale, monthStartDay: s.monthStartDay };
  }

  /** Fills in the starter account types and categories, once, for someone who has none of either. */
  private async seedIfNew(userId: string) {
    const [types, categories] = await Promise.all([
      this.prisma.accountType.count({ where: { userId } }),
      this.prisma.category.count({ where: { userId } }),
    ]);
    if (types || categories) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.accountType.createMany({ data: STARTER_ACCOUNT_TYPES.map((t, position) => ({ ...t, userId, position })) });
      for (const [position, c] of STARTER_CATEGORIES.entries()) {
        const parent = await tx.category.create({ data: { userId, kind: c.kind, name: c.name, icon: c.icon, position } });
        if (c.children?.length) {
          await tx.category.createMany({
            data: c.children.map((name, i) => ({ userId, kind: c.kind, name, icon: c.icon, parentId: parent.id, position: i })),
          });
        }
      }
    });
  }

  /** Everything the screens need to draw the section: settings, account types, accounts with balances, categories and budgets. */
  async setup(userId: string) {
    await this.seedIfNew(userId);
    const [settings, types, accounts, categories, budgets, balances] = await Promise.all([
      this.settings(userId),
      this.prisma.accountType.findMany({ where: { userId }, orderBy: { position: 'asc' } }),
      this.prisma.account.findMany({ where: { userId }, orderBy: { position: 'asc' } }),
      this.prisma.category.findMany({ where: { userId }, orderBy: [{ position: 'asc' }, { name: 'asc' }] }),
      this.prisma.budget.findMany({ where: { userId } }),
      this.balances(userId),
    ]);
    return {
      settings: { currency: settings.currency, locale: settings.locale, monthStartDay: settings.monthStartDay },
      accountTypes: types.map(typeView),
      accounts: accounts.map((a) => this.accountView(a, balances.get(a.id) ?? new Decimal(0))),
      categories: categories.map(categoryView),
      budgets: budgets.map(budgetView),
    };
  }

  /* ---------------- account types ---------------- */

  private async ownType(userId: string, id: string) {
    const type = await this.prisma.accountType.findFirst({ where: { id, userId } });
    if (!type) throw new NotFoundException('That account type does not exist');
    return type;
  }

  private async uniqueTypeName(userId: string, name: string, exceptId?: string) {
    const clash = await this.prisma.accountType.findFirst({ where: { userId, name: { equals: name, mode: 'insensitive' }, NOT: exceptId ? { id: exceptId } : undefined } });
    if (clash) throw new ConflictException('You already have an account type with that name');
  }

  async addType(userId: string, dto: SaveAccountTypeDto) {
    const name = dto.name.trim();
    await this.uniqueTypeName(userId, name);
    const last = await this.prisma.accountType.aggregate({ where: { userId }, _max: { position: true } });
    return typeView(
      await this.prisma.accountType.create({
        data: { userId, name, icon: dto.icon ?? 'wallet', available: dto.available ?? true, position: (last._max.position ?? -1) + 1 },
      }),
    );
  }

  async updateType(userId: string, id: string, dto: SaveAccountTypeDto) {
    await this.ownType(userId, id);
    const name = dto.name.trim();
    await this.uniqueTypeName(userId, name, id);
    return typeView(await this.prisma.accountType.update({ where: { id }, data: { name, icon: dto.icon, available: dto.available } }));
  }

  async removeType(userId: string, id: string) {
    await this.ownType(userId, id);
    if (await this.prisma.account.count({ where: { typeId: id } })) {
      throw new ConflictException('Accounts still use this type. Give them another type first.');
    }
    await this.prisma.accountType.delete({ where: { id } });
  }

  /* ---------------- accounts ---------------- */

  /** Each account's balance now: opening balance, plus income and transfers in, minus spending and transfers out. */
  private async balances(userId: string, accountId?: string): Promise<Map<string, Money>> {
    const live = { userId, deletedAt: null };
    const [out, incoming, accounts] = await Promise.all([
      this.prisma.transaction.groupBy({ by: ['accountId', 'kind'], where: { ...live, accountId }, _sum: { amount: true } }),
      this.prisma.transaction.groupBy({ by: ['toAccountId'], where: { ...live, kind: 'transfer', toAccountId: accountId ?? { not: null } }, _sum: { amount: true } }),
      this.prisma.account.findMany({ where: { userId, id: accountId }, select: { id: true, openingBalance: true } }),
    ]);
    const result = new Map<string, Money>(accounts.map((a) => [a.id, a.openingBalance]));
    const add = (id: string | null, amount: Money) => id && result.has(id) && result.set(id, result.get(id)!.add(amount));
    for (const row of out) {
      const sum = row._sum.amount ?? new Decimal(0);
      add(row.accountId, row.kind === 'income' ? sum : sum.neg());
    }
    for (const row of incoming) add(row.toAccountId, row._sum.amount ?? new Decimal(0));
    return result;
  }

  private accountView(a: Account, balance: Money) {
    return {
      id: a.id,
      name: a.name,
      typeId: a.typeId,
      openingBalance: money(a.openingBalance),
      color: a.color,
      archivedOn: dayStringOrNull(a.archivedOn),
      balance: money(balance),
    };
  }

  private async ownAccount(userId: string, id: string) {
    const account = await this.prisma.account.findFirst({ where: { id, userId } });
    if (!account) throw new NotFoundException('That account does not exist');
    return account;
  }

  private async accountWithBalance(userId: string, account: Account) {
    return this.accountView(account, (await this.balances(userId, account.id)).get(account.id) ?? new Decimal(0));
  }

  async addAccount(userId: string, dto: SaveAccountDto) {
    await this.ownType(userId, dto.typeId);
    const last = await this.prisma.account.aggregate({ where: { userId }, _max: { position: true } });
    const account = await this.prisma.account.create({
      data: {
        userId,
        name: dto.name.trim(),
        typeId: dto.typeId,
        openingBalance: dto.openingBalance ?? 0,
        color: dto.color ?? '',
        position: (last._max.position ?? -1) + 1,
      },
    });
    return this.accountWithBalance(userId, account);
  }

  async updateAccount(userId: string, id: string, dto: SaveAccountDto) {
    await this.ownAccount(userId, id);
    await this.ownType(userId, dto.typeId);
    const account = await this.prisma.account.update({
      where: { id },
      data: { name: dto.name.trim(), typeId: dto.typeId, openingBalance: dto.openingBalance, color: dto.color },
    });
    return this.accountWithBalance(userId, account);
  }

  /** Archives an account that has transactions, so its history stays; deletes one that has none. */
  async removeAccount(userId: string, id: string, today: Date) {
    await this.ownAccount(userId, id);
    const used = await this.prisma.transaction.count({ where: { OR: [{ accountId: id }, { toAccountId: id }] } });
    if (used) await this.prisma.account.update({ where: { id }, data: { archivedOn: today } });
    else await this.prisma.account.delete({ where: { id } });
  }

  async restoreAccount(userId: string, id: string) {
    await this.ownAccount(userId, id);
    return this.accountWithBalance(userId, await this.prisma.account.update({ where: { id }, data: { archivedOn: null } }));
  }

  async reorderAccounts(userId: string, ids: string[]) {
    await this.prisma.$transaction(ids.map((id, position) => this.prisma.account.updateMany({ where: { id, userId }, data: { position } })));
  }

  /* ---------------- categories ---------------- */

  private async ownCategory(userId: string, id: string) {
    const category = await this.prisma.category.findFirst({ where: { id, userId } });
    if (!category) throw new NotFoundException('That category does not exist');
    return category;
  }

  /** A subcategory sits under a main category of the same kind. Only two levels, so the lists stay short. */
  private async checkParent(userId: string, kind: string, parentId: string | null | undefined, selfId?: string) {
    if (!parentId) return null;
    const parent = await this.ownCategory(userId, parentId);
    if (parent.id === selfId) throw new BadRequestException('A category cannot sit under itself');
    if (parent.parentId) throw new BadRequestException('Choose a main category. A subcategory cannot hold its own subcategories.');
    if (parent.kind !== kind) throw new BadRequestException(`A ${kind} category must sit under a ${kind} category`);
    if (selfId && (await this.prisma.category.count({ where: { parentId: selfId } }))) {
      throw new BadRequestException('This category has subcategories, so it has to stay a main category');
    }
    return parent.id;
  }

  async addCategory(userId: string, dto: SaveCategoryDto) {
    const parentId = await this.checkParent(userId, dto.kind, dto.parentId);
    const last = await this.prisma.category.aggregate({ where: { userId, parentId }, _max: { position: true } });
    return categoryView(
      await this.prisma.category.create({
        data: { userId, kind: dto.kind, name: dto.name.trim(), parentId, icon: dto.icon ?? 'tag', color: dto.color ?? '', position: (last._max.position ?? -1) + 1 },
      }),
    );
  }

  async updateCategory(userId: string, id: string, dto: SaveCategoryDto) {
    const existing = await this.ownCategory(userId, id);
    // Changing the kind would turn past spending into income, so it is fixed once made.
    if (dto.kind !== existing.kind) throw new BadRequestException('A category cannot switch between expense and income. Make a new one instead.');
    const parentId = await this.checkParent(userId, dto.kind, dto.parentId, id);
    return categoryView(await this.prisma.category.update({ where: { id }, data: { name: dto.name.trim(), parentId, icon: dto.icon, color: dto.color } }));
  }

  /** Archives a category (and its subcategories) that transactions use, so past months keep their labels; deletes it otherwise. */
  async removeCategory(userId: string, id: string, today: Date) {
    await this.ownCategory(userId, id);
    const family = [id, ...(await this.prisma.category.findMany({ where: { parentId: id }, select: { id: true } })).map((c) => c.id)];
    const used = await this.prisma.transaction.count({ where: { categoryId: { in: family } } });
    if (used) await this.prisma.category.updateMany({ where: { id: { in: family } }, data: { archivedOn: today } });
    else await this.prisma.category.deleteMany({ where: { id: { in: family } } });
  }

  async restoreCategory(userId: string, id: string) {
    const category = await this.ownCategory(userId, id);
    await this.prisma.category.updateMany({ where: { OR: [{ id }, { parentId: id }, ...(category.parentId ? [{ id: category.parentId }] : [])] }, data: { archivedOn: null } });
    return categoryView(await this.ownCategory(userId, id));
  }

  async reorderCategories(userId: string, ids: string[]) {
    await this.prisma.$transaction(ids.map((id, position) => this.prisma.category.updateMany({ where: { id, userId }, data: { position } })));
  }

  /* ---------------- budgets ---------------- */

  /** `categoryId` is "overall" for the limit on all spending. */
  async setBudget(userId: string, categoryParam: string, amount: number) {
    const categoryId = categoryParam === 'overall' ? null : categoryParam;
    if (categoryId) {
      const category = await this.ownCategory(userId, categoryId);
      if (category.kind !== 'expense') throw new BadRequestException('Budgets are for spending categories');
    }
    // A unique index treats every empty category as different, so the overall budget is found by hand.
    const existing = await this.prisma.budget.findFirst({ where: { userId, categoryId } });
    const budget = existing
      ? await this.prisma.budget.update({ where: { id: existing.id }, data: { amount } })
      : await this.prisma.budget.create({ data: { userId, categoryId, amount } });
    return budgetView(budget);
  }

  async removeBudget(userId: string, categoryParam: string) {
    await this.prisma.budget.deleteMany({ where: { userId, categoryId: categoryParam === 'overall' ? null : categoryParam } });
  }

  /* ---------------- transactions ---------------- */

  private async ownTransaction(userId: string, id: string) {
    const t = await this.prisma.transaction.findFirst({ where: { id, userId } });
    if (!t) throw new NotFoundException('That transaction does not exist');
    return t;
  }

  /** Checks a transaction's accounts and category belong to the person and fit its kind. */
  private async transactionData(userId: string, dto: SaveTransactionDto, existing?: Transaction) {
    const account = await this.ownAccount(userId, dto.accountId);
    // An archived account keeps the transactions it already has, but takes no new ones.
    if (account.archivedOn && existing?.accountId !== account.id) throw new BadRequestException(`${account.name} is archived. Restore it to use it again.`);

    let toAccountId: string | null = null;
    let categoryId: string | null = null;
    if (dto.kind === 'transfer') {
      if (!dto.toAccountId) throw new BadRequestException('Choose the account the money moved to');
      if (dto.toAccountId === dto.accountId) throw new BadRequestException('A transfer needs two different accounts');
      const to = await this.ownAccount(userId, dto.toAccountId);
      if (to.archivedOn && existing?.toAccountId !== to.id) throw new BadRequestException(`${to.name} is archived. Restore it to use it again.`);
      toAccountId = to.id;
    } else if (dto.categoryId) {
      const category = await this.ownCategory(userId, dto.categoryId);
      if (category.kind !== dto.kind) throw new BadRequestException(`${category.name} is an ${category.kind} category`);
      if (category.archivedOn && existing?.categoryId !== category.id) throw new BadRequestException(`${category.name} is archived. Restore it to use it again.`);
      categoryId = category.id;
    }

    const tags = [...new Set((dto.tags ?? []).map((t) => t.trim()).filter(Boolean))];
    return {
      date: parseDay(dto.date),
      kind: dto.kind,
      amount: dto.amount,
      accountId: account.id,
      toAccountId,
      categoryId,
      payee: dto.payee?.trim() ?? '',
      note: dto.note?.trim() ?? '',
      tags,
    };
  }

  async transactions(userId: string, query: TransactionQueryDto, includeDeleted = false) {
    let categoryIds: string[] | undefined;
    if (query.categoryId) {
      const children = await this.prisma.category.findMany({ where: { userId, parentId: query.categoryId }, select: { id: true } });
      categoryIds = [query.categoryId, ...children.map((c) => c.id)];
    }
    const q = query.q?.trim();
    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        deletedAt: includeDeleted ? { not: null } : null,
        date: { gte: query.from ? parseDay(query.from) : undefined, lte: query.to ? parseDay(query.to) : undefined },
        kind: query.kind,
        categoryId: categoryIds ? { in: categoryIds } : undefined,
        tags: query.tag ? { has: query.tag } : undefined,
        ...(query.accountId ? { OR: [{ accountId: query.accountId }, { toAccountId: query.accountId }] } : {}),
        ...(q
          ? { AND: [{ OR: [{ payee: { contains: q, mode: 'insensitive' as const } }, { note: { contains: q, mode: 'insensitive' as const } }, { tags: { has: q } }] }] }
          : {}),
      },
      orderBy: includeDeleted ? [{ deletedAt: 'desc' }] : [{ date: 'desc' }, { createdAt: 'desc' }],
      take: includeDeleted ? 100 : 1000,
    });
    return rows.map(transactionView);
  }

  async addTransaction(userId: string, dto: SaveTransactionDto, source: ChangeSource = 'app') {
    const data = await this.transactionData(userId, dto);
    const t = await this.prisma.$transaction(async (tx) => {
      const created = await tx.transaction.create({ data: { ...data, userId } });
      await tx.transactionEvent.create({ data: { userId, transactionId: created.id, action: 'create', source, after: snapshot(created) } });
      return created;
    });
    return transactionView(t);
  }

  async updateTransaction(userId: string, id: string, dto: SaveTransactionDto, source: ChangeSource = 'app') {
    const existing = await this.ownTransaction(userId, id);
    if (existing.deletedAt) throw new BadRequestException('Restore this transaction before changing it');
    const data = await this.transactionData(userId, dto, existing);
    const t = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.transaction.update({ where: { id }, data });
      await tx.transactionEvent.create({ data: { userId, transactionId: id, action: 'update', source, before: snapshot(existing), after: snapshot(updated) } });
      return updated;
    });
    return transactionView(t);
  }

  /** Marks a transaction deleted. It stays in the database, can be restored, and its history is kept. */
  async removeTransaction(userId: string, id: string, source: ChangeSource = 'app') {
    const existing = await this.ownTransaction(userId, id);
    if (existing.deletedAt) return;
    await this.prisma.$transaction([
      this.prisma.transaction.update({ where: { id }, data: { deletedAt: new Date() } }),
      this.prisma.transactionEvent.create({ data: { userId, transactionId: id, action: 'delete', source, before: snapshot(existing) } }),
    ]);
  }

  async restoreTransaction(userId: string, id: string, source: ChangeSource = 'app') {
    const existing = await this.ownTransaction(userId, id);
    if (!existing.deletedAt) return transactionView(existing);
    const [t] = await this.prisma.$transaction([
      this.prisma.transaction.update({ where: { id }, data: { deletedAt: null } }),
      this.prisma.transactionEvent.create({ data: { userId, transactionId: id, action: 'restore', source, after: snapshot(existing) } }),
    ]);
    return transactionView(t);
  }

  async history(userId: string, id: string) {
    await this.ownTransaction(userId, id);
    const events = await this.prisma.transactionEvent.findMany({ where: { transactionId: id, userId }, orderBy: { createdAt: 'asc' } });
    return events.map((e) => ({ action: e.action, source: e.source, before: e.before, after: e.after, at: e.createdAt.toISOString() }));
  }

  /* ---------------- summary ---------------- */

  /**
   * Income and spending between two dates (inclusive), by category and by day. Transfers move money between
   * the person's own accounts, so they are left out of both.
   */
  async summary(userId: string, query: SummaryQueryDto) {
    const from = parseDay(query.from);
    const to = parseDay(query.to);
    if (to < from) throw new BadRequestException('The end date is before the start date');
    const where = { userId, deletedAt: null, kind: { in: ['expense', 'income'] }, date: { gte: from, lte: to } };
    const [byCategory, byDay] = await Promise.all([
      this.prisma.transaction.groupBy({ by: ['kind', 'categoryId'], where, _sum: { amount: true }, _count: true }),
      this.prisma.transaction.groupBy({ by: ['kind', 'date'], where, _sum: { amount: true }, orderBy: { date: 'asc' } }),
    ]);
    const total = (kind: string) => byCategory.filter((r) => r.kind === kind).reduce((sum, r) => sum.add(r._sum.amount ?? 0), new Decimal(0));
    return {
      from: query.from,
      to: query.to,
      income: money(total('income')),
      expense: money(total('expense')),
      byCategory: byCategory.map((r) => ({ kind: r.kind, categoryId: r.categoryId, total: money(r._sum.amount ?? new Decimal(0)), count: r._count })),
      byDay: byDay.map((r) => ({ kind: r.kind, date: dayString(r.date), total: money(r._sum.amount ?? new Decimal(0)) })),
    };
  }
}
