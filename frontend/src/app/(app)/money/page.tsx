"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Bar, Button, Card, Empty, Stat, Tile } from "@/components/ui";
import { Hero } from "@/components/ui/hero";
import {
  debtTotals,
  moneyFormatter,
  moneyIcon,
  spentAgainst,
  leftOver,
  sum,
  totalsByTop,
  useDebts,
  useFinance,
  useSummary,
  useTransactions,
  type Transaction,
} from "@/features/finance/api";
import { SafeToSpendCard } from "@/features/finance/bills-card";
import { exportHref, RangePicker, RangeSummary, useDateRange } from "@/features/finance/range-picker";
import { TransactionList } from "@/features/finance/transaction-list";
import { TransactionSheet } from "@/features/finance/transaction-sheet";
import { formatDay } from "@/lib/dates";

export default function MoneyPage() {
  const { data: setup } = useFinance();
  const { data: debts = [] } = useDebts();
  const startDay = setup?.settings.monthStartDay ?? 1;
  const dates = useDateRange(startDay);
  const period = dates.range;
  const isMonth = period.mode === "month";
  const { data: summary } = useSummary(period.from, period.to);
  const { data: recent = [] } = useTransactions({ from: period.from, to: period.to });
  const [sheet, setSheet] = useState<Transaction | "new" | null>(null);

  const format = useMemo(() => moneyFormatter(setup?.settings), [setup?.settings]);
  const payees = useMemo(() => [...new Set(recent.map((t) => t.payee).filter(Boolean))], [recent]);

  if (!setup) return <p className="p-6 text-center text-muted">Loading your money…</p>;

  const accounts = setup.accounts.filter((a) => !a.archivedOn);
  const availableTypes = new Set(setup.accountTypes.filter((t) => t.available).map((t) => t.id));
  const available = sum(accounts.filter((a) => availableTypes.has(a.typeId)).map((a) => a.balance));
  const total = sum(accounts.map((a) => a.balance));
  const income = summary?.income ?? 0;
  const expense = summary?.expense ?? 0;
  const { left: saved, repaid, lentNet } = leftOver(summary);
  const overall = setup.budgets.find((b) => b.categoryId === null);
  const spending = totalsByTop(summary, setup.categories, "expense");
  const isCurrent = dates.isCurrent;
  const owing = debtTotals(debts);
  const openDebts = debts.filter((d) => !d.closedOn);
  const creditTypes = new Set(setup.accountTypes.filter((t) => t.credit).map((t) => t.id));
  // A card's balance below zero is what is owed on it.
  const onCards = sum(accounts.filter((a) => creditTypes.has(a.typeId) && a.balance < 0).map((a) => -a.balance));
  const goals = accounts.filter((a) => a.goalAmount && a.goalAmount > 0);

  return (
    <>
      <Hero scene="money" title={accounts.length ? `${format(available)} available` : "Money"}>
        {accounts.length ? (
          <>
            <p>
              {total !== available ? `${format(total)} across all accounts. ` : ""}
              {isCurrent && isMonth ? "This month" : period.label}: {format(expense)} spent, {format(income)} received.
            </p>
            {overall && isMonth && (
              <p>
                {expense > overall.amount ? `${format(sum([expense, -overall.amount]))} over your budget.` : `${format(sum([overall.amount, -expense]))} left in your budget.`}
              </p>
            )}
          </>
        ) : (
          <p>Add your accounts, such as your bank account and the cash in your purse, to start.</p>
        )}
      </Hero>

      {accounts.length === 0 ? (
        <Card title="Get started" icon="wallet">
          <p className="text-[14px] text-muted">
            Your categories are ready to use, and you can change them any time. Add the accounts your money is in, with what each holds today.
          </p>
          <Link href="/money/setup" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">
            Set up accounts
          </Link>
        </Card>
      ) : (
        <>
          <Button variant="primary" block onClick={() => setSheet("new")}>
            <Icon name="plus" className="size-[18px]" />
            Add a transaction
          </Button>

          <SafeToSpendCard setup={setup} format={format} />

          <RangePicker state={dates} />

          <div className="grid grid-cols-3 gap-2.5">
            <Stat value={format(income)} label="Received" />
            <Stat value={format(expense)} label="Spent" />
            <Stat value={`${saved < 0 ? "−" : ""}${format(Math.abs(saved))}`} label={saved < 0 ? "Short" : "Left over"} accent />
          </div>
          {(repaid > 0 || lentNet !== 0) && (
            <p className="text-center text-[13px] text-muted">
              Left over is after {[repaid > 0 && `${format(repaid)} paid off loans`, lentNet > 0 && `${format(lentNet)} lent`, lentNet < 0 && `${format(-lentNet)} paid back to you`].filter(Boolean).join(" and ")}. Those are not spending, so they are not in Spent.
            </p>
          )}
          <RangeSummary range={period} summary={summary} startDay={startDay} format={format} />
          <a href={exportHref(period)} download className="flex items-center justify-center gap-2 text-[14px] font-semibold text-accent">
            <Icon name="down" className="size-[18px]" />
            Download {period.mode === "all" ? "everything" : period.label} to Excel
          </a>

          <Card title="Accounts" icon="wallet" aside={<Link href="/money/setup" className="font-semibold text-accent">Change</Link>}>
            <ul className="flex flex-col">
              {setup.accountTypes.map((type) => {
                const list = accounts.filter((a) => a.typeId === type.id);
                return list.map((a) => (
                  <li key={a.id} className="border-t border-line first:border-t-0">
                    <Link href={`/money/transactions?account=${a.id}`} className="flex items-center gap-3 py-2.5">
                      <Tile icon={moneyIcon(type.icon)} seed={a.name} color={a.color || undefined} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{a.name}</span>
                        <span className="block text-[13px] text-muted">
                          {type.name}
                          {type.credit ? (a.balance < 0 ? " · owed on the card" : "") : !type.available && " · not counted as available"}
                        </span>
                      </span>
                      <span className={`flex-none font-semibold tabular-nums ${a.balance < 0 ? "text-bad" : ""}`}>{format(a.balance)}</span>
                    </Link>
                  </li>
                ));
              })}
            </ul>
          </Card>

          {goals.length > 0 && (
            <Card title="Savings goals" icon="target">
              <ul className="flex flex-col gap-3">
                {goals.map((a) => {
                  const goal = a.goalAmount!;
                  const left = sum([goal, -Math.max(0, a.balance)]);
                  const months = a.goalDate ? Math.max(1, (Number(a.goalDate.slice(0, 4)) - new Date().getFullYear()) * 12 + Number(a.goalDate.slice(5, 7)) - (new Date().getMonth() + 1)) : null;
                  return (
                    <li key={a.id} className="flex flex-col gap-1.5">
                      <span className="flex items-baseline justify-between gap-2 text-[14px]">
                        <span className="font-semibold">{a.goalName || a.name}</span>
                        <span className="tabular-nums text-muted">
                          <b className="text-ink">{format(Math.max(0, a.balance))}</b> of {format(goal)}
                        </span>
                      </span>
                      <Bar value={Math.max(0, a.balance)} max={goal} />
                      <span className="text-[13px] text-muted">
                        {left <= 0
                          ? "Reached. Well done."
                          : `${format(left)} to go${a.goalName ? ` in ${a.name}` : ""}${months ? `: about ${format(Math.ceil(left / months))} a month to reach it by ${formatDay(a.goalDate!, { month: "short", year: "numeric" })}` : ""}.`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          <Card title="Debts" icon="bank" aside={<Link href="/money/debts" className="font-semibold text-accent">{openDebts.length ? "Open" : "Add"}</Link>}>
            {onCards > 0 && (
              <p className="flex justify-between gap-2 text-[14px]">
                <span>Owed on credit cards</span>
                <b className="tabular-nums text-bad">{format(onCards)}</b>
              </p>
            )}
            {openDebts.length === 0 ? (
              <Empty>No loans, EMIs or money lent. Debts are kept apart from your accounts, so they never count as available money.</Empty>
            ) : (
              <Link href="/money/debts" className="grid grid-cols-2 gap-2.5">
                <span className="flex flex-col rounded-xl bg-bg px-3 py-2.5">
                  <span className="text-[12px] font-semibold text-muted">You owe</span>
                  <b className="tabular-nums">{format(owing.owe)}</b>
                </span>
                <span className="flex flex-col rounded-xl bg-bg px-3 py-2.5">
                  <span className="text-[12px] font-semibold text-muted">Owed to you</span>
                  <b className="tabular-nums">{format(owing.owed)}</b>
                </span>
              </Link>
            )}
            {openDebts.length > 0 && (
              <p className="text-[13px] text-muted">
                What you have, less what you owe, plus what is owed to you: <b className="text-ink">{format(sum([total, -owing.owe, owing.owed]))}</b>
              </p>
            )}
          </Card>

          <Card title="Spending by category" icon="chart" aside={period.label}>
            {spending.length === 0 ? (
              <Empty>Nothing spent {isMonth ? "in this month" : "in these dates"} yet.</Empty>
            ) : (
              <ul className="flex flex-col gap-3">
                {spending.map(({ category, total: spent }) => {
                  const budget = isMonth ? setup.budgets.find((b) => b.categoryId === (category?.id ?? "__none")) : undefined;
                  const used = budget ? spentAgainst(summary, setup.categories, budget.categoryId) : spent;
                  return (
                    <li key={category?.id ?? "none"}>
                      <Link href={`/money/transactions?category=${category?.id ?? ""}&from=${period.from}&to=${period.to}`} className="flex flex-col gap-1.5">
                        <span className="flex items-baseline justify-between gap-2 text-[14px]">
                          <span className="font-semibold">{category?.name ?? "Not sorted"}</span>
                          <span className="tabular-nums text-muted">
                            <b className="text-ink">{format(spent)}</b>
                            {budget ? ` of ${format(budget.amount)}` : expense ? ` · ${Math.round((spent / expense) * 100)}%` : ""}
                          </span>
                        </span>
                        <Bar value={budget ? used : spent} max={budget ? budget.amount : expense} over={!!budget && used > budget.amount} />
                      </Link>
                    </li>
                  );
                })}
                {repaid > 0 && (
                  <li className="border-t border-line pt-3">
                    <Link href="/money/debts" className="flex items-baseline justify-between gap-2 text-[14px]">
                      <span>
                        <span className="font-semibold">Loan principal repaid</span>
                        <span className="block text-[13px] text-muted">Not spending: it brings down what you owe. The interest is in Loan & card interest above.</span>
                      </span>
                      <b className="tabular-nums">{format(repaid)}</b>
                    </Link>
                  </li>
                )}
                {repaid > 0 && (
                  <li className="flex items-baseline justify-between gap-2 text-[14px]">
                    <span className="text-muted">Paid out in all</span>
                    <b className="tabular-nums">{format(sum([expense, repaid]))}</b>
                  </li>
                )}
              </ul>
            )}
          </Card>

          <Card title="Transactions" icon="swap" aside={<Link href={`/money/transactions?from=${period.from}&to=${period.to}`} className="font-semibold text-accent">See all</Link>}>
            <TransactionList items={recent.slice(0, 10)} setup={setup} format={format} onOpen={setSheet} empty={isMonth ? "No transactions in this month yet." : "No transactions in these dates."} />
          </Card>
        </>
      )}

      <nav aria-label="More about money" className="flex flex-col">
        {[
          { href: "/money/bills", icon: "clock" as const, label: "Bills and EMIs every month" },
          { href: "/money/debts", icon: "bank" as const, label: "Debts: loans, EMIs and money lent" },
          { href: "/money/charts", icon: "chart" as const, label: "Charts and Excel download" },
          { href: "/money/import", icon: "up" as const, label: "Import from Excel or CSV" },
          { href: "/money/setup", icon: "gear" as const, label: "Accounts, categories, budgets and currency" },
        ].map((l) => (
          <Link key={l.href} href={l.href} className="flex items-center justify-center gap-2 py-2 text-[14px] font-semibold text-accent">
            <Icon name={l.icon} className="size-[18px]" />
            {l.label}
          </Link>
        ))}
      </nav>

      {sheet && <TransactionSheet setup={setup} transaction={sheet === "new" ? null : sheet} payees={payees} onClose={() => setSheet(null)} />}
    </>
  );
}
