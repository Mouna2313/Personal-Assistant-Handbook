"use client";

import { useState } from "react";
import { Field, Tabs } from "@/components/ui";
import { addDays, formatDay, today } from "@/lib/dates";
import { periodOf, shiftPeriod, type Period } from "./api";
import { PeriodNav } from "./transaction-list";

export type RangeMode = "month" | "year" | "all" | "custom";

export interface DateRange {
  mode: RangeMode;
  from: string;
  to: string;
  /** What the dates are called, such as "December 2026", "2026" or "All time". */
  label: string;
}

/** The earliest date "All time" asks for. Nothing older is expected in a personal log. */
export const ALL_TIME_FROM = "2000-01-01";

/**
 * A money year: the twelve months named January to December, so with salary day or a month that starts on
 * the 25th it begins with the January month (which can start in late December).
 */
export function yearRange(year: number, startDay: number): Period {
  const from = periodOf(`${year}-01-01`, startDay).from;
  const to = addDays(periodOf(`${year + 1}-01-01`, startDay).from, -1);
  return { from, to, label: String(year), short: String(year) };
}

/** The year a date's month belongs to, by the month's name: salary on 31 December starts January's month. */
export const yearOf = (date: string, startDay: number) => Number(periodOf(date, startDay).to.slice(0, 4));

/** Every month between two dates, oldest first. */
export function monthsBetween(from: string, to: string, startDay: number, limit = 60) {
  const list: Period[] = [];
  let p = periodOf(from, startDay);
  while (p.from <= to && list.length < limit) {
    list.push(p);
    p = shiftPeriod(p, 1, startDay);
  }
  return list;
}

/** The dates being looked at: a month, a year, all time or chosen dates, and how to move between them. */
export function useDateRange(startDay: number, initial?: { from: string; to: string }) {
  const [mode, setMode] = useState<RangeMode>(initial ? "custom" : "month");
  const [anchor, setAnchor] = useState(today());
  const [custom, setCustom] = useState({ from: initial?.from ?? periodOf(today(), startDay).from, to: initial?.to ?? today() });

  let range: DateRange;
  if (mode === "month") {
    const p = periodOf(anchor, startDay);
    range = { mode, from: p.from, to: p.to, label: p.label };
  } else if (mode === "year") {
    const y = yearRange(yearOf(anchor, startDay), startDay);
    range = { mode, from: y.from, to: y.to, label: y.label };
  } else if (mode === "all") {
    range = { mode, from: ALL_TIME_FROM, to: today(), label: "All time" };
  } else {
    const [from, to] = custom.from <= custom.to ? [custom.from, custom.to] : [custom.to, custom.from];
    range = { mode, from, to, label: `${formatDay(from, { day: "numeric", month: "short", year: "numeric" })} to ${formatDay(to, { day: "numeric", month: "short", year: "numeric" })}` };
  }

  const move = (by: 1 | -1) => {
    if (mode === "month") setAnchor(shiftPeriod(range, by, startDay).from);
    if (mode === "year") setAnchor(yearRange(yearOf(anchor, startDay) + by, startDay).from);
  };

  return {
    range,
    mode,
    setMode,
    custom,
    setCustom,
    prev: () => move(-1),
    next: () => move(1),
    /** Shows these dates: as a month or a year when they are exactly one, otherwise as chosen dates. */
    apply: (from: string, to: string) => {
      const month = periodOf(from, startDay);
      const year = yearRange(yearOf(from, startDay), startDay);
      if (month.from === from && month.to === to) {
        setMode("month");
        setAnchor(from);
      } else if (year.from === from && year.to === to) {
        setMode("year");
        setAnchor(from);
      } else {
        setMode("custom");
        setCustom({ from, to });
      }
    },
    /** Shows one month, such as a month picked from a chart. */
    showMonth: (date: string) => {
      setMode("month");
      setAnchor(date);
    },
    isCurrent: range.to >= today(),
  };
}

export type DateRangeState = ReturnType<typeof useDateRange>;

const MODES: { value: RangeMode; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Dates" },
];

/** Month / Year / All time / Dates, with arrows to move a month or a year, or two date boxes. */
export function RangePicker({ state }: { state: DateRangeState }) {
  const { range, mode, setMode, custom, setCustom } = state;
  return (
    <div className="flex flex-col gap-2.5">
      <Tabs label="Which dates" options={MODES} value={mode} onChange={setMode} />
      {(mode === "month" || mode === "year") && <PeriodNav label={range.label} unit={mode} onPrev={state.prev} onNext={state.next} nextDisabled={state.isCurrent} />}
      {mode === "all" && <p className="text-center font-semibold">All time</p>}
      {mode === "custom" && (
        <div className="flex gap-3">
          <Field id="range-from" label="From" type="date" max={today()} value={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />
          <Field id="range-to" label="To" type="date" max={today()} value={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} />
        </div>
      )}
    </div>
  );
}

/** Where the Excel download for some dates and filters lives. */
export function exportHref(range: DateRange, filters: Record<string, string | undefined> = {}) {
  const params = new URLSearchParams({ from: range.from, to: range.to });
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
  return `/api/finance/export?${params}`;
}

/**
 * The overall picture for more than a month: how many months, the average a month,
 * and how much of what came in was kept.
 */
export function RangeSummary({
  range,
  summary,
  startDay,
  format,
}: {
  range: DateRange;
  summary: { income: number; expense: number; byDay: { date: string }[] } | undefined;
  startDay: number;
  format: (n: number) => string;
}) {
  if (!summary || range.mode === "month" || (!summary.income && !summary.expense)) return null;
  // Count from the first month with anything in it, so a year that started part-way is not spread over twelve.
  const from = summary.byDay.reduce((min, r) => (r.date < min ? r.date : min), range.to);
  const to = range.to < today() ? range.to : today();
  const months = Math.max(1, monthsBetween(from, to, startDay, 600).length);
  const kept = summary.income ? Math.round(((summary.income - summary.expense) / summary.income) * 100) : null;
  const round = (n: number) => Math.round(n * 100) / 100;
  return (
    <p className="text-center text-[13px] text-muted">
      Over {months} {months === 1 ? "month" : "months"}: on average <b className="text-ink">{format(round(summary.expense / months))}</b> spent and{" "}
      <b className="text-ink">{format(round(summary.income / months))}</b> received a month.
      {kept !== null && (kept >= 0 ? ` You kept ${kept}% of what came in.` : ` You spent ${-kept}% more than came in.`)}
    </p>
  );
}
