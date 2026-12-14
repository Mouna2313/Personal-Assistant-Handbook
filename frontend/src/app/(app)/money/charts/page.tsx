"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Card, Empty, Stat, Tabs } from "@/components/ui";
import { axisFormatter, DataTable, Legend, MonthColumns, RunningTotal } from "@/features/finance/charts";
import { leftOver, moneyFormatter, shiftPeriod, sum, totalsByTop, useFinance, useSummary, type Period } from "@/features/finance/api";
import { exportHref, monthsBetween, RangePicker, RangeSummary, useDateRange } from "@/features/finance/range-picker";
import { addDays, diffDays, formatDay, today } from "@/lib/dates";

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
  const dates = useDateRange(startDay);
  const range = dates.range;
  const isMonth = range.mode === "month";
  const [span, setSpan] = useState<Span>("6");

  const { data: summary } = useSummary(range.from, range.to);

  // The months in the "Received and spent" chart. For one month: it and the months before it.
  // Otherwise: every month in the dates (for all time, from the first month with anything in it).
  const firstActivity = useMemo(() => (summary?.byDay ?? []).reduce((min, r) => (r.date < min ? r.date : min), range.to), [summary, range.to]);
  const trend = useMemo<Period[]>(() => {
    if (isMonth) {
      let p = monthsBetween(range.from, range.from, startDay)[0];
      const list = [p];
      for (let i = 1; i < Number(span); i++) list.unshift((p = shiftPeriod(p, -1, startDay)));
      return list;
    }
    const last = range.to < today() ? range.to : today();
    return monthsBetween(range.mode === "all" ? firstActivity : range.from, last, startDay, 600).slice(-36);
  }, [isMonth, range.from, range.to, range.mode, span, startDay, firstActivity]);
  const { data: trendSummary } = useSummary(trend[0]?.from ?? range.from, trend.at(-1)?.to ?? range.to);

  const format = useMemo(() => moneyFormatter(setup?.settings), [setup?.settings]);
  const axis = useMemo(() => axisFormatter(setup?.settings.locale ?? "en-IN"), [setup?.settings.locale]);

  if (!setup) return <p className="p-6 text-center text-muted">Loading your money…</p>;

  const months = trend.map((p) => {
    const rows = (trendSummary?.byDay ?? []).filter((r) => r.date >= p.from && r.date <= p.to);
    return {
      label: trend.length > 12 ? `${p.short} ${p.to.slice(2, 4)}` : p.short,
      long: p.label,
      income: sum(rows.filter((r) => r.kind === "income").map((r) => r.total)),
      expense: sum(rows.filter((r) => r.kind === "expense").map((r) => r.total)),
    };
  });

  // Spending added up day by day across the dates (for all time, from the first day with anything in it).
  const start = range.mode === "all" ? firstActivity : range.from;
  const lastDay = range.to < today() ? range.to : today();
  const byDate = new Map<string, number>();
  for (const r of summary?.byDay ?? []) if (r.kind === "expense") byDate.set(r.date, sum([byDate.get(r.date) ?? 0, r.total]));
  const days = Array.from({ length: Math.max(0, diffDays(start, lastDay) + 1) }, (_, i) => addDays(start, i)).map((date) => ({
    date,
    label: formatDay(date, isMonth ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "2-digit" }),
    total: byDate.get(date) ?? 0,
  }));
  const overall = isMonth ? (setup.budgets.find((b) => b.categoryId === null)?.amount ?? null) : null;
  const spending = totalsByTop(summary, setup.categories, "expense");
  const income = totalsByTop(summary, setup.categories, "income");
  const spent = summary?.expense ?? 0;
  const received = summary?.income ?? 0;
  const saved = leftOver(summary).left;

  return (
    <>
      <Link href="/money" className="inline-flex items-center gap-1 text-[14px] font-semibold text-accent">
        <Icon name="left" className="size-[18px]" />
        Money
      </Link>

      <RangePicker state={dates} />

      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={format(received)} label="Received" />
        <Stat value={format(spent)} label="Spent" />
        <Stat value={`${saved < 0 ? "−" : ""}${format(Math.abs(saved))}`} label={saved < 0 ? "Short" : "Left over"} accent />
      </div>
      <RangeSummary range={range} summary={summary} startDay={startDay} format={format} />

      <ChartCard
        title="Received and spent"
        aside={isMonth ? `${span} months to ${trend.at(-1)?.short}` : `${trend.length} ${trend.length === 1 ? "month" : "months"}`}
        legend={
          <>
            {isMonth && (
              <Tabs
                label="How many months"
                options={[
                  { value: "6", label: "6 months" },
                  { value: "12", label: "12 months" },
                ]}
                value={span}
                onChange={setSpan}
              />
            )}
            <Legend
              items={[
                { color: "var(--series-in)", label: "Received" },
                { color: "var(--series-out)", label: "Spent" },
              ]}
            />
          </>
        }
        chart={months.every((m) => !m.income && !m.expense) ? <Empty>Nothing recorded in these months yet.</Empty> : <MonthColumns months={months} format={format} axis={axis} />}
        table={
          <DataTable
            head={["Month", "Received", "Spent", "Saved"]}
            rows={months.map((m) => [m.long, format(m.income), format(m.expense), `${m.income < m.expense ? "−" : ""}${format(Math.abs(sum([m.income, -m.expense])))}`])}
          />
        }
      />

      <ChartCard
        title={isMonth ? "Spending through the month" : "Spending added up"}
        aside={overall ? `Budget ${format(overall)}` : "Day by day"}
        chart={spent ? <RunningTotal days={days} budget={overall} format={format} axis={axis} /> : <Empty>Nothing spent in these dates yet.</Empty>}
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
            <Empty>Nothing spent in these dates yet.</Empty>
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

      {income.length > 0 && (
        <Card title="Where it came from" icon="chart" aside={`${format(received)} in all`}>
          <DataTable head={["Category", "Received", "Share"]} rows={income.map(({ category, total }) => [category?.name ?? "Not sorted", format(total), `${Math.round((total / received) * 100)}%`])} />
        </Card>
      )}

      <Card title="Download to Excel" icon="down">
        <p className="text-[13px] text-muted">
          One workbook for {range.mode === "all" ? "all time" : range.label}: a summary, every transaction, month by month, totals by category, your accounts and your debts. To download only some transactions, filter them on the Transactions screen and download there.
        </p>
        <a href={exportHref(range)} download className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">
          <Icon name="down" className="size-[18px]" />
          Download {range.mode === "all" ? "everything" : range.label}
        </a>
      </Card>
    </>
  );
}
