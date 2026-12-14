import { BadRequestException, Injectable } from '@nestjs/common';
import { Workbook, Worksheet } from 'exceljs';
import { dayString, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { TransactionQueryDto } from './finance.dto';
import { FinanceService } from './finance.service';

const KIND_LABEL: Record<string, string> = { expense: 'Spent', income: 'Received', transfer: 'Transfer', debt: 'Debt', adjustment: 'Balance check' };
const AMOUNT = '#,##0.00;[Red]-#,##0.00';
/** "All time" starts here, as in the app. */
const ALL_TIME_FROM = '2000-01-01';
/** The most transactions one download holds. */
const EXPORT_LIMIT = 50_000;

const shiftDay = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** What a month is called. With salary day it is named after the month the salary is for. */
function monthName(start: string, startDay: number) {
  if (startDay > 1) return '';
  const d = new Date(`${startDay === 0 ? shiftDay(start, 15) : start}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Adds a sheet with a bold, frozen header row and filters, sized to its columns. */
function sheet(book: Workbook, name: string, columns: { header: string; key: string; width: number; money?: boolean; date?: boolean }[]): Worksheet {
  const ws = book.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.money ? { numFmt: AMOUNT } : c.date ? { numFmt: 'dd mmm yyyy' } : {} }));
  ws.getRow(1).font = { bold: true };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return ws;
}

/** The last Monday to Friday of a month (0-based month; overflow rolls into the year). */
function lastWorkingDay(year: number, month: number) {
  const d = new Date(Date.UTC(year, month + 1, 0));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  return d;
}

/**
 * The first day of the month a date falls in, when months start on `startDay`.
 * 0 is salary day, the last working day of the month, as in the app.
 */
function periodStart(date: string, startDay: number) {
  const [y, m, d] = date.split('-').map(Number);
  if (startDay === 0) {
    const day = new Date(Date.UTC(y, m - 1, d));
    const thisPay = lastWorkingDay(y, m - 1);
    return (day >= thisPay ? thisPay : lastWorkingDay(y, m - 2)).toISOString().slice(0, 10);
  }
  const start = d >= startDay ? new Date(Date.UTC(y, m - 1, startDay)) : new Date(Date.UTC(y, m - 2, startDay));
  return start.toISOString().slice(0, 10);
}

/** Builds an Excel workbook of everything in Money between two dates. */
@Injectable()
export class FinanceExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly finance: FinanceService,
  ) {}

  /**
   * Everything between two dates, or only the transactions that match the same filters as the
   * Transactions screen (kind, account, category with its subcategories, tag, search).
   */
  async workbook(userId: string, query: TransactionQueryDto): Promise<Buffer> {
    const from = query.from ?? ALL_TIME_FROM;
    const to = query.to ?? dayString(new Date());
    if (parseDay(to) < parseDay(from)) throw new BadRequestException('The end date is before the start date');
    const [setup, transactions, debts] = await Promise.all([
      this.finance.setup(userId),
      this.finance.transactions(userId, { ...query, from, to }, false, EXPORT_LIMIT),
      this.finance.debts(userId),
    ]);
    const account = (id: string | null) => setup.accounts.find((a) => a.id === id)?.name ?? '';
    const category = (id: string | null) => setup.categories.find((c) => c.id === id);
    const debt = (id: string | null) => debts.find((d) => d.id === id);
    const currency = setup.settings.currency;
    const startDay = setup.settings.monthStartDay;
    const cents = (n: number) => Math.round(n * 100);
    const rupees = (c: number) => c / 100;

    const book = new Workbook();
    book.creator = 'Daybook';
    book.created = new Date();
    // Added first so it opens first; filled in once the totals are known.
    const summary = book.addWorksheet('Summary');

    // Every transaction, oldest first. Money in is positive, money out negative, so a column sum is the change.
    const tx = sheet(book, 'Transactions', [
      { header: 'Date', key: 'date', width: 13, date: true },
      { header: 'Kind', key: 'kind', width: 11 },
      { header: `Amount (${currency})`, key: 'amount', width: 15, money: true },
      { header: 'Account', key: 'account', width: 18 },
      { header: 'To account', key: 'to', width: 18 },
      { header: 'Category', key: 'category', width: 18 },
      { header: 'Subcategory', key: 'sub', width: 18 },
      { header: 'Paid to or received from', key: 'payee', width: 24 },
      { header: 'Debt', key: 'debt', width: 20 },
      { header: 'Tags', key: 'tags', width: 16 },
      { header: 'Note', key: 'note', width: 30 },
    ]);
    // Totals come from these same rows, so every sheet agrees with the filters.
    const byMonth = new Map<string, { income: number; expense: number }>();
    const byCategory = new Map<string, { kind: string; categoryId: string | null; total: number; count: number }>();
    let income = 0;
    let expense = 0;
    let transfers = 0;
    for (const t of [...transactions].reverse()) {
      const c = category(t.categoryId);
      const parent = c?.parentId ? category(c.parentId) : undefined;
      const sign = t.kind === 'income' || ((t.kind === 'debt' || t.kind === 'adjustment') && t.direction === 'in') ? 1 : t.kind === 'transfer' ? 1 : -1;
      tx.addRow({
        date: new Date(`${t.date}T00:00:00Z`),
        kind: t.kind === 'debt' ? (t.direction === 'in' ? 'Debt, money in' : 'Debt, money out') : KIND_LABEL[t.kind] ?? t.kind,
        amount: sign * t.amount,
        account: account(t.accountId),
        to: account(t.toAccountId),
        category: parent?.name ?? c?.name ?? '',
        sub: parent ? c?.name : '',
        payee: t.payee,
        debt: debt(t.debtId)?.name ?? '',
        tags: t.tags.join(', '),
        note: t.note,
      });
      if (t.kind === 'transfer') transfers += cents(t.amount);
      if (t.kind !== 'income' && t.kind !== 'expense') continue;
      if (t.kind === 'income') income += cents(t.amount);
      else expense += cents(t.amount);
      const month = periodStart(t.date, startDay);
      const m = byMonth.get(month) ?? { income: 0, expense: 0 };
      m[t.kind] += cents(t.amount);
      byMonth.set(month, m);
      const key = `${t.kind}:${t.categoryId ?? ''}`;
      const k = byCategory.get(key) ?? { kind: t.kind, categoryId: t.categoryId, total: 0, count: 0 };
      k.total += cents(t.amount);
      k.count++;
      byCategory.set(key, k);
    }

    // Received and spent per month. Transfers and debt principal are not income or spending.
    const months = sheet(book, 'Months', [
      { header: 'Month', key: 'name', width: 16 },
      { header: 'From', key: 'from', width: 13, date: true },
      { header: 'To', key: 'to', width: 13, date: true },
      { header: `Received (${currency})`, key: 'income', width: 16, money: true },
      { header: `Spent (${currency})`, key: 'expense', width: 16, money: true },
      { header: `Saved (${currency})`, key: 'saved', width: 16, money: true },
    ]);
    for (const [month, m] of [...byMonth.entries()].sort()) {
      const end = new Date(`${periodStart(shiftDay(month, 35), startDay)}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() - 1);
      months.addRow({ name: monthName(month, startDay), from: new Date(`${month}T00:00:00Z`), to: end, income: rupees(m.income), expense: rupees(m.expense), saved: rupees(m.income - m.expense) });
    }

    const cats = sheet(book, 'By category', [
      { header: 'Kind', key: 'kind', width: 11 },
      { header: 'Category', key: 'category', width: 20 },
      { header: 'Subcategory', key: 'sub', width: 20 },
      { header: `Total (${currency})`, key: 'total', width: 15, money: true },
      { header: 'Share', key: 'share', width: 9 },
      { header: 'Transactions', key: 'count', width: 13 },
    ]);
    const sortedCategories = [...byCategory.values()].sort((a, b) => a.kind.localeCompare(b.kind) || b.total - a.total);
    for (const row of sortedCategories) {
      const c = category(row.categoryId);
      const parent = c?.parentId ? category(c.parentId) : undefined;
      const of = row.kind === 'income' ? income : expense;
      cats.addRow({ kind: KIND_LABEL[row.kind], category: parent?.name ?? c?.name ?? 'Not sorted', sub: parent ? c?.name : '', total: rupees(row.total), share: of ? `${Math.round((row.total / of) * 100)}%` : '', count: row.count });
    }

    // The overall picture, with what was asked for, so a downloaded file explains itself.
    const filters = [
      query.kind && `Kind: ${KIND_LABEL[query.kind]}`,
      query.accountId && `Account: ${account(query.accountId)}`,
      query.categoryId && `Category: ${category(query.categoryId)?.name ?? ''} (with its subcategories)`,
      query.tag && `Tag: ${query.tag}`,
      query.q && `Search: "${query.q}"`,
    ].filter(Boolean);
    const first = transactions.at(-1)?.date ?? from;
    const monthCount = Math.max(1, new Set(transactions.filter((t) => t.kind === 'income' || t.kind === 'expense').map((t) => periodStart(t.date, startDay))).size);
    const spanStart = from === ALL_TIME_FROM ? first : from;
    const biggest = sortedCategories.find((r) => r.kind === 'expense');
    const available = setup.accounts.filter((a) => setup.accountTypes.find((t) => t.id === a.typeId)?.available && !a.archivedOn).reduce((s, a) => s + cents(a.balance), 0);
    const open = debts.filter((d) => !d.closedOn);
    summary.columns = [
      { key: 'label', width: 34 },
      { key: 'value', width: 40 },
    ];
    const add = (label: string, value: string | number | Date, money = false) => {
      const row = summary.addRow({ label, value });
      if (money) row.getCell(2).numFmt = AMOUNT;
      if (value instanceof Date) row.getCell(2).numFmt = 'dd mmm yyyy';
      row.getCell(2).alignment = { horizontal: 'left' };
    };
    summary.addRow({ label: 'Daybook money report' }).font = { bold: true, size: 14 };
    add('From', new Date(`${spanStart}T00:00:00Z`));
    add('To', new Date(`${to}T00:00:00Z`));
    add('Filters', filters.length ? filters.join('; ') : 'None: everything in these dates');
    summary.addRow({});
    add(`Received (${currency})`, rupees(income), true);
    add(`Spent (${currency})`, rupees(expense), true);
    add(`Saved (${currency})`, rupees(income - expense), true);
    if (income) add('Share of income kept', `${Math.round(((income - expense) / income) * 100)}%`);
    add(`Moved between accounts (${currency})`, rupees(transfers), true);
    add('Months with income or spending', monthCount);
    add(`Average spent a month (${currency})`, Math.round(expense / monthCount) / 100, true);
    add(`Average received a month (${currency})`, Math.round(income / monthCount) / 100, true);
    if (biggest) add('Biggest spending category', `${category(biggest.categoryId)?.name ?? 'Not sorted'}: ${(biggest.total / 100).toLocaleString(setup.settings.locale)}`);
    add('Transactions', transactions.length);
    summary.addRow({});
    summary.addRow({ label: 'Today' }).font = { bold: true };
    add(`Available in accounts (${currency})`, rupees(available), true);
    add(`You owe (${currency})`, rupees(open.filter((d) => d.direction === 'owe').reduce((s, d) => s + cents(d.outstanding), 0)), true);
    add(`Owed to you (${currency})`, rupees(open.filter((d) => d.direction === 'owed').reduce((s, d) => s + cents(d.outstanding), 0)), true);
    summary.getColumn(1).font = { bold: true };

    const accounts = sheet(book, 'Accounts', [
      { header: 'Account', key: 'name', width: 20 },
      { header: 'Type', key: 'type', width: 14 },
      { header: 'Counts as available', key: 'available', width: 18 },
      { header: `Opening balance (${currency})`, key: 'opening', width: 20, money: true },
      { header: `Balance now (${currency})`, key: 'balance', width: 18, money: true },
      { header: 'Archived', key: 'archived', width: 12 },
    ]);
    for (const a of setup.accounts) {
      const type = setup.accountTypes.find((t) => t.id === a.typeId);
      accounts.addRow({ name: a.name, type: type?.name ?? '', available: type?.available ? 'Yes' : 'No', opening: a.openingBalance, balance: a.balance, archived: a.archivedOn ? 'Yes' : '' });
    }

    const debtSheet = sheet(book, 'Debts', [
      { header: 'Debt', key: 'name', width: 20 },
      { header: 'Kind', key: 'direction', width: 12 },
      { header: 'With', key: 'with', width: 18 },
      { header: `Borrowed or lent (${currency})`, key: 'principal', width: 20, money: true },
      { header: `Repaid (${currency})`, key: 'repaid', width: 15, money: true },
      { header: `Interest (${currency})`, key: 'interest', width: 15, money: true },
      { header: `Left (${currency})`, key: 'left', width: 15, money: true },
      { header: `EMI (${currency})`, key: 'emi', width: 13, money: true },
      { header: 'Rate (% a year)', key: 'rate', width: 14 },
      { header: 'Status', key: 'status', width: 10 },
    ]);
    for (const d of debts) {
      debtSheet.addRow({
        name: d.name,
        direction: d.direction === 'owe' ? 'You owe' : 'Owed to you',
        with: d.counterparty,
        principal: d.principal,
        repaid: d.repaid,
        interest: d.interestPaid,
        left: d.outstanding,
        emi: d.emiAmount ?? undefined,
        rate: d.interestRate ?? undefined,
        status: d.closedOn ? 'Closed' : 'Open',
      });
    }

    return Buffer.from(await book.xlsx.writeBuffer());
  }
}
