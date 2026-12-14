"use client";

import { Icon } from "@/components/icons";
import { Empty, Tile } from "@/components/ui";
import { relativeDay } from "@/lib/dates";
import { categoryLabel, debtEntryLabel, moneyIcon, sum, topOf, useDebts, type FinanceSetup, type Transaction } from "./api";

/** One transaction as a row: what, where from, and the amount (green for money in, plain for money out). */
export function TransactionRow({ t, setup, format, onOpen }: { t: Transaction; setup: FinanceSetup; format: (n: number) => string; onOpen: (t: Transaction) => void }) {
  const { data: debts = [] } = useDebts();
  const debt = t.debtId ? debts.find((d) => d.id === t.debtId) : undefined;
  const account = setup.accounts.find((a) => a.id === t.accountId);
  const to = setup.accounts.find((a) => a.id === t.toAccountId);
  const top = topOf(setup.categories, t.categoryId);
  const title =
    t.kind === "transfer"
      ? `${account?.name ?? "?"} → ${to?.name ?? "?"}`
      : t.kind === "debt"
        ? (debt?.name ?? "Debt")
        : t.kind === "adjustment"
          ? "Balance check"
          : t.payee || categoryLabel(setup.categories, t.categoryId);
  const sub = [
    t.kind === "transfer" ? "Transfer" : t.kind === "adjustment" ? "Correction" : t.debtId ? debtEntryLabel(debt, t) : t.payee ? categoryLabel(setup.categories, t.categoryId) : null,
    t.kind !== "transfer" ? account?.name : null,
    ...t.tags.map((x) => `#${x}`),
    t.note,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="border-t border-line first:border-t-0">
      <button type="button" onClick={() => onOpen(t)} className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left">
        <Tile
          icon={t.kind === "transfer" ? "swap" : t.kind === "debt" ? "bank" : t.kind === "adjustment" ? "check" : moneyIcon(top?.icon ?? "tag")}
          seed={top?.name ?? debt?.name ?? t.kind}
          color={top?.color || undefined}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          {sub && <span className="block truncate text-[13px] text-muted">{sub}</span>}
        </span>
        <span
          className={`flex-none font-semibold tabular-nums ${t.kind === "income" ? "text-good" : t.kind === "transfer" || t.kind === "debt" || t.kind === "adjustment" ? "text-muted" : "text-ink"}`}
        >
          {t.kind === "income" || ((t.kind === "debt" || t.kind === "adjustment") && t.direction === "in")
            ? "+"
            : t.kind === "expense" || ((t.kind === "debt" || t.kind === "adjustment") && t.direction === "out")
              ? "−"
              : ""}
          {format(t.amount)}
        </span>
      </button>
    </li>
  );
}

/** Transactions grouped by day, newest first, with each day's spending. */
export function TransactionList({
  items,
  setup,
  format,
  onOpen,
  empty = "Nothing here yet.",
}: {
  items: Transaction[];
  setup: FinanceSetup;
  format: (n: number) => string;
  onOpen: (t: Transaction) => void;
  empty?: string;
}) {
  if (!items.length) return <Empty>{empty}</Empty>;
  const days = [...new Set(items.map((t) => t.date))];
  return (
    <div className="flex flex-col gap-3">
      {days.map((day) => {
        const list = items.filter((t) => t.date === day);
        const spent = sum(list.filter((t) => t.kind === "expense").map((t) => t.amount));
        return (
          <div key={day}>
            <div className="flex items-baseline justify-between border-b border-line pb-1 text-[12px] font-semibold uppercase tracking-wide text-muted">
              <span>{relativeDay(day)}</span>
              {spent > 0 && <span className="tabular-nums">Spent {format(spent)}</span>}
            </div>
            <ul className="flex flex-col">
              {list.map((t) => (
                <TransactionRow key={t.id} t={t} setup={setup} format={format} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Prev and next arrows around a month's name. */
export function PeriodNav({ label, onPrev, onNext, nextDisabled, unit = "month" }: { label: string; onPrev: () => void; onNext: () => void; nextDisabled: boolean; unit?: "month" | "year" }) {
  const btn = "inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-xl border border-line bg-surface disabled:cursor-default disabled:opacity-40";
  return (
    <div className="flex items-center gap-3">
      <button type="button" className={btn} onClick={onPrev} aria-label={`Earlier ${unit}`}>
        <Icon name="left" />
      </button>
      <b className="flex-1 text-center">{label}</b>
      <button type="button" className={btn} onClick={onNext} disabled={nextDisabled} aria-label={`Later ${unit}`}>
        <Icon name="right" />
      </button>
    </div>
  );
}
