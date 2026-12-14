"use client";

import { useQuery } from "@tanstack/react-query";
import type { IconName } from "@/components/icons";
import { api } from "@/lib/api";
import { addDays, formatDay, fromDay, toDay } from "@/lib/dates";
import { useAction, useLoad } from "@/lib/query";

export type TransactionKind = "expense" | "income" | "transfer";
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
}

export interface Account {
  id: string;
  name: string;
  typeId: string;
  openingBalance: number;
  color: string;
  archivedOn: string | null;
  balance: number;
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
  deletedAt: string | null;
}

export type TransactionInput = Omit<Transaction, "id" | "deletedAt">;

export interface Summary {
  from: string;
  to: string;
  income: number;
  expense: number;
  byCategory: { kind: CategoryKind; categoryId: string | null; total: number; count: number }[];
  byDay: { kind: CategoryKind; date: string; total: number }[];
}

export interface HistoryEvent {
  action: "create" | "update" | "delete" | "restore";
  source: string;
  before: Partial<TransactionInput> | null;
  after: Partial<TransactionInput> | null;
  at: string;
}

export const KINDS: { value: TransactionKind; label: string }[] = [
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

/** Settings, account types, accounts with balances, categories and budgets. */
export const useFinance = () => useLoad<FinanceSetup>(SETUP, "/finance/setup");

/** Anything that changes money changes balances, lists and totals, so all of them are loaded again. */
const ALL = [SETUP, TRANSACTIONS, SUMMARY, DELETED];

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
  useAction<{ id?: string; name: string; icon: string; available: boolean }, AccountType>(
    ({ id, ...body }) => (id ? api(`/finance/account-types/${id}`, { method: "PATCH", body }) : api("/finance/account-types", { method: "POST", body })),
    [SETUP],
  );

export const useRemoveAccountType = () => useAction<string, void>((id) => api(`/finance/account-types/${id}`, { method: "DELETE" }), [SETUP]);

export const useSaveAccount = () =>
  useAction<{ id?: string; name: string; typeId: string; openingBalance: number; color: string }, Account>(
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
}

/**
 * The month a date falls in. A month starts on the person's chosen day, so with day 25
 * the "December" month runs from 25 November to 24 December.
 */
export function periodOf(date: string, startDay: number): Period {
  const d = fromDay(date);
  let start = new Date(d.getFullYear(), d.getMonth(), startDay);
  if (d.getDate() < startDay) start = new Date(d.getFullYear(), d.getMonth() - 1, startDay);
  const from = toDay(start);
  const to = addDays(toDay(new Date(start.getFullYear(), start.getMonth() + 1, startDay)), -1);
  const label =
    startDay === 1
      ? fromDay(from).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
      : `${formatDay(from, { day: "numeric", month: "short" })} to ${formatDay(to, { day: "numeric", month: "short", year: "numeric" })}`;
  return { from, to, label };
}

export const shiftPeriod = (period: Period, by: number, startDay: number) => periodOf(by < 0 ? addDays(period.from, -1) : addDays(period.to, 1), startDay);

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

/** Spent against a budget: the category with its subcategories, or everything for the overall budget. */
export function spentAgainst(summary: Summary | undefined, categories: Category[], categoryId: string | null) {
  if (!summary) return 0;
  if (categoryId === null) return summary.expense;
  return sum(summary.byCategory.filter((r) => r.kind === "expense" && (r.categoryId === categoryId || topOf(categories, r.categoryId)?.id === categoryId)).map((r) => r.total));
}
