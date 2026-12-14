"use client";

import Link from "next/link";
import { Card, Empty } from "@/components/ui";
import { diffDays, formatDay, relativeDay, today } from "@/lib/dates";
import { dueDateIn, periodOf, safeToSpend, sum, useBills, type Bill, type FinanceSetup } from "./api";

/** The current month, by the person's own month start (or payday). */
export function useCurrentPeriod(setup: FinanceSetup | undefined) {
  return periodOf(today(), setup?.settings.monthStartDay ?? 1);
}

/** Money available now, counting only accounts whose type is counted as available. */
export function availableNow(setup: FinanceSetup) {
  const types = new Set(setup.accountTypes.filter((t) => t.available).map((t) => t.id));
  return sum(setup.accounts.filter((a) => !a.archivedOn && types.has(a.typeId)).map((a) => a.balance));
}

/** One line for a bill: when it is due and whether it is paid. */
export function dueText(bill: Bill, from: string, to: string) {
  if (bill.paidOn) return `Paid ${formatDay(bill.paidOn, { day: "numeric", month: "short" })}`;
  const due = dueDateIn(bill, from, to);
  if (!due) return `Due on day ${bill.dueDay}`;
  const n = diffDays(today(), due);
  return n < 0
    ? `Was due ${formatDay(due, { day: "numeric", month: "short" })}`
    : n <= 1
      ? `Due ${relativeDay(due).toLowerCase()}`
      : `Due ${formatDay(due, { weekday: "short", day: "numeric", month: "short" })}`;
}

/**
 * What can be spent until the month ends (payday, for a salary-day month) once the bills still to pay are set aside.
 */
export function SafeToSpendCard({ setup, format }: { setup: FinanceSetup; format: (n: number) => string }) {
  const period = useCurrentPeriod(setup);
  const { data: bills = [] } = useBills(period.from, period.to);
  const available = availableNow(setup);
  const s = safeToSpend(available, bills, period, today());
  const payday = setup.settings.monthStartDay === 0;

  return (
    <Card
      title="Safe to spend"
      icon="target"
      aside={
        <Link href="/money/bills" className="font-semibold text-accent">
          Bills
        </Link>
      }
    >
      <div className="flex items-baseline justify-between gap-2">
        <b className={`font-display text-[28px] tabular-nums ${s.safe < 0 ? "text-bad" : ""}`}>
          {s.safe < 0 ? "−" : ""}
          {format(Math.abs(s.safe))}
        </b>
        {s.safe > 0 && (
          <span className="text-[14px] text-muted">
            about <b className="text-ink tabular-nums">{format(s.perDay)}</b> a day
          </span>
        )}
      </div>
      <p className="text-[13px] text-muted">
        {format(available)} available, less {format(s.due)} in bills still to pay, for the {s.daysLeft} {s.daysLeft === 1 ? "day" : "days"} until {payday ? "payday" : "the month ends"} (
        {formatDay(period.to, { day: "numeric", month: "short" })}).
        {s.safe < 0 && " The bills still due are more than you have available."}
      </p>
      {bills.length === 0 ? (
        <Empty>Add rent, EMIs and other bills that come every month, and they are set aside here until paid.</Empty>
      ) : (
        s.unpaid.length > 0 && (
          <ul className="flex flex-col gap-1 text-[14px]">
            {s.unpaid
              .slice()
              .sort((a, b) => (dueDateIn(a, period.from, period.to) ?? "").localeCompare(dueDateIn(b, period.from, period.to) ?? ""))
              .slice(0, 4)
              .map((b) => (
                <li key={b.id} className="flex justify-between gap-2">
                  <span className="truncate">
                    {b.name} <span className="text-muted">· {dueText(b, period.from, period.to)}</span>
                  </span>
                  <span className="flex-none tabular-nums">{format(b.amount)}</span>
                </li>
              ))}
          </ul>
        )
      )}
    </Card>
  );
}
