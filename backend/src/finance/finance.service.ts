import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Account, AccountType, Budget, Category, Debt, Prisma, Transaction } from '@prisma/client';
import { dayString, dayStringOrNull, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import {
  DebtEntryDto,
  SaveAccountDto,
  SaveDebtDto,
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
  { name: 'Credit card', icon: 'card', available: false, credit: true },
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

/** A savings goal from the account form: a missing amount clears it. */
const goalData = (dto: { goalAmount?: number | null; goalName?: string; goalDate?: string | null }) =>
  dto.goalAmount === undefined
    ? {}
    : { goalAmount: dto.goalAmount, goalName: dto.goalAmount ? (dto.goalName?.trim() ?? '') : '', goalDate: dto.goalAmount && dto.goalDate ? parseDay(dto.goalDate) : null };

const typeView = (t: AccountType) => ({ id: t.id, name: t.name, icon: t.icon, available: t.available, credit: t.credit });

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
  debtId: t.debtId,
  billId: t.billId,
  direction: t.direction,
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
        data: { userId, name, icon: dto.icon ?? 'wallet', available: dto.available ?? true, credit: dto.credit ?? false, position: (last._max.position ?? -1) + 1 },
      }),
    );
  }

  async updateType(userId: string, id: string, dto: SaveAccountTypeDto) {
    await this.ownType(userId, id);
    const name = dto.name.trim();
    await this.uniqueTypeName(userId, name, id);
    return typeView(await this.prisma.accountType.update({ where: { id }, data: { name, icon: dto.icon, available: dto.available, credit: dto.credit } }));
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
  async balances(userId: string, accountId?: string): Promise<Map<string, Money>> {
    const live = { userId, deletedAt: null };
    const [out, incoming, accounts] = await Promise.all([
      this.prisma.transaction.groupBy({ by: ['accountId', 'kind', 'direction'], where: { ...live, accountId }, _sum: { amount: true } }),
      this.prisma.transaction.groupBy({ by: ['toAccountId'], where: { ...live, kind: 'transfer', toAccountId: accountId ?? { not: null } }, _sum: { amount: true } }),
      this.prisma.account.findMany({ where: { userId, id: accountId }, select: { id: true, openingBalance: true } }),
    ]);
    const result = new Map<string, Money>(accounts.map((a) => [a.id, a.openingBalance]));
    const add = (id: string | null, amount: Money) => id && result.has(id) && result.set(id, result.get(id)!.add(amount));
    for (const row of out) {
      const sum = row._sum.amount ?? new Decimal(0);
      // Income, money coming in against a debt (borrowed, or repaid to you) and a balance check that found more add; the rest takes away.
      const comesIn = row.kind === 'income' || ((row.kind === 'debt' || row.kind === 'adjustment') && row.direction === 'in');
      add(row.accountId, comesIn ? sum : sum.neg());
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
      goalAmount: a.goalAmount ? money(a.goalAmount) : null,
      goalName: a.goalName,
      goalDate: dayStringOrNull(a.goalDate),
    };
  }

  async ownAccount(userId: string, id: string) {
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
        ...goalData(dto),
      },
    });
    return this.accountWithBalance(userId, account);
  }

  async updateAccount(userId: string, id: string, dto: SaveAccountDto) {
    await this.ownAccount(userId, id);
    await this.ownType(userId, dto.typeId);
    const account = await this.prisma.account.update({
      where: { id },
      data: { name: dto.name.trim(), typeId: dto.typeId, openingBalance: dto.openingBalance, color: dto.color, ...goalData(dto) },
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

  async ownCategory(userId: string, id: string) {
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
    if (parent.kind !== kind) throw new BadRequestException(kind === 'expense' ? 'A spending category must sit under a spending category' : 'An income category must sit under an income category');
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
      if (category.kind !== dto.kind) throw new BadRequestException(`${category.name} is ${category.kind === 'expense' ? 'a spending' : 'an income'} category`);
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

  async transactions(userId: string, query: TransactionQueryDto, includeDeleted = false, limit = 1000) {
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
      take: includeDeleted ? 100 : limit,
    });
    return rows.map(transactionView);
  }

  async addTransaction(userId: string, dto: SaveTransactionDto, source: ChangeSource = 'app'): Promise<ReturnType<typeof transactionView>> {
    // Someone paying back what they owe repays their debt rather than counting as income.
    if (dto.repaysDebtId) {
      if (dto.kind !== 'income') throw new BadRequestException('Only money received can pay back a debt');
      const debt = await this.ownDebt(userId, dto.repaysDebtId);
      if (debt.direction !== 'owed') throw new BadRequestException('That debt is one you owe, not one owed to you');
      const [row] = await this.addDebtEntry(userId, debt.id, { type: 'pay', date: dto.date, accountId: dto.accountId, amount: dto.amount, note: dto.note || dto.payee }, source);
      return row;
    }
    // Spending partly for someone else: your share is spending, theirs is lent to them until they pay it back.
    if (dto.splitName && dto.splitAmount) {
      if (dto.kind !== 'expense') throw new BadRequestException('Only spending can be shared with someone');
      if (dto.splitAmount > dto.amount) throw new BadRequestException("Their share can't be more than the whole amount");
      const name = dto.splitName.trim();
      const open = await this.prisma.debt.findMany({ where: { userId, direction: 'owed', closedOn: null } });
      const debt =
        open.find((d) => d.name.toLowerCase() === name.toLowerCase() || d.counterparty.toLowerCase() === name.toLowerCase()) ??
        (await this.prisma.debt.create({ data: { userId, direction: 'owed', name, counterparty: name, startDate: parseDay(dto.date) } }));
      const [lent] = await this.addDebtEntry(userId, debt.id, { type: 'more', date: dto.date, accountId: dto.accountId, amount: dto.splitAmount, note: [dto.payee, dto.note].filter(Boolean).join(' · ') }, source);
      const own = Math.round((dto.amount - dto.splitAmount) * 100) / 100;
      if (!own) return lent;
      return this.addTransaction(userId, { ...dto, amount: own, splitName: undefined, splitAmount: undefined }, source);
    }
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
    if (existing.debtId) throw new BadRequestException('This belongs to a debt. Change it from Debts.');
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

  /* ---------------- debts ---------------- */

  async ownDebt(userId: string, id: string) {
    const debt = await this.prisma.debt.findFirst({ where: { id, userId } });
    if (!debt) throw new NotFoundException('That debt does not exist');
    return debt;
  }

  /** What is left, and what has been repaid so far, for each debt, from its transactions. */
  private async debtTotals(userId: string, debtId?: string) {
    const rows = await this.prisma.transaction.groupBy({
      by: ['debtId', 'kind', 'direction'],
      where: { userId, deletedAt: null, debtId: debtId ?? { not: null } },
      _sum: { amount: true },
      _max: { date: true },
    });
    return rows;
  }

  private debtView(d: Debt, rows: Awaited<ReturnType<FinanceService['debtTotals']>>) {
    const mine = rows.filter((r) => r.debtId === d.id);
    const total = (match: (r: (typeof mine)[number]) => boolean) => mine.filter(match).reduce((s, r) => s.add(r._sum.amount ?? 0), new Decimal(0));
    // For a loan, money coming in is more borrowed and money going out repays it. Lending is the other way round.
    const grows = d.direction === 'owe' ? 'in' : 'out';
    const more = total((r) => r.kind === 'debt' && r.direction === grows);
    const repaid = total((r) => r.kind === 'debt' && r.direction !== grows);
    const interest = total((r) => r.kind !== 'debt');
    // Paid off before it was added here: the gap between the full amount first borrowed and what was left then.
    const before = d.originalAmount && d.originalAmount.gt(d.openingAmount) ? d.originalAmount.sub(d.openingAmount) : new Decimal(0);
    const last = mine.reduce<Date | null>((latest, r) => (r._max.date && (!latest || r._max.date > latest) ? r._max.date : latest), null);
    return {
      id: d.id,
      direction: d.direction,
      name: d.name,
      counterparty: d.counterparty,
      openingAmount: money(d.openingAmount),
      originalAmount: d.originalAmount ? money(d.originalAmount) : null,
      interestRate: d.interestRate ? d.interestRate.toNumber() : null,
      emiAmount: d.emiAmount ? money(d.emiAmount) : null,
      emiDay: d.emiDay,
      tenureMonths: d.tenureMonths,
      startDate: dayString(d.startDate),
      note: d.note,
      closedOn: dayStringOrNull(d.closedOn),
      parentId: d.parentId,
      dueDate: dayStringOrNull(d.dueDate),
      principal: money(d.openingAmount.add(before).add(more)),
      repaid: money(repaid),
      repaidBefore: money(before),
      interestPaid: money(interest),
      outstanding: money(d.openingAmount.add(more).sub(repaid)),
      lastEntry: dayStringOrNull(last),
    };
  }

  async debts(userId: string) {
    const [debts, rows] = await Promise.all([this.prisma.debt.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }), this.debtTotals(userId)]);
    return debts.map((d) => this.debtView(d, rows));
  }

  private debtData(dto: SaveDebtDto) {
    if (dto.originalAmount != null && dto.originalAmount < (dto.openingAmount ?? 0)) throw new BadRequestException('The full amount first borrowed cannot be less than what is owed now.');
    return {
      name: dto.name.trim(),
      counterparty: dto.counterparty?.trim() ?? '',
      openingAmount: dto.openingAmount ?? 0,
      originalAmount: dto.originalAmount ?? null,
      interestRate: dto.interestRate ?? null,
      emiAmount: dto.emiAmount ?? null,
      emiDay: dto.emiDay ?? null,
      tenureMonths: dto.tenureMonths ?? null,
      startDate: parseDay(dto.startDate),
      note: dto.note?.trim() ?? '',
      parentId: dto.parentId ?? null,
      dueDate: dto.dueDate ? parseDay(dto.dueDate) : null,
    };
  }

  /** An item belongs to a debt of the same kind that is not an item itself, and a debt with items cannot become one. */
  private async checkDebtParent(userId: string, dto: SaveDebtDto, selfId?: string) {
    if (!dto.parentId) return;
    if (dto.parentId === selfId) throw new BadRequestException('A debt cannot be an item of itself.');
    const parent = await this.ownDebt(userId, dto.parentId);
    if (parent.parentId) throw new BadRequestException('Items cannot have items of their own. Choose the main debt.');
    if (parent.direction !== dto.direction) throw new BadRequestException('An item must be the same kind of debt as the one it belongs to.');
    if (selfId && (await this.prisma.debt.count({ where: { parentId: selfId } }))) throw new BadRequestException('This debt has items of its own, so it cannot be an item.');
  }

  async addDebt(userId: string, dto: SaveDebtDto, source: ChangeSource = 'app') {
    await this.checkDebtParent(userId, dto);
    const debt = await this.prisma.debt.create({ data: { userId, direction: dto.direction, ...this.debtData(dto) } });
    // Money that moved through an account when the debt started, such as a loan paid into the bank.
    if (dto.startAccountId && dto.startAmount) {
      await this.addDebtEntry(userId, debt.id, { type: 'more', date: dto.startDate, accountId: dto.startAccountId, amount: dto.startAmount }, source);
    }
    return this.debtView(debt, await this.debtTotals(userId, debt.id));
  }

  async updateDebt(userId: string, id: string, dto: SaveDebtDto) {
    const existing = await this.ownDebt(userId, id);
    if (dto.direction !== existing.direction) throw new BadRequestException('A debt cannot switch between owed and lent. Make a new one instead.');
    await this.checkDebtParent(userId, dto, id);
    const debt = await this.prisma.debt.update({ where: { id }, data: this.debtData(dto) });
    return this.debtView(debt, await this.debtTotals(userId, id));
  }

  async setDebtClosed(userId: string, id: string, closed: boolean, today: Date) {
    await this.ownDebt(userId, id);
    const debt = await this.prisma.debt.update({ where: { id }, data: { closedOn: closed ? today : null } });
    return this.debtView(debt, await this.debtTotals(userId, id));
  }

  /** Deletes a debt with no money recorded against it. One with entries is closed instead, so its history stays. */
  async removeDebt(userId: string, id: string) {
    await this.ownDebt(userId, id);
    if (await this.prisma.debt.count({ where: { parentId: id } })) throw new ConflictException('This debt has items. Delete or move them first.');
    if (await this.prisma.transaction.count({ where: { debtId: id } })) {
      throw new ConflictException('Money has moved against this debt, so it is kept. Close it instead.');
    }
    await this.prisma.debt.delete({ where: { id } });
  }

  /**
   * Money moving against a debt. "pay" is a repayment (made by you on a loan, or to you on money lent);
   * "more" is borrowing or lending more. A repayment can carry interest, which is recorded as spending
   * (or income, on money lent) in its own category, while the principal part is not spending at all.
   */
  async addDebtEntry(userId: string, debtId: string, dto: DebtEntryDto, source: ChangeSource = 'app') {
    const debt = await this.ownDebt(userId, debtId);
    if (debt.closedOn) throw new BadRequestException('This debt is closed. Reopen it to record money against it.');
    const account = await this.ownAccount(userId, dto.accountId);
    if (account.archivedOn) throw new BadRequestException(`${account.name} is archived. Restore it to use it again.`);
    const interest = dto.type === 'pay' ? (dto.interest ?? 0) : 0;
    if (!dto.amount && !interest) throw new BadRequestException('Enter the amount');

    const interestKind = debt.direction === 'owe' ? 'expense' : 'income';
    let interestCategoryId: string | null = null;
    if (interest) {
      if (!dto.interestCategoryId) throw new BadRequestException('Choose a category for the interest');
      const category = await this.ownCategory(userId, dto.interestCategoryId);
      if (category.kind !== interestKind) throw new BadRequestException(`Interest on this debt is ${interestKind === 'expense' ? 'spending' : 'income'}, so choose ${interestKind === 'expense' ? 'a spending' : 'an income'} category`);
      interestCategoryId = category.id;
    }

    // Repaying a loan, or lending, takes money out of the account; borrowing, or being repaid, brings it in.
    const out = (debt.direction === 'owe') === (dto.type === 'pay');
    const base = { userId, date: parseDay(dto.date), accountId: account.id, debtId, payee: debt.counterparty || debt.name, note: dto.note?.trim() ?? '', tags: [] };
    const created = await this.prisma.$transaction(async (tx) => {
      const rows: Transaction[] = [];
      if (dto.amount) rows.push(await tx.transaction.create({ data: { ...base, kind: 'debt', direction: out ? 'out' : 'in', amount: dto.amount } }));
      if (interest) rows.push(await tx.transaction.create({ data: { ...base, kind: interestKind, amount: interest, categoryId: interestCategoryId } }));
      for (const row of rows) await tx.transactionEvent.create({ data: { userId, transactionId: row.id, action: 'create', source, after: snapshot(row) } });
      return rows;
    });
    return created.map(transactionView);
  }

  /** Everything recorded against one debt, newest first, including deleted entries so they can be restored. */
  async debtEntries(userId: string, debtId: string) {
    await this.ownDebt(userId, debtId);
    const rows = await this.prisma.transaction.findMany({ where: { userId, debtId }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] });
    return rows.map(transactionView);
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
    const [byCategory, byDay, debtRows, debts, loanInterest] = await Promise.all([
      this.prisma.transaction.groupBy({ by: ['kind', 'categoryId'], where, _sum: { amount: true }, _count: true }),
      this.prisma.transaction.groupBy({ by: ['kind', 'date'], where, _sum: { amount: true }, orderBy: { date: 'asc' } }),
      this.prisma.transaction.groupBy({ by: ['debtId', 'direction'], where: { userId, deletedAt: null, kind: 'debt', date: { gte: from, lte: to } }, _sum: { amount: true } }),
      this.prisma.debt.findMany({ where: { userId }, select: { id: true, direction: true } }),
      // Interest paid on loans, per category, so it can be shown with the principal as one line.
      this.prisma.transaction.groupBy({ by: ['categoryId'], where: { ...where, kind: 'expense', debtId: { not: null } }, _sum: { amount: true } }),
    ]);
    const total = (kind: string) => byCategory.filter((r) => r.kind === kind).reduce((sum, r) => sum.add(r._sum.amount ?? 0), new Decimal(0));
    // Money that moved for debts: not spending or income, but it still left or reached the accounts.
    const owes = new Map(debts.map((d) => [d.id, d.direction]));
    const debtSum = (dir: string, flow: string) => debtRows.filter((r) => r.debtId && owes.get(r.debtId) === dir && r.direction === flow).reduce((sum, r) => sum.add(r._sum.amount ?? 0), new Decimal(0));
    return {
      from: query.from,
      to: query.to,
      income: money(total('income')),
      expense: money(total('expense')),
      debts: {
        repaid: money(debtSum('owe', 'out')),
        borrowed: money(debtSum('owe', 'in')),
        lent: money(debtSum('owed', 'out')),
        paidBack: money(debtSum('owed', 'in')),
        interest: loanInterest.map((r) => ({ categoryId: r.categoryId, total: money(r._sum.amount ?? new Decimal(0)) })),
      },
      byCategory: byCategory.map((r) => ({ kind: r.kind, categoryId: r.categoryId, total: money(r._sum.amount ?? new Decimal(0)), count: r._count })),
      byDay: byDay.map((r) => ({ kind: r.kind, date: dayString(r.date), total: money(r._sum.amount ?? new Decimal(0)) })),
    };
  }
}
