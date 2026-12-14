import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Bill, Prisma } from '@prisma/client';
import { Workbook } from 'exceljs';
import { dayString, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { BalanceCheckDto, ImportDto, PayBillDto, SaveBillDto } from './finance.dto';
import { ChangeSource, FinanceService, transactionView } from './finance.service';

const { Decimal } = Prisma;

/** The most rows one upload previews. */
const PREVIEW_ROWS = 5000;

const billView = (b: Bill, paid?: { date: Date; total: Prisma.Decimal }) => ({
  id: b.id,
  name: b.name,
  amount: b.amount.toNumber(),
  dueDay: b.dueDay,
  everyDays: b.everyDays,
  startDate: b.startDate ? dayString(b.startDate) : null,
  accountId: b.accountId,
  categoryId: b.categoryId,
  debtId: b.debtId,
  note: b.note,
  active: b.active,
  /** The latest day it was paid between the dates asked about, if it was, and how much was paid in all then. */
  paidOn: paid ? dayString(paid.date) : null,
  paidAmount: paid ? paid.total.toNumber() : 0,
});

/** A cell as plain text: dates as yyyy-mm-dd, formulas as their result, rich text as its words. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    const v = value as { result?: unknown; richText?: { text: string }[]; text?: string; hyperlink?: string };
    if (v.result !== undefined) return cellText(v.result);
    if (v.richText) return v.richText.map((t) => t.text).join('');
    if (v.text !== undefined) return String(v.text);
    return '';
  }
  return String(value).trim();
}

/** Splits CSV text into rows, keeping commas and line breaks that sit inside quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === ';' || c === '\t') {
      row.push(cell.trim());
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

/** Bills and EMIs, balance checks, remembered payees and importing from a spreadsheet. */
@Injectable()
export class MoneyToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly finance: FinanceService,
  ) {}

  /* ---------------- bills ---------------- */

  private async ownBill(userId: string, id: string) {
    const bill = await this.prisma.bill.findFirst({ where: { id, userId } });
    if (!bill) throw new NotFoundException('That bill does not exist');
    return bill;
  }

  /** Every bill, with whether (and when) it was paid between two dates, such as the current month. */
  async bills(userId: string, from?: string, to?: string) {
    const bills = await this.prisma.bill.findMany({ where: { userId }, orderBy: [{ active: 'desc' }, { dueDay: 'asc' }, { createdAt: 'asc' }] });
    const paid =
      from && to
        ? await this.prisma.transaction.groupBy({
            by: ['billId'],
            where: { userId, deletedAt: null, billId: { in: bills.map((b) => b.id) }, date: { gte: parseDay(from), lte: parseDay(to) } },
            _max: { date: true },
            _sum: { amount: true },
          })
        : [];
    return bills.map((b) => {
      const p = paid.find((r) => r.billId === b.id);
      return billView(b, p?._max.date ? { date: p._max.date, total: p._sum.amount ?? new Decimal(0) } : undefined);
    });
  }

  private async billData(userId: string, dto: SaveBillDto) {
    if (dto.accountId) await this.finance.ownAccount(userId, dto.accountId);
    if (dto.categoryId) {
      const c = await this.finance.ownCategory(userId, dto.categoryId);
      if (c.kind !== 'expense') throw new BadRequestException('A bill needs a spending category');
    }
    if (dto.debtId) {
      const d = await this.finance.ownDebt(userId, dto.debtId);
      if (d.direction !== 'owe') throw new BadRequestException('Only a debt you owe can have an instalment bill');
    }
    if (dto.everyDays && !dto.startDate) throw new BadRequestException('Choose the first day a repeating bill is due');
    return {
      name: dto.name.trim(),
      amount: dto.amount,
      dueDay: dto.dueDay,
      everyDays: dto.everyDays ?? null,
      startDate: dto.everyDays && dto.startDate ? parseDay(dto.startDate) : null,
      accountId: dto.accountId ?? null,
      categoryId: dto.debtId ? null : (dto.categoryId ?? null),
      debtId: dto.debtId ?? null,
      note: dto.note?.trim() ?? '',
      active: dto.active ?? true,
    };
  }

  async addBill(userId: string, dto: SaveBillDto) {
    return billView(await this.prisma.bill.create({ data: { userId, ...(await this.billData(userId, dto)) } }));
  }

  async updateBill(userId: string, id: string, dto: SaveBillDto) {
    await this.ownBill(userId, id);
    return billView(await this.prisma.bill.update({ where: { id }, data: await this.billData(userId, dto) }));
  }

  /** Deletes a bill never paid; one with payments is stopped instead, so its history keeps its name. */
  async removeBill(userId: string, id: string) {
    await this.ownBill(userId, id);
    if (await this.prisma.transaction.count({ where: { billId: id } })) {
      await this.prisma.bill.update({ where: { id }, data: { active: false } });
      return { stopped: true };
    }
    await this.prisma.bill.delete({ where: { id } });
    return { stopped: false };
  }

  /** Records paying a bill: spending in its category, or for an EMI a repayment of its debt (principal plus interest). */
  async payBill(userId: string, id: string, dto: PayBillDto, source: ChangeSource = 'app') {
    const bill = await this.ownBill(userId, id);
    const rows = bill.debtId
      ? await this.finance.addDebtEntry(userId, bill.debtId, { type: 'pay', date: dto.date, accountId: dto.accountId, amount: dto.amount, interest: dto.interest, interestCategoryId: dto.interestCategoryId, note: bill.name }, source)
      : [await this.finance.addTransaction(userId, { date: dto.date, kind: 'expense', amount: dto.amount, accountId: dto.accountId, categoryId: bill.categoryId, payee: bill.name }, source)];
    await this.prisma.transaction.updateMany({ where: { id: { in: rows.map((r) => r.id) }, userId }, data: { billId: bill.id } });
    return rows.map((r) => ({ ...r, billId: bill.id }));
  }

  /* ---------------- balance check ---------------- */

  /**
   * Compares an account with what the bank really shows and records the difference as an adjustment,
   * which moves the balance but is never income or spending.
   */
  async checkBalance(userId: string, accountId: string, dto: BalanceCheckDto, source: ChangeSource = 'app') {
    const account = await this.finance.ownAccount(userId, accountId);
    const now = (await this.finance.balances(userId, accountId)).get(accountId) ?? new Decimal(0);
    const difference = new Decimal(dto.balance).sub(now);
    if (difference.isZero()) return { difference: 0, transaction: null };
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.transaction.create({
        data: {
          userId,
          date: parseDay(dto.date),
          kind: 'adjustment',
          direction: difference.isPositive() ? 'in' : 'out',
          amount: difference.abs(),
          accountId: account.id,
          payee: 'Balance check',
          note: `${account.name} showed ${dto.balance}; Daybook had ${now.toNumber()}`,
        },
      });
      await tx.transactionEvent.create({ data: { userId, transactionId: row.id, action: 'create', source, after: JSON.parse(JSON.stringify(row)) } });
      return row;
    });
    return { difference: difference.toNumber(), transaction: transactionView(created) };
  }

  /* ---------------- remembered payees ---------------- */

  /**
   * The people and shops paid most, with the category, account and amounts last used for each,
   * so typing "Rapido" can fill in the rest.
   */
  async payees(userId: string) {
    const rows = await this.prisma.transaction.findMany({
      // Rows made by paying a bill or a debt are left out: tapping one would record plain spending.
      where: { userId, deletedAt: null, kind: { in: ['expense', 'income'] }, payee: { not: '' }, debtId: null, billId: null },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 2000,
      select: { payee: true, kind: true, categoryId: true, accountId: true, amount: true, date: true },
    });
    const byName = new Map<string, { payee: string; kind: string; categoryId: string | null; accountId: string; last: string; count: number; amounts: Map<number, number> }>();
    for (const r of rows) {
      const key = r.payee.trim().toLowerCase();
      const entry = byName.get(key) ?? { payee: r.payee.trim(), kind: r.kind, categoryId: r.categoryId, accountId: r.accountId, last: dayString(r.date), count: 0, amounts: new Map() };
      entry.count++;
      const amount = r.amount.toNumber();
      entry.amounts.set(amount, (entry.amounts.get(amount) ?? 0) + 1);
      byName.set(key, entry);
    }
    return [...byName.values()]
      .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
      .slice(0, 200)
      .map((e) => ({
        payee: e.payee,
        kind: e.kind,
        categoryId: e.categoryId,
        accountId: e.accountId,
        count: e.count,
        last: e.last,
        /** The amounts used most, most used first. */
        amounts: [...e.amounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a]) => a),
      }));
  }

  /* ---------------- import ---------------- */

  /** Reads an uploaded Excel or CSV file into plain rows of text, one table per sheet, for the person to match up. */
  async readSpreadsheet(file: Express.Multer.File) {
    const name = file.originalname.toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.txt')) {
      const rows = parseCsv(file.buffer.toString('utf8').replace(/^﻿/, ''));
      return { sheets: [{ name: 'CSV', rows: rows.slice(0, PREVIEW_ROWS) }] };
    }
    if (!name.endsWith('.xlsx')) throw new BadRequestException('Choose an Excel (.xlsx) or CSV file');
    const book = new Workbook();
    try {
      await book.xlsx.load(file.buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException('That file could not be read as an Excel workbook');
    }
    const sheets = book.worksheets.map((ws) => {
      const rows: string[][] = [];
      ws.eachRow((row) => {
        if (rows.length >= PREVIEW_ROWS) return;
        const cells = (row.values as unknown[]).slice(1).map(cellText);
        if (cells.some(Boolean)) rows.push(cells);
      });
      return { name: ws.name, rows };
    });
    return { sheets: sheets.filter((s) => s.rows.length) };
  }

  /**
   * Adds the rows the person checked. Categories and accounts are matched by name (any case), and made when
   * missing. A row that matches one already there (same day, kind, amount, account and payee) is skipped.
   */
  async importRows(userId: string, dto: ImportDto, source: ChangeSource = 'app') {
    const setup = await this.finance.setup(userId);
    const key = (s: string) => s.trim().toLowerCase();
    const accounts = new Map(setup.accounts.filter((a) => !a.archivedOn).map((a) => [key(a.name), a.id]));
    const categories = new Map(setup.categories.filter((c) => !c.archivedOn && !c.parentId).map((c) => [`${c.kind}:${key(c.name)}`, c.id]));
    for (const c of setup.categories.filter((c) => !c.archivedOn && c.parentId)) {
      if (!categories.has(`${c.kind}:${key(c.name)}`)) categories.set(`${c.kind}:${key(c.name)}`, c.id);
    }
    const bankType = setup.accountTypes.find((t) => t.available && !t.credit) ?? setup.accountTypes[0];
    if (dto.defaultAccountId) await this.finance.ownAccount(userId, dto.defaultAccountId);
    const made = { accounts: [] as string[], categories: [] as string[] };

    const dates = dto.rows.map((r) => r.date).sort();
    const existing = dates.length
      ? await this.prisma.transaction.findMany({
          where: { userId, deletedAt: null, date: { gte: parseDay(dates[0]), lte: parseDay(dates.at(-1)!) } },
          select: { date: true, kind: true, amount: true, accountId: true, payee: true },
        })
      : [];
    const seen = new Set(existing.map((t) => `${dayString(t.date)}|${t.kind}|${t.amount.toFixed(2)}|${t.accountId}|${key(t.payee)}`));

    let created = 0;
    let skipped = 0;
    for (const row of dto.rows) {
      let accountId = dto.defaultAccountId;
      if (row.account?.trim()) {
        accountId = accounts.get(key(row.account));
        if (!accountId) {
          if (!bankType) throw new BadRequestException('Add an account type first');
          const a = await this.finance.addAccount(userId, { name: row.account.trim(), typeId: bankType.id });
          accounts.set(key(row.account), a.id);
          made.accounts.push(a.name);
          accountId = a.id;
        }
      }
      if (!accountId) throw new BadRequestException('Choose the account for rows that have none');
      let categoryId: string | null = null;
      if (row.category?.trim()) {
        const k = `${row.kind}:${key(row.category)}`;
        categoryId = categories.get(k) ?? null;
        if (!categoryId) {
          const c = await this.finance.addCategory(userId, { kind: row.kind, name: row.category.trim() });
          categories.set(k, c.id);
          made.categories.push(c.name);
          categoryId = c.id;
        }
      }
      const fingerprint = `${row.date}|${row.kind}|${row.amount.toFixed(2)}|${accountId}|${key(row.payee ?? '')}`;
      if (seen.has(fingerprint)) {
        skipped++;
        continue;
      }
      seen.add(fingerprint);
      await this.finance.addTransaction(userId, { date: row.date, kind: row.kind, amount: row.amount, accountId, categoryId, payee: row.payee, note: row.note }, source);
      created++;
    }
    return { created, skipped, newAccounts: made.accounts, newCategories: made.categories };
  }
}
