"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Card, Empty, Field, FormMessage, Tabs } from "@/components/ui";
import { axisFormatter, DataTable, Legend, MonthColumns, RunningTotal } from "@/features/finance/charts";
import { moneyFormatter, periodOf, shiftPeriod, sum, totalsByTop, useFinance, useSummary, type Period } from "@/features/finance/api";
import { PeriodNav } from "@/features/finance/transaction-list";
import { addDays, diffDays, formatDay, fromDay, today } from "@/lib/dates";

type Span = "6" | "12";

/** A card's own switch between the chart and a table of the same numbers. */
function ChartCard({ title, aside, chart, table, legend }: { title: string; aside?: string; chart: React.ReactNode; table: React.ReactNode; legend?: React.ReactNode }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card title={title} icon="chart" aside={aside}>
      {legend && !asTable && legend}
      {asTable ? table : chart}
      <button type="button" onClick={() => setAsTable(!asTable)} className="cursor-pointer self-start text-[13px] font-semibold text-accent">
        {asTable ? "Show as a chart" : "Show as a table"}
      </button>
    </Card>
  );
}

export default function MoneyChartsPage() {
  const { data: setup } = useFinance();
  const startDay = setup?.settings.monthStartDay ?? 1;
  const [span, setSpan] = useState<Span>("6");
  const [anchor, setAnchor] = useState(today());
  const month = periodOf(anchor, startDay);
  const current = periodOf(today(), startDay);

  // The months in the trend, oldest first, ending with this month.
  const trend = useMemo(() => {
    const list: Period[] = [current];
    for (let i = 1; i < Number(span); i++) list.unshift(shiftPeriod(list[0], -1, startDay));
    return list;
  }, [current.from, span, startDay]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: trendSummary } = useSummary(trend[0].from, current.to);
  const { data: monthSummary } = useSummary(month.from, month.to);

  const [exportFrom, setExportFrom] = useState(current.from);
  const [exportTo, setExportTo] = useState(today());
  const exportBad = !exportFrom || !exportTo || exportTo < exportFrom;

  const format = useMemo(() => moneyFormatter(setup?.settings), [setup?.settings]);
  const axis = useMemo(() => axisFormatter(setup?.settings.locale ?? "en-IN"), [setup?.settings.locale]);

  if (!setup) return <p className="p-6 text-center text-muted">Loading your money…</p>;

  const months = trend.map((p) => {
    const rows = (trendSummary?.byDay ?? []).filter((r) => r.date >= p.from && r.date <= p.to);
    const start = fromDay(p.from);
    return {
      label: startDay === 1 ? start.toLocaleDateString("en-GB", { month: "short" }) : formatDay(p.from, { day: "numeric", month: "short" }),
      long: p.label,
      income: sum(rows.filter((r) => r.kind === "income").map((r) => r.total)),
      expense: sum(rows.filter((r) => r.kind === "expense").map((r) => r.total)),
    };
  });

  const lastDay = month.to < today() ? month.to : today();
  const days = Array.from({ length: Math.max(0, diffDays(month.from, lastDay) + 1) }, (_, i) => addDays(month.from, i)).map((date) => ({
    date,
    label: formatDay(date, { day: "numeric", month: "short" }),
    total: sum((monthSummary?.byDay ?? []).filter((r) => r.kind === "expense" && r.date === date).map((r) => r.total)),
  }));
  const overall = setup.budgets.find((b) => b.categoryId === null)?.amount ?? null;
  const spending = totalsByTop(monthSummary, setup.categories, "expense");
  const spent = monthSummary?.expense ?? 0;

  return (
    <>
      <Link href="/money" className="inline-flex items-center gap-1 text-[14px] font-semibold text-accent">
        <Icon name="left" className="size-[18px]" />
        Money
      </Link>

      <Tabs
        label="How many months"
        options={[
          { value: "6", label: "Last 6 months" },
          { value: "12", label: "Last 12 months" },
        ]}
        value={span}
        onChange={setSpan}
      />

      <ChartCard
        title="Received and spent"
        aside={`${months[0].long.split(" to ")[0]} to now`}
        legend={
          <Legend
            items={[
              { color: "var(--series-in)", label: "Received" },
              { color: "var(--series-out)", label: "Spent" },
            ]}
          />
        }
        chart={months.every((m) => !m.income && !m.expense) ? <Empty>Nothing recorded in these months yet.</Empty> : <MonthColumns months={months} format={format} axis={axis} />}
        table={
          <DataTable
            head={["Month", "Received", "Spent", "Saved"]}
            rows={months.map((m) => [m.long, format(m.income), format(m.expense), `${m.income < m.expense ? "−" : ""}${format(Math.abs(sum([m.income, -m.expense])))}`])}
          />
        }
      />

      <PeriodNav label={month.label} onPrev={() => setAnchor(shiftPeriod(month, -1, startDay).from)} onNext={() => setAnchor(shiftPeriod(month, 1, startDay).from)} nextDisabled={month.to >= today()} />

      <ChartCard
        title="Spending through the month"
        aside={overall ? `Budget ${format(overall)}` : "Added up day by day"}
        chart={spent ? <RunningTotal days={days} budget={overall} format={format} axis={axis} /> : <Empty>Nothing spent in this month yet.</Empty>}
        table={
          <DataTable
            head={["Day", "Spent", "So far"]}
            rows={days
              .reduce<{ label: string; total: number; run: number }[]>((acc, d) => [...acc, { label: d.label, total: d.total, run: sum([acc.at(-1)?.run ?? 0, d.total]) }], [])
              .filter((d) => d.total > 0)
              .map((d) => [d.label, format(d.total), format(d.run)])}
          />
        }
      />

      <ChartCard
        title="Where it went"
        aside={spent ? `${format(spent)} in all` : undefined}
        chart={
          spending.length === 0 ? (
            <Empty>Nothing spent in this month yet.</Empty>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {spending.map(({ category, total }) => (
                <li key={category?.id ?? "none"} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-2.5 text-[13px]" title={`${category?.name ?? "Not sorted"}: ${format(total)}, ${Math.round((total / spent) * 100)}% of spending`}>
                  <span className="truncate font-semibold">{category?.name ?? "Not sorted"}</span>
                  <span className="h-3 overflow-hidden">
                    <span className="block h-full rounded-r-[4px]" style={{ width: `${Math.max(1, (total / spending[0].total) * 100)}%`, background: "var(--series-out)" }} />
                  </span>
                  <span className="tabular-nums">
                    <b>{format(total)}</b>
                  </span>
                </li>
              ))}
            </ul>
          )
        }
        table={<DataTable head={["Category", "Spent", "Share"]} rows={spending.map(({ category, total }) => [category?.name ?? "Not sorted", format(total), `${Math.round((total / spent) * 100)}%`])} />}
      />

      <Card title="Download to Excel" icon="down">
        <p className="text-[13px] text-muted">One workbook with every transaction, a month-by-month summary, totals by category, your accounts and your debts.</p>
        <div className="flex gap-3">
          <Field id="export-from" label="From" type="date" value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} />
          <Field id="export-to" label="To" type="date" max={today()} value={exportTo} onChange={(e) => setExportTo(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setExportFrom(current.from);
              setExportTo(today());
            }}
          >
            This month
          </Button>
          <Button
            onClick={() => {
              setExportFrom(trend[0].from);
              setExportTo(today());
            }}
          >
            {span === "6" ? "Last 6 months" : "Last 12 months"}
          </Button>
        </div>
        <FormMessage text={exportBad ? "Choose a start date before the end date." : ""} />
        {exportBad ? (
          <Button variant="primary" disabled>
            Download
          </Button>
        ) : (
          <a href={`/api/finance/export?from=${exportFrom}&to=${exportTo}`} download className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">
            <Icon name="down" className="size-[18px]" />
            Download Excel
          </a>
        )}
      </Card>
    </>
  );
}
