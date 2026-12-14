import { BadRequestException, Injectable } from '@nestjs/common';
import { Workbook, Worksheet } from 'exceljs';
import { parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { FinanceService } from './finance.service';

const KIND_LABEL: Record<string, string> = { expense: 'Spent', income: 'Received', transfer: 'Transfer', debt: 'Debt' };
const AMOUNT = '#,##0.00;[Red]-#,##0.00';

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

  async workbook(userId: string, from: string, to: string): Promise<Buffer> {
    if (parseDay(to) < parseDay(from)) throw new BadRequestException('The end date is before the start date');
    const [setup, transactions, debts, summary] = await Promise.all([
      this.finance.setup(userId),
      this.finance.transactions(userId, { from, to }),
      this.finance.debts(userId),
      this.finance.summary(userId, { from, to }),
    ]);
    const account = (id: string | null) => setup.accounts.find((a) => a.id === id)?.name ?? '';
    const category = (id: string | null) => setup.categories.find((c) => c.id === id);
    const debt = (id: string | null) => debts.find((d) => d.id === id);
    const currency = setup.settings.currency;

    const book = new Workbook();
    book.creator = 'Daybook';
    book.created = new Date();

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
    for (const t of [...transactions].reverse()) {
      const c = category(t.categoryId);
      const parent = c?.parentId ? category(c.parentId) : undefined;
      const sign = t.kind === 'income' || (t.kind === 'debt' && t.direction === 'in') ? 1 : t.kind === 'transfer' ? 1 : -1;
      tx.addRow({
        date: new Date(`${t.date}T00:00:00Z`),
        kind: t.kind === 'debt' ? (t.direction === 'in' ? 'Debt, money in' : 'Debt, money out') : KIND_LABEL[t.kind],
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
    }

    // Received and spent per month. Transfers and debt principal are not income or spending.
    const months = sheet(book, 'Months', [
      { header: 'Month starting', key: 'month', width: 16, date: true },
      { header: `Received (${currency})`, key: 'income', width: 16, money: true },
      { header: `Spent (${currency})`, key: 'expense', width: 16, money: true },
      { header: `Saved (${currency})`, key: 'saved', width: 16, money: true },
    ]);
    const byMonth = new Map<string, { income: number; expense: number }>();
    for (const row of summary.byDay) {
      const key = periodStart(row.date, setup.settings.monthStartDay);
      const m = byMonth.get(key) ?? { income: 0, expense: 0 };
      m[row.kind as 'income' | 'expense'] = Math.round((m[row.kind as 'income' | 'expense'] + row.total) * 100) / 100;
      byMonth.set(key, m);
    }
    for (const [month, m] of [...byMonth.entries()].sort()) {
      months.addRow({ month: new Date(`${month}T00:00:00Z`), income: m.income, expense: m.expense, saved: Math.round((m.income - m.expense) * 100) / 100 });
    }

    const cats = sheet(book, 'By category', [
      { header: 'Kind', key: 'kind', width: 11 },
      { header: 'Category', key: 'category', width: 20 },
      { header: 'Subcategory', key: 'sub', width: 20 },
      { header: `Total (${currency})`, key: 'total', width: 15, money: true },
      { header: 'Transactions', key: 'count', width: 13 },
    ]);
    for (const row of [...summary.byCategory].sort((a, b) => a.kind.localeCompare(b.kind) || b.total - a.total)) {
      const c = category(row.categoryId);
      const parent = c?.parentId ? category(c.parentId) : undefined;
      cats.addRow({ kind: KIND_LABEL[row.kind], category: parent?.name ?? c?.name ?? 'Not sorted', sub: parent ? c?.name : '', total: row.total, count: row.count });
    }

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
