"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Card, Empty, Stat, Tile } from "@/components/ui";
import { billStatus, categoryLabel, moneyFormatter, sum, useBills, useFinance, type Bill } from "@/features/finance/api";
import { BillSheet, PayBillSheet } from "@/features/finance/bill-sheets";
import { dueText, SafeToSpendCard, useCurrentPeriod } from "@/features/finance/bills-card";
import { today } from "@/lib/dates";

type SheetState = { kind: "bill"; bill: Bill | null } | { kind: "pay"; bill: Bill } | null;

export default function BillsPage() {
  const { data: setup } = useFinance();
  const period = useCurrentPeriod(setup);
  const { data: bills = [], isLoading } = useBills(period.from, period.to);
  const [sheet, setSheet] = useState<SheetState>(null);
  const format = useMemo(() => moneyFormatter(setup?.settings), [setup?.settings]);

  if (!setup) return <p className="p-6 text-center text-muted">Loading your bills…</p>;

  const active = bills.filter((b) => b.active);
  const stopped = bills.filter((b) => !b.active);
  const status = (b: Bill) => billStatus(b, period.from, period.to);
  const order = (b: Bill) => (status(b).left > 0 ? "0" + (status(b).next ?? "9") : "1" + (b.paidOn ?? ""));

  return (
    <>
      <Link href="/money" className="inline-flex items-center gap-1 text-[14px] font-semibold text-accent">
        <Icon name="left" className="size-[18px]" />
        Money
      </Link>

      <Button variant="primary" block onClick={() => setSheet({ kind: "bill", bill: null })}>
        <Icon name="plus" className="size-[18px]" />
        Add a bill
      </Button>

      <SafeToSpendCard setup={setup} format={format} />

      {active.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5">
          <Stat value={format(sum(active.map((b) => status(b).owed)))} label="This month" />
          <Stat value={format(sum(active.map((b) => b.paidAmount)))} label="Paid" />
          <Stat value={format(sum(active.map((b) => status(b).left)))} label="Still to pay" accent />
        </div>
      )}

      <Card title={period.label} icon="clock">
        {isLoading ? (
          <p className="text-muted">Loading…</p>
        ) : active.length === 0 ? (
          <Empty>No bills yet. Add rent, your phone, subscriptions and loan EMIs, with the day each is due.</Empty>
        ) : (
          <ul className="flex flex-col">
            {active
              .slice()
              .sort((a, b) => order(a).localeCompare(order(b)))
              .map((b) => {
                const st = status(b);
                const late = st.left > 0 && st.paid === 0 && !!st.next && st.next < today();
                return (
                  <li key={b.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
                    <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left" onClick={() => setSheet({ kind: "bill", bill: b })}>
                      <Tile icon={st.done ? "check" : b.debtId ? "bank" : "clock"} seed={b.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{b.name}</span>
                        <span className={`block text-[13px] ${late ? "font-semibold text-bad" : "text-muted"}`}>
                          {dueText(b, period.from, period.to, format)}
                          {b.everyDays ? ` · every ${b.everyDays === 7 ? "week" : `${b.everyDays} days`}` : ""}
                          {b.debtId ? " · EMI" : b.categoryId ? ` · ${categoryLabel(setup.categories, b.categoryId)}` : ""}
                        </span>
                      </span>
                      <span className={`flex-none font-semibold tabular-nums ${st.left > 0 ? "" : "text-muted"}`}>{format(st.left > 0 ? st.left : b.paidAmount || b.amount)}</span>
                    </button>
                    {st.left > 0 && (
                      <Button onClick={() => setSheet({ kind: "pay", bill: b })} aria-label={`Pay ${b.name}`}>
                        Pay
                      </Button>
                    )}
                  </li>
                );
              })}
          </ul>
        )}
      </Card>

      {stopped.length > 0 && (
        <Card title="Stopped" icon="minus">
          <ul className="flex flex-col">
            {stopped.map((b) => (
              <li key={b.id} className="border-t border-line first:border-t-0">
                <button type="button" className="flex w-full cursor-pointer items-center justify-between gap-2 py-2.5 text-left" onClick={() => setSheet({ kind: "bill", bill: b })}>
                  <span className="truncate text-muted">{b.name}</span>
                  <span className="tabular-nums text-muted">{format(b.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="text-center text-[13px] text-muted">
        Paying a bill adds it to your transactions, so do not add it again yourself. Part of a bill can be paid at a time; the rest stays set aside until it is paid.
      </p>

      {sheet?.kind === "bill" && <BillSheet setup={setup} bill={sheet.bill} onClose={() => setSheet(null)} />}
      {sheet?.kind === "pay" && <PayBillSheet setup={setup} bill={sheet.bill} left={status(sheet.bill).left} onClose={() => setSheet(null)} />}
    </>
  );
}
