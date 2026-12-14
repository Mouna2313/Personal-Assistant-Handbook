"use client";

import Link from "next/link";
import { Card, Empty } from "@/components/ui";
import { diffDays, formatDay, relativeDay, today } from "@/lib/dates";
import { billStatus, periodOf, safeToSpend, sum, useBills, type Bill, type FinanceSetup } from "./api";

/** The current month, by the person's own month start (or payday). */
export function useCurrentPeriod(setup: FinanceSetup | undefined) {
  return periodOf(today(), setup?.settings.monthStartDay ?? 1);
}

/** Money available now, counting only accounts whose type is counted as available. */
export function availableNow(setup: FinanceSetup) {
  const types = new Set(setup.accountTypes.filter((t) => t.available).map((t) => t.id));
  return sum(setup.accounts.filter((a) => !a.archivedOn && types.has(a.typeId)).map((a) => a.balance));
}

/** One line for a bill this month: when it is next due, or that it is paid, and any part paid so far. */
export function dueText(bill: Bill, from: string, to: string, format?: (n: number) => string) {
  const st = billStatus(bill, from, to);
  const part = st.paid > 0 && st.left > 0 && format ? ` · ${format(st.paid)} of ${format(st.owed)} paid` : "";
  if (st.done) return `Paid${bill.paidOn ? ` ${formatDay(bill.paidOn, { day: "numeric", month: "short" })}` : ""}`;
  if (!st.next) return bill.paidOn ? `Paid ${formatDay(bill.paidOn, { day: "numeric", month: "short" })}` : bill.everyDays ? `Every ${bill.everyDays} days` : `Due on day ${bill.dueDay}`;
  // A bill already part paid is being paid off, not late.
  if (st.paid > 0 && st.next < today() && format) return `${format(st.paid)} of ${format(st.owed)} paid`;
  const n = diffDays(today(), st.next);
  const when =
    n < 0
      ? `Was due ${formatDay(st.next, { day: "numeric", month: "short" })}`
      : n <= 1
        ? `Due ${relativeDay(st.next).toLowerCase()}`
        : `Due ${formatDay(st.next, { weekday: "short", day: "numeric", month: "short" })}`;
  return when + part;
}

/** The bills still to pay this month, the soonest first. */
function upcoming(bills: Bill[], from: string, to: string) {
  return bills.filter((b) => b.active && billStatus(b, from, to).left > 0).sort((a, b) => (billStatus(a, from, to).next ?? "9").localeCompare(billStatus(b, from, to).next ?? "9"));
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
            {upcoming(bills, period.from, period.to)
              .slice(0, 4)
              .map((b) => (
                <li key={b.id} className="flex justify-between gap-2">
                  <span className="truncate">
                    {b.name} <span className="text-muted">· {dueText(b, period.from, period.to, format)}</span>
                  </span>
                  <span className="flex-none tabular-nums">{format(Math.min(b.amount, billStatus(b, period.from, period.to).left))}</span>
                </li>
              ))}
          </ul>
        )
      )}
    </Card>
  );
}

/** Money at a glance for the home page: what is safe to spend, and the bills due in the next week. */
export function HomeMoneyCard({ setup, format }: { setup: FinanceSetup; format: (n: number) => string }) {
  const period = useCurrentPeriod(setup);
  const { data: bills = [] } = useBills(period.from, period.to);
  const s = safeToSpend(availableNow(setup), bills, period, today());
  const soon = upcoming(bills, period.from, period.to).filter((b) => diffDays(today(), billStatus(b, period.from, period.to).next ?? "9999-12-31") <= 7);
  const payday = setup.settings.monthStartDay === 0;

  return (
    <Card
      title="Money"
      icon="wallet"
      aside={
        <Link href="/money" className="font-semibold text-accent">
          Open
        </Link>
      }
    >
      <Link href="/money/bills" className="flex items-baseline justify-between gap-2">
        <span className="flex flex-col">
          <span className="text-[12px] font-semibold text-muted">Safe to spend until {payday ? "payday" : "the month ends"}</span>
          <b className={`font-display text-[26px] tabular-nums ${s.safe < 0 ? "text-bad" : ""}`}>
            {s.safe < 0 ? "−" : ""}
            {format(Math.abs(s.safe))}
          </b>
        </span>
        {s.safe > 0 && (
          <span className="text-[14px] text-muted">
            about <b className="text-ink tabular-nums">{format(s.perDay)}</b> a day
          </span>
        )}
      </Link>
      {soon.length > 0 ? (
        <ul className="flex flex-col gap-1 text-[14px]">
          {soon.map((b) => (
            <li key={b.id}>
              <Link href="/money/bills" className="flex justify-between gap-2">
                <span className="truncate">
                  {b.name} <span className="text-muted">· {dueText(b, period.from, period.to, format)}</span>
                </span>
                <span className="flex-none tabular-nums">{format(Math.min(b.amount, billStatus(b, period.from, period.to).left))}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted">{bills.some((b) => b.active) ? "No bills due in the next week." : "Add your bills under Money to see what is safe to spend."}</p>
      )}
    </Card>
  );
}
