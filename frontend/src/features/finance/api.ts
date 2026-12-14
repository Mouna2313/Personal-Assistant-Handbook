"use client";

import { useQuery } from "@tanstack/react-query";
import type { IconName } from "@/components/icons";
import { api, uploadTo } from "@/lib/api";
import { addDays, formatDay, fromDay, toDay } from "@/lib/dates";
import { useAction, useLoad } from "@/lib/query";
import { dueDatesIn } from "./readers";

export { dueDateIn, dueDatesIn, parseBankMessage, parseDate, parseSignedAmount } from "./readers";

/**
 * "debt" is money moving against a loan or money lent, added from Debts. "adjustment" comes from a balance check.
 * Neither is added from the transaction form, and neither is income or spending.
 */
export type TransactionKind = "expense" | "income" | "transfer" | "debt" | "adjustment";
/** The kinds the transaction form adds and changes. */
export type FormKind = "expense" | "income" | "transfer";
export type CategoryKind = "expense" | "income";

export interface FinanceSettings {
  currency: string;
  locale: string;
  monthStartDay: number;
}

export interface AccountType {
  id: string;
  name: string;
  icon: string;
  /** Whether its accounts count as money available to spend. */
  available: boolean;
  /** A credit card: a balance below zero is money owed on the card. */
  credit: boolean;
}

export interface Account {
  id: string;
  name: string;
  typeId: string;
  openingBalance: number;
  color: string;
  archivedOn: string | null;
  balance: number;
  /** A savings goal: the amount to reach, what it is for, and by when. */
  goalAmount: number | null;
  goalName: string;
  goalDate: string | null;
}

export interface Category {
  id: string;
  kind: CategoryKind;
  name: string;
  parentId: string | null;
  icon: string;
  color: string;
  archivedOn: string | null;
}

export interface Budget {
  /** null is the limit on all spending. */
  categoryId: string | null;
  amount: number;
}

export interface FinanceSetup {
  settings: FinanceSettings;
  accountTypes: AccountType[];
  accounts: Account[];
  categories: Category[];
  budgets: Budget[];
}

export interface Transaction {
  id: string;
  date: string;
  kind: TransactionKind;
  amount: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  payee: string;
  note: string;
  tags: string[];
  debtId: string | null;
  /** The repeating bill this paid, if it was recorded as one. */
  billId: string | null;
  /** For a "debt" or "adjustment" row: "in" when money came into the account, "out" when it left. */
  direction: "in" | "out" | null;
  deletedAt: string | null;
}

export type TransactionInput = Omit<Transaction, "id" | "deletedAt" | "debtId" | "billId" | "direction" | "kind"> & {
  kind: FormKind;
  /** Only when adding spending: part of it was for this person, who owes it back. */
  splitName?: string;
  splitAmount?: number;
  /** Only when adding income: someone paying back what they owe, which repays that debt. */
  repaysDebtId?: string;
};

export interface Summary {
  from: string;
  to: string;
  income: number;
  expense: number;
  /** Money that moved for debts in the range: loan principal repaid, more borrowed, money lent and paid back to you. */
  debts?: { repaid: number; borrowed: number; lent: number; paidBack: number; interest?: { categoryId: string | null; total: number }[] };
  byCategory: { kind: CategoryKind; categoryId: string | null; total: number; count: number }[];
  byDay: { kind: CategoryKind; date: string; total: number }[];
}

/**
 * What was left after everything that went out, not only spending: loan principal repaid and money lent leave the
 * accounts too, while money borrowed or paid back to you comes in.
 */
export function leftOver(summary: Summary | undefined) {
  if (!summary) return { left: 0, repaid: 0, lentNet: 0 };
  const d = summary.debts ?? { repaid: 0, borrowed: 0, lent: 0, paidBack: 0 };
  return { left: sum([summary.income, -summary.expense, -d.repaid, d.borrowed, -d.lent, d.paidBack]), repaid: d.repaid, lentNet: sum([d.lent, -d.paidBack]) };
}

export interface HistoryEvent {
  action: "create" | "update" | "delete" | "restore";
  source: string;
  before: Partial<TransactionInput> | null;
  after: Partial<TransactionInput> | null;
  at: string;
}

export const KINDS: { value: FormKind; label: string }[] = [
  { value: "expense", label: "Spent" },
  { value: "income", label: "Received" },
  { value: "transfer", label: "Transfer" },
];

/** The pictures an account type or category can use. */
export const MONEY_ICONS: IconName[] = ["wallet", "bank", "cash", "card", "lock", "tag", "food", "travel", "home", "bolt", "bag", "pill", "heart", "book", "gym", "phone", "smile", "star", "gift", "leaf"];

export const moneyIcon = (name: string): IconName => ((MONEY_ICONS as string[]).includes(name) ? (name as IconName) : "tag");

/* ---------------- loading and saving ---------------- */

const SETUP = "finance-setup";
const TRANSACTIONS = "finance-transactions";
const SUMMARY = "finance-summary";
const DELETED = "finance-deleted";
const DEBTS = "finance-debts";
const DEBT_ENTRIES = "finance-debt-entries";
const BILLS = "finance-bills";
const PAYEES = "finance-payees";

/** Settings, account types, accounts with balances, categories and budgets. */
export const useFinance = () => useLoad<FinanceSetup>(SETUP, "/finance/setup");

/** Anything that changes money changes balances, lists and totals, so all of them are loaded again. */
const ALL = [SETUP, TRANSACTIONS, SUMMARY, DELETED, DEBTS, DEBT_ENTRIES, BILLS, PAYEES];

export interface TransactionFilter {
  from?: string;
  to?: string;
  accountId?: string;
  categoryId?: string;
  kind?: TransactionKind;
  tag?: string;
  q?: string;
}

const queryString = (filter: object) => {
  const params = new URLSearchParams(Object.entries(filter).filter(([, v]) => v !== undefined && v !== "") as [string, string][]);
  return params.size ? `?${params}` : "";
};

export function useTransactions(filter: TransactionFilter) {
  const path = `/finance/transactions${queryString(filter)}`;
  return useQuery<Transaction[]>({ queryKey: [TRANSACTIONS, path], queryFn: () => api<Transaction[]>(path) });
}

export const useDeletedTransactions = () => useLoad<Transaction[]>(DELETED, "/finance/transactions/deleted");

export function useSummary(from: string, to: string) {
  const path = `/finance/summary${queryString({ from, to })}`;
  return useQuery<Summary>({ queryKey: [SUMMARY, path], queryFn: () => api<Summary>(path) });
}

export function useHistory(id: string | null) {
  return useQuery<HistoryEvent[]>({ queryKey: ["finance-history", id], queryFn: () => api<HistoryEvent[]>(`/finance/transactions/${id}/history`), enabled: !!id });
}

export const useSaveTransaction = () =>
  useAction<{ id?: string } & TransactionInput, Transaction>(
    ({ id, ...body }) => (id ? api(`/finance/transactions/${id}`, { method: "PATCH", body }) : api("/finance/transactions", { method: "POST", body })),
    ALL,
  );

export const useRemoveTransaction = () => useAction<string, void>((id) => api(`/finance/transactions/${id}`, { method: "DELETE" }), ALL);

export const useRestoreTransaction = () => useAction<string, Transaction>((id) => api(`/finance/transactions/${id}/restore`, { method: "POST" }), ALL);

export const useSaveSettings = () => useAction<Partial<FinanceSettings>, FinanceSettings>((body) => api("/finance/settings", { method: "PATCH", body }), [SETUP]);

export const useSaveAccountType = () =>
  useAction<{ id?: string; name: string; icon: string; available: boolean; credit: boolean }, AccountType>(
    ({ id, ...body }) => (id ? api(`/finance/account-types/${id}`, { method: "PATCH", body }) : api("/finance/account-types", { method: "POST", body })),
    [SETUP],
  );

export const useRemoveAccountType = () => useAction<string, void>((id) => api(`/finance/account-types/${id}`, { method: "DELETE" }), [SETUP]);

export const useSaveAccount = () =>
  useAction<{ id?: string; name: string; typeId: string; openingBalance: number; color: string; goalAmount?: number | null; goalName?: string; goalDate?: string | null }, Account>(
    ({ id, ...body }) => (id ? api(`/finance/accounts/${id}`, { method: "PATCH", body }) : api("/finance/accounts", { method: "POST", body })),
    ALL,
  );

export const useRemoveAccount = () => useAction<string, void>((id) => api(`/finance/accounts/${id}`, { method: "DELETE" }), ALL);
export const useRestoreAccount = () => useAction<string, Account>((id) => api(`/finance/accounts/${id}/restore`, { method: "POST" }), ALL);

export const useSaveCategory = () =>
  useAction<{ id?: string; kind: CategoryKind; name: string; parentId: string | null; icon: string; color: string }, Category>(
    ({ id, ...body }) => (id ? api(`/finance/categories/${id}`, { method: "PATCH", body }) : api("/finance/categories", { method: "POST", body })),
    [SETUP],
  );

export const useRemoveCategory = () => useAction<string, void>((id) => api(`/finance/categories/${id}`, { method: "DELETE" }), [SETUP]);
export const useRestoreCategory = () => useAction<string, Category>((id) => api(`/finance/categories/${id}/restore`, { method: "POST" }), [SETUP]);

/** `categoryId` null sets the limit on all spending. */
export const useSetBudget = () =>
  useAction<{ categoryId: string | null; amount: number | null }, unknown>(
    ({ categoryId, amount }) =>
      amount === null
        ? api(`/finance/budgets/${categoryId ?? "overall"}`, { method: "DELETE" })
        : api(`/finance/budgets/${categoryId ?? "overall"}`, { method: "PUT", body: { amount } }),
    [SETUP],
  );

/* ---------------- money in words ---------------- */

/** Formats an amount in the person's own currency and number style, such as ₹1,50,000. */
export function moneyFormatter(settings: FinanceSettings | undefined) {
  const currency = settings?.currency ?? "INR";
  const locale = settings?.locale ?? "en-IN";
  let full: Intl.NumberFormat;
  try {
    full = new Intl.NumberFormat(locale, { style: "currency", currency });
  } catch {
    full = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
  }
  const whole = new Intl.NumberFormat(full.resolvedOptions().locale, { style: "currency", currency: full.resolvedOptions().currency, maximumFractionDigits: 0 });
  /** Shows paise only when there are some, so most amounts stay short. */
  return (amount: number) => (Number.isInteger(amount) ? whole : full).format(amount);
}

/** Sums amounts in whole paise (or cents), so totals never pick up rounding errors. */
export const sum = (amounts: number[]) => amounts.reduce((total, a) => total + Math.round(a * 100), 0) / 100;

/** Reads an amount typed by the person: "1,500" or "1500.5". null when it is not a positive amount. */
export function parseAmount(text: string): number | null {
  const n = Number(text.replace(/[,\s]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

/* ---------------- months ---------------- */

export interface Period {
  from: string;
  to: string;
  label: string;
  /** A short name for chart axes, such as "Dec" or "25 Nov". */
  short: string;
}

/** `monthStartDay` 0 means months start on salary day: the last working day of the month. */
export const SALARY_DAY = 0;

/** The last Monday to Friday of a month (0-based month; any overflow rolls into the year). */
export function lastWorkingDay(year: number, month: number) {
  const d = new Date(year, month + 1, 0);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
  return d;
}

/**
 * The month a date falls in. A month starts on the person's chosen day, so with day 25
 * the "December" month runs from 25 November to 24 December. With salary day, it runs from
 * one payday to the day before the next, and is named after the month the salary is for:
 * paid on Mon 30 November, "December" runs from 30 November to 30 December.
 */
export function periodOf(date: string, startDay: number): Period {
  const d = fromDay(date);
  if (startDay === SALARY_DAY) {
    let pay = lastWorkingDay(d.getFullYear(), d.getMonth() - 1);
    let next = lastWorkingDay(d.getFullYear(), d.getMonth());
    if (d >= next) [pay, next] = [next, lastWorkingDay(d.getFullYear(), d.getMonth() + 1)];
    const from = toDay(pay);
    const to = addDays(toDay(next), -1);
    const named = new Date(next.getFullYear(), next.getMonth(), 1);
    return {
      from,
      to,
      label: `${named.toLocaleDateString("en-GB", { month: "long", year: "numeric" })} · ${formatDay(from, { day: "numeric", month: "short" })} to ${formatDay(to, { day: "numeric", month: "short" })}`,
      short: named.toLocaleDateString("en-GB", { month: "short" }),
    };
  }
  let start = new Date(d.getFullYear(), d.getMonth(), startDay);
  if (d.getDate() < startDay) start = new Date(d.getFullYear(), d.getMonth() - 1, startDay);
  const from = toDay(start);
  const to = addDays(toDay(new Date(start.getFullYear(), start.getMonth() + 1, startDay)), -1);
  const label =
    startDay === 1
      ? fromDay(from).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
      : `${formatDay(from, { day: "numeric", month: "short" })} to ${formatDay(to, { day: "numeric", month: "short", year: "numeric" })}`;
  return { from, to, label, short: startDay === 1 ? fromDay(from).toLocaleDateString("en-GB", { month: "short" }) : formatDay(from, { day: "numeric", month: "short" }) };
}

export const shiftPeriod = (period: Pick<Period, "from" | "to">, by: number, startDay: number) => periodOf(by < 0 ? addDays(period.from, -1) : addDays(period.to, 1), startDay);

/* ---------------- categories ---------------- */

/** The main category a category rolls up into: itself, or its parent for a subcategory. */
export const topOf = (categories: Category[], id: string | null) => {
  const c = categories.find((x) => x.id === id);
  return c?.parentId ? categories.find((x) => x.id === c.parentId) : c;
};

/** "Food › Eating out", or just "Food". */
export function categoryLabel(categories: Category[], id: string | null) {
  const c = categories.find((x) => x.id === id);
  if (!c) return "Not sorted";
  const parent = c.parentId ? categories.find((x) => x.id === c.parentId) : undefined;
  return parent ? `${parent.name} › ${c.name}` : c.name;
}

/** Main categories of one kind, each with its subcategories, in the person's order. Archived ones only with `archived`. */
export function categoryTree(categories: Category[], kind: CategoryKind, archived = false) {
  const keep = (c: Category) => c.kind === kind && (archived || !c.archivedOn);
  return categories.filter((c) => keep(c) && !c.parentId).map((parent) => ({ parent, children: categories.filter((c) => keep(c) && c.parentId === parent.id) }));
}

/** Spending (or income) per main category in a summary, largest first. */
export function totalsByTop(summary: Summary | undefined, categories: Category[], kind: CategoryKind) {
  const totals = new Map<string, { category: Category | undefined; total: number }>();
  for (const row of summary?.byCategory ?? []) {
    if (row.kind !== kind) continue;
    const top = topOf(categories, row.categoryId);
    const key = top?.id ?? "none";
    const entry = totals.get(key) ?? { category: top, total: 0 };
    entry.total = sum([entry.total, row.total]);
    totals.set(key, entry);
  }
  return [...totals.values()].sort((a, b) => b.total - a.total);
}

/**
 * Spending per main category with loans as one line: the interest paid on loans comes out of its category and goes,
 * with the principal repaid, into "Loans & EMIs". The shares are of everything paid out, spending and principal.
 */
export function paidOutByTop(summary: Summary | undefined, categories: Category[]) {
  const rows: { category: Category | undefined; total: number; loans?: boolean }[] = totalsByTop(summary, categories, "expense");
  const interest = summary?.debts?.interest ?? [];
  for (const row of interest) {
    const top = topOf(categories, row.categoryId);
    const entry = rows.find((r) => (r.category?.id ?? null) === (top?.id ?? null));
    if (entry) entry.total = sum([entry.total, -row.total]);
  }
  const loans = sum([summary?.debts?.repaid ?? 0, ...interest.map((r) => r.total)]);
  const list = rows.filter((r) => r.total > 0.005);
  if (loans > 0) list.push({ category: undefined, total: loans, loans: true });
  return { rows: list.sort((a, b) => b.total - a.total), base: sum([summary?.expense ?? 0, summary?.debts?.repaid ?? 0]) };
}

/** Spent against a budget: the category with its subcategories, or everything for the overall budget. */
export function spentAgainst(summary: Summary | undefined, categories: Category[], categoryId: string | null) {
  if (!summary) return 0;
  if (categoryId === null) return summary.expense;
  return sum(summary.byCategory.filter((r) => r.kind === "expense" && (r.categoryId === categoryId || topOf(categories, r.categoryId)?.id === categoryId)).map((r) => r.total));
}

/* ---------------- debts ---------------- */

export type DebtDirection = "owe" | "owed";

export interface Debt {
  id: string;
  direction: DebtDirection;
  name: string;
  counterparty: string;
  openingAmount: number;
  /** The full amount first borrowed or lent, for one that began before it was added here. */
  originalAmount: number | null;
  /** Percent a year. */
  interestRate: number | null;
  emiAmount: number | null;
  emiDay: number | null;
  tenureMonths: number | null;
  startDate: string;
  note: string;
  closedOn: string | null;
  /** The debt this is one item of, such as one piece of jewellery in a pledge. */
  parentId: string | null;
  /** When it must be repaid by, such as the date a pledged item has to be taken back. */
  dueDate: string | null;
  /** Borrowed or lent in all: the full amount first borrowed (or the opening amount) plus anything added since. */
  principal: number;
  /** Repaid since it was added here. */
  repaid: number;
  /** Repaid before it was added here: the full amount first borrowed less the opening amount. */
  repaidBefore: number;
  interestPaid: number;
  outstanding: number;
  lastEntry: string | null;
}

export type DebtInput = Omit<Debt, "id" | "closedOn" | "principal" | "repaid" | "repaidBefore" | "interestPaid" | "outstanding" | "lastEntry"> & {
  startAccountId?: string;
  startAmount?: number;
};

export interface DebtEntryInput {
  debtId: string;
  /** "pay" repays it; "more" borrows or lends more. */
  type: "pay" | "more";
  date: string;
  accountId: string;
  amount: number;
  interest?: number;
  interestCategoryId?: string;
  note?: string;
}

export const useDebts = () => useLoad<Debt[]>(DEBTS, "/finance/debts");

export function useDebtEntries(id: string | null) {
  return useQuery<Transaction[]>({ queryKey: [DEBT_ENTRIES, id], queryFn: () => api<Transaction[]>(`/finance/debts/${id}/entries`), enabled: !!id });
}

export const useSaveDebt = () =>
  useAction<{ id?: string } & DebtInput, Debt>(({ id, ...body }) => (id ? api(`/finance/debts/${id}`, { method: "PATCH", body }) : api("/finance/debts", { method: "POST", body })), ALL);

export const useRemoveDebt = () => useAction<string, void>((id) => api(`/finance/debts/${id}`, { method: "DELETE" }), ALL);

export const useCloseDebt = () => useAction<{ id: string; closed: boolean }, Debt>(({ id, closed }) => api(`/finance/debts/${id}/closed`, { method: "PUT", body: { closed } }), ALL);

export const useAddDebtEntry = () => useAction<DebtEntryInput, Transaction[]>(({ debtId, ...body }) => api(`/finance/debts/${debtId}/entries`, { method: "POST", body }), ALL);

/** The usual monthly instalment for a loan: principal, yearly rate in percent, number of months. */
export function emiFor(principal: number, ratePercent: number, months: number) {
  const r = ratePercent / 12 / 100;
  if (!months) return 0;
  if (!r) return Math.round((principal / months) * 100) / 100;
  const f = Math.pow(1 + r, months);
  return Math.round(((principal * r * f) / (f - 1)) * 100) / 100;
}

/**
 * How one instalment splits into interest and principal: a month's interest on what is left, and the rest
 * off the principal. A suggestion; the lender's statement is what counts.
 */
export function splitInstalment(outstanding: number, ratePercent: number | null, instalment: number) {
  const interest = ratePercent ? Math.min(instalment, Math.round(outstanding * (ratePercent / 12 / 100) * 100) / 100) : 0;
  return { interest, principal: Math.min(outstanding, Math.round((instalment - interest) * 100) / 100) };
}

/** Roughly how many instalments are left, or null when they would never pay it off. */
export function instalmentsLeft(outstanding: number, ratePercent: number | null, instalment: number) {
  if (outstanding <= 0) return 0;
  const r = (ratePercent ?? 0) / 12 / 100;
  if (!r) return Math.ceil(outstanding / instalment);
  if (instalment <= outstanding * r) return null;
  return Math.ceil(-Math.log(1 - (r * outstanding) / instalment) / Math.log(1 + r));
}

/**
 * How a loan plays out from here if the instalment stays the same: how many are left, the interest still to come,
 * everything still to pay, and roughly when the last one falls. Null when the instalment never covers the interest.
 */
export function payoffPlan(outstanding: number, ratePercent: number | null, instalment: number, firstDue: string) {
  if (outstanding <= 0) return { count: 0, interest: 0, total: 0, last: null as string | null };
  const r = (ratePercent ?? 0) / 12 / 100;
  if (instalment <= outstanding * r) return null;
  let left = outstanding;
  let interest = 0;
  let count = 0;
  let lastPayment = 0;
  while (left > 0.005 && count < 1200) {
    const due = Math.round(left * r * 100) / 100;
    interest += due;
    lastPayment = Math.min(instalment, left + due);
    left = Math.round((left + due - lastPayment) * 100) / 100;
    count += 1;
  }
  // A last payment of a few rupees is rounding against the lender's own figures: it goes with the one before.
  if (count > 1 && lastPayment < instalment * 0.05) count -= 1;
  const last = fromDay(firstDue);
  last.setMonth(last.getMonth() + count - 1);
  return { count, interest: Math.round(interest * 100) / 100, total: Math.round((outstanding + interest) * 100) / 100, last: toDay(last) };
}

/**
 * Interest building up on a loan with a rate but no instalment, such as a pledge at a pawn store: simple interest on
 * what is left, from the start date to `on`. Null when it has no rate, has an instalment, or nothing is left.
 */
export function interestSoFar(debt: Debt, on: string) {
  if (debt.direction !== "owe" || debt.emiAmount || !debt.interestRate || debt.outstanding <= 0 || debt.closedOn) return null;
  const days = Math.max(0, Math.round((fromDay(on).getTime() - fromDay(debt.startDate).getTime()) / 86400000));
  const yearly = (debt.outstanding * debt.interestRate) / 100;
  const soFar = Math.round(((yearly * days) / 365) * 100) / 100;
  return { soFar, perMonth: Math.round((yearly / 12) * 100) / 100, clearToday: Math.round((debt.outstanding + soFar) * 100) / 100 };
}

/** When the next instalment falls: by its due day, or else a month after the last payment. */
export function firstDueFor(debt: Debt, from: string) {
  if (debt.emiDay) return nextDue(debt.emiDay, from);
  const d = fromDay(debt.lastEntry ?? from);
  d.setMonth(d.getMonth() + 1);
  return toDay(d) < from ? from : toDay(d);
}

/** The next date an instalment falls due, on or after `from`. */
export function nextDue(emiDay: number, from: string) {
  const d = fromDay(from);
  const due = new Date(d.getFullYear(), d.getMonth(), emiDay);
  if (due < new Date(d.getFullYear(), d.getMonth(), d.getDate())) due.setMonth(due.getMonth() + 1);
  return toDay(due);
}

/** How much the person owes, and is owed, across open debts. */
export function debtTotals(debts: Debt[]) {
  const open = debts.filter((d) => !d.closedOn);
  return {
    owe: sum(open.filter((d) => d.direction === "owe").map((d) => d.outstanding)),
    owed: sum(open.filter((d) => d.direction === "owed").map((d) => d.outstanding)),
  };
}

/** What a debt row did, in words: "Repaid", "Borrowed", "Lent" or "Repaid to you". */
export function debtEntryLabel(debt: Debt | undefined, t: Transaction) {
  if (t.kind !== "debt") return debt?.direction === "owed" ? "Interest received" : "Interest paid";
  if (debt?.direction === "owed") return t.direction === "out" ? "Lent" : "Repaid to you";
  return t.direction === "in" ? "Borrowed" : "Repaid";
}

/* ---------------- bills and EMIs ---------------- */

export interface Bill {
  id: string;
  name: string;
  amount: number;
  /** 1 to 31; in a shorter month it falls on the last day. */
  dueDay: number;
  /** For a bill that repeats every so many days instead of monthly (7 for weekly), from startDate. */
  everyDays: number | null;
  startDate: string | null;
  accountId: string | null;
  categoryId: string | null;
  /** When it is a debt's instalment, paying it repays the debt. */
  debtId: string | null;
  note: string;
  active: boolean;
  /** The latest day it was paid in the dates asked about, and how much was paid in all then. */
  paidOn: string | null;
  paidAmount: number;
}

export type BillInput = Pick<Bill, "name" | "amount" | "dueDay" | "everyDays" | "startDate" | "accountId" | "categoryId" | "debtId" | "note" | "active">;

/**
 * Where a bill stands between two dates (a month): each day it falls due, what that adds up to, what has been paid,
 * what is left, and the next day still to pay. Part payments count: a ₹1,280 bill with ₹500 paid has ₹780 left.
 */
export function billStatus(bill: Bill, from: string, to: string) {
  const dates = dueDatesIn(bill, from, to);
  const owed = sum(dates.map(() => bill.amount));
  const left = Math.max(0, sum([owed, -bill.paidAmount]));
  // Whole payments cover the first due days in turn; the next one not covered is the next due.
  const covered = bill.amount ? Math.floor((bill.paidAmount + 0.005) / bill.amount) : 0;
  const next = left > 0 ? (dates[Math.min(covered, dates.length - 1)] ?? null) : null;
  return { dates, owed, paid: bill.paidAmount, left, next, done: dates.length > 0 && left === 0 };
}

export function useBills(from: string, to: string) {
  const path = `/finance/bills?from=${from}&to=${to}`;
  return useQuery<Bill[]>({ queryKey: [BILLS, path], queryFn: () => api<Bill[]>(path) });
}

export const useSaveBill = () =>
  useAction<{ id?: string } & BillInput, Bill>(({ id, ...body }) => (id ? api(`/finance/bills/${id}`, { method: "PATCH", body }) : api("/finance/bills", { method: "POST", body })), [BILLS]);

export const useRemoveBill = () => useAction<string, { stopped: boolean }>((id) => api(`/finance/bills/${id}`, { method: "DELETE" }), [BILLS]);

export const usePayBill = () =>
  useAction<{ id: string; date: string; accountId: string; amount: number; interest?: number; interestCategoryId?: string }, Transaction[]>(
    ({ id, ...body }) => api(`/finance/bills/${id}/pay`, { method: "POST", body }),
    ALL,
  );

/**
 * What can be spent safely until the next payday: money available now, less the bills still to pay this month,
 * and that spread over the days left.
 */
export function safeToSpend(available: number, bills: Bill[], period: { from: string; to: string }, todayDay: string) {
  const unpaid = bills.filter((b) => b.active && billStatus(b, period.from, period.to).left > 0);
  const due = sum(unpaid.map((b) => billStatus(b, period.from, period.to).left));
  const safe = sum([available, -due]);
  const daysLeft = Math.max(1, Math.round((fromDay(period.to).getTime() - fromDay(todayDay).getTime()) / 86400000) + 1);
  return { unpaid, due, safe, daysLeft, perDay: Math.max(0, Math.floor(safe / daysLeft)) };
}

/* ---------------- balance check, payees and import ---------------- */

export const useCheckBalance = () =>
  useAction<{ id: string; balance: number; date: string }, { difference: number; transaction: Transaction | null }>(
    ({ id, ...body }) => api(`/finance/accounts/${id}/check`, { method: "POST", body }),
    ALL,
  );

export interface Payee {
  payee: string;
  kind: string;
  categoryId: string | null;
  accountId: string;
  count: number;
  last: string;
  /** The amounts used most, most used first. */
  amounts: number[];
}

export const usePayees = () => useLoad<Payee[]>(PAYEES, "/finance/payees");

export interface SpreadsheetRead {
  sheets: { name: string; rows: string[][] }[];
}

export const readSpreadsheet = (file: File) => uploadTo<SpreadsheetRead>("/finance/import/read", file, file.name);

export interface ImportRow {
  date: string;
  kind: CategoryKind;
  amount: number;
  payee?: string;
  category?: string;
  account?: string;
  note?: string;
}

export interface ImportResult {
  created: number;
  skipped: number;
  newAccounts: string[];
  newCategories: string[];
}

/** Sends rows in batches small enough for the server, adding up what each batch did. */
export const useImportRows = () =>
  useAction<{ rows: ImportRow[]; defaultAccountId?: string }, ImportResult>(async ({ rows, defaultAccountId }) => {
    const total: ImportResult = { created: 0, skipped: 0, newAccounts: [], newCategories: [] };
    for (let i = 0; i < rows.length; i += 500) {
      const r = await api<ImportResult>("/finance/import", { method: "POST", body: { rows: rows.slice(i, i + 500), defaultAccountId } });
      total.created += r.created;
      total.skipped += r.skipped;
      total.newAccounts.push(...r.newAccounts);
      total.newCategories.push(...r.newCategories);
    }
    return total;
  }, ALL);
