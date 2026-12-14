"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Bar, Button, Card, Empty, Stat, Tabs } from "@/components/ui";
import {
  debtTotals,
  firstDueFor,
  instalmentsLeft,
  interestSoFar,
  moneyFormatter,
  nextDue,
  payoffPlan,
  sum,
  useCloseDebt,
  useDebtEntries,
  useDebts,
  useFinance,
  type Debt,
  type FinanceSetup,
  type Transaction,
} from "@/features/finance/api";
import { DebtEntrySheet, DebtSheet } from "@/features/finance/debt-sheets";
import { TransactionRow } from "@/features/finance/transaction-list";
import { TransactionSheet } from "@/features/finance/transaction-sheet";
import { diffDays, formatDay, relativeDay, today } from "@/lib/dates";

type View = "owe" | "owed" | "closed";
type SheetState = { kind: "debt"; debt: Debt | null } | { kind: "entry"; debt: Debt; type: "pay" | "more" } | { kind: "transaction"; transaction: Transaction } | null;

function DebtCard({ debt, setup, format, onSheet }: { debt: Debt; setup: FinanceSetup; format: (n: number) => string; onSheet: (s: SheetState) => void }) {
  const [open, setOpen] = useState(false);
  const { data: entries = [] } = useDebtEntries(open ? debt.id : null);
  const close = useCloseDebt();
  const owe = debt.direction === "owe";
  const due = debt.emiDay && !debt.closedOn && debt.outstanding > 0 ? nextDue(debt.emiDay, today()) : null;
  const left = debt.emiAmount ? instalmentsLeft(debt.outstanding, debt.interestRate, debt.emiAmount) : null;
  const building = interestSoFar(debt, today());
  const plan = owe && debt.emiAmount && !debt.closedOn ? payoffPlan(debt.outstanding, debt.interestRate, debt.emiAmount, firstDueFor(debt, today())) : null;
  const live = entries.filter((t) => !t.deletedAt);

  return (
    <Card title={debt.name} icon={owe ? "bank" : "smile"} aside={<button type="button" className="cursor-pointer font-semibold text-accent" onClick={() => onSheet({ kind: "debt", debt })}>Change</button>}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] text-muted">
          {[debt.counterparty, debt.interestRate ? `${debt.interestRate}% a year` : "no interest", `since ${formatDay(debt.startDate, { day: "numeric", month: "short", year: "numeric" })}`].filter(Boolean).join(" · ")}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-[26px] font-bold tabular-nums">{format(debt.outstanding)}</span>
        <span className="text-[13px] text-muted">left of {format(debt.principal)}</span>
      </div>
      <Bar value={debt.repaid + debt.repaidBefore} max={debt.principal} />
      <p className="text-[13px] text-muted">
        {format(debt.repaid + debt.repaidBefore)} repaid{debt.repaidBefore ? ` in all, ${format(debt.repaid)} of it recorded here` : ""}
        {debt.interestPaid ? `, plus ${format(debt.interestPaid)} interest` : ""}.
        {debt.emiAmount && ` Instalment ${format(debt.emiAmount)}${due ? `, next due ${relativeDay(due).toLowerCase() === "today" ? "today" : formatDay(due, { day: "numeric", month: "short" })} (in ${diffDays(today(), due)} days)` : ""}.`}
        {left !== null && left > 0 && ` About ${plan?.count || left} instalments left.`}
        {left === null && debt.emiAmount && " The instalment does not cover the interest, so it would never be paid off."}
      </p>
      {building && (
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-bg p-3 text-[13px]">
          <div>
            <div className="text-muted">Interest so far</div>
            <div className="font-semibold tabular-nums">{format(building.soFar)}</div>
          </div>
          <div>
            <div className="text-muted">To clear today</div>
            <div className="font-semibold tabular-nums">{format(building.clearToday)}</div>
          </div>
          <div>
            <div className="text-muted">Grows by</div>
            <div className="font-semibold tabular-nums">{format(building.perMonth)}/mo</div>
          </div>
        </div>
      )}
      {plan && plan.last && (
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-bg p-3 text-[13px]">
          <div>
            <div className="text-muted">Still to pay</div>
            <div className="font-semibold tabular-nums">{format(plan.total)}</div>
          </div>
          <div>
            <div className="text-muted">Interest in it</div>
            <div className="font-semibold tabular-nums">{format(plan.interest)}</div>
          </div>
          <div>
            <div className="text-muted">Ends</div>
            <div className="font-semibold">{formatDay(plan.last, { month: "short", year: "numeric" })}</div>
          </div>
        </div>
      )}

      {debt.closedOn ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-muted">Closed on {formatDay(debt.closedOn, { day: "numeric", month: "short", year: "numeric" })}.</span>
          <Button variant="ghost" onClick={() => close.mutate({ id: debt.id, closed: false })}>
            Reopen
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => onSheet({ kind: "entry", debt, type: "pay" })}>
            {owe ? "Record a repayment" : "Record money repaid"}
          </Button>
          <Button onClick={() => onSheet({ kind: "entry", debt, type: "more" })}>{owe ? "Borrowed more" : "Lent more"}</Button>
          {debt.outstanding <= 0 && (
            <Button variant="ghost" onClick={() => close.mutate({ id: debt.id, closed: true })}>
              Close it
            </Button>
          )}
        </div>
      )}

      <button type="button" onClick={() => setOpen(!open)} className="flex cursor-pointer items-center gap-1 self-start text-[13px] font-semibold text-accent">
        <Icon name={open ? "up" : "down"} className="size-4" />
        {open ? "Hide history" : "Show history"}
      </button>
      {open &&
        (live.length === 0 ? (
          <Empty>Nothing recorded yet{debt.openingAmount ? `: it started with ${format(debt.openingAmount)} already owed` : ""}.</Empty>
        ) : (
          <ul className="flex flex-col">
            {live.map((t) => (
              <TransactionRow key={t.id} t={t} setup={setup} format={format} onOpen={(transaction) => onSheet({ kind: "transaction", transaction })} />
            ))}
          </ul>
        ))}
    </Card>
  );
}

export default function DebtsPage() {
  const { data: setup } = useFinance();
  const { data: debts = [], isPending } = useDebts();
  const [view, setView] = useState<View>("owe");
  const [sheet, setSheet] = useState<SheetState>(null);
  const format = useMemo(() => moneyFormatter(setup?.settings), [setup?.settings]);

  if (!setup) return <p className="p-6 text-center text-muted">Loading your money…</p>;

  const { owe, owed } = debtTotals(debts);
  const monthlyEmi = sum(debts.filter((d) => d.direction === "owe" && !d.closedOn && d.outstanding > 0).map((d) => d.emiAmount ?? 0));
  const plans = debts
    .filter((d) => d.direction === "owe" && !d.closedOn && d.emiAmount)
    .map((d) => payoffPlan(d.outstanding, d.interestRate, d.emiAmount ?? 0, firstDueFor(d, today())))
    .filter((p) => p !== null);
  const allInterest = sum(plans.map((p) => p.interest));
  // Interest already built up on loans with no instalment, such as a pledge.
  const builtUp = sum(debts.map((d) => interestSoFar(d, today())?.soFar ?? 0));
  // Everything owed now, plus the interest built up and still to come on loans paid by instalment.
  const allTotal = sum([owe, builtUp, allInterest]);
  const lastEnd = plans.map((p) => p.last ?? "").sort().at(-1);
  const list = debts.filter((d) => (view === "closed" ? !!d.closedOn : !d.closedOn && d.direction === view));

  return (
    <>
      <Link href="/money" className="inline-flex items-center gap-1 text-[14px] font-semibold text-accent">
        <Icon name="left" className="size-[18px]" />
        Money
      </Link>

      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={format(owe)} label="You owe" note={allTotal > owe ? `${format(allTotal)} with interest` : undefined} accent />
        <Stat value={format(owed)} label="Owed to you" />
        <Stat value={format(monthlyEmi)} label="Instalments a month" />
      </div>
      {allInterest > 0 && lastEnd && (
        <p className="text-center text-[14px]">
          With interest, about <b className="tabular-nums">{format(allTotal)}</b> is still to pay: {builtUp > 0 ? `${format(builtUp)} of interest built up on your pledges so far, and ` : ""}
          {format(allInterest)} of interest still to come on your EMIs. The last EMI ends in{" "}
          <b>{formatDay(lastEnd, { month: "long", year: "numeric" })}</b>.
        </p>
      )}
      <p className="text-center text-[13px] text-muted">Debts are kept apart from your accounts, so they never count as money available to spend. Only the interest counts as spending.</p>

      <Tabs
        label="Which debts"
        options={[
          { value: "owe", label: "You owe" },
          { value: "owed", label: "Owed to you" },
          { value: "closed", label: "Closed" },
        ]}
        value={view}
        onChange={setView}
      />

      {isPending ? (
        <Empty>Loading…</Empty>
      ) : list.length === 0 ? (
        <Card>
          <Empty>{view === "owe" ? "No loans, EMIs or money borrowed." : view === "owed" ? "No money lent." : "No closed debts yet."}</Empty>
        </Card>
      ) : (
        list.map((d) => <DebtCard key={d.id} debt={d} setup={setup} format={format} onSheet={setSheet} />)
      )}

      {view !== "closed" && (
        <Button block onClick={() => setSheet({ kind: "debt", debt: null })} disabled={!setup.accounts.length && view === "owed"}>
          <Icon name="plus" className="size-[18px]" />
          {view === "owe" ? "Add a loan or EMI" : "Add money lent"}
        </Button>
      )}

      {sheet?.kind === "debt" && <DebtSheet setup={setup} debt={sheet.debt} direction={view === "owed" ? "owed" : "owe"} onClose={() => setSheet(null)} />}
      {sheet?.kind === "entry" && <DebtEntrySheet setup={setup} debt={sheet.debt} type={sheet.type} onClose={() => setSheet(null)} />}
      {sheet?.kind === "transaction" && <TransactionSheet setup={setup} transaction={sheet.transaction} payees={[]} onClose={() => setSheet(null)} />}
    </>
  );
}
