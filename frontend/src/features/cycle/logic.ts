import { addDays, diffDays, today } from "@/lib/dates";
import type { DayLog } from "../days/api";

export const FLOWS = [
  { value: "spot", label: "Spotting" },
  { value: "light", label: "Light" },
  { value: "medium", label: "Medium" },
  { value: "heavy", label: "Heavy" },
] as const;

export const SYMPTOMS = ["Cramps", "Back pain", "Headache", "Bloating", "Acne", "Tender breasts", "Tiredness", "Cravings", "Nausea", "Mood swings"];

export type Phase = "period" | "predicted" | "follicular" | "fertile" | "ovulation" | "luteal" | "pms";

export const PHASE_LABEL: Record<Phase, string> = {
  period: "Period",
  predicted: "Period expected",
  follicular: "Follicular phase",
  fertile: "Fertile window",
  ovulation: "Ovulation day (estimated)",
  luteal: "Luteal phase",
  pms: "Luteal phase, days before your period",
};

export const PHASE_COLOR: Record<Phase, string> = {
  period: "var(--accent)",
  predicted: "var(--accent)",
  follicular: "var(--track)",
  fertile: "#2FA38A",
  ovulation: "#2FA38A",
  luteal: "#8A5FD0",
  pms: "#E08A2C",
};

/** Spotting alone does not start a period. */
export const isPeriodFlow = (flow: string | null) => flow === "light" || flow === "medium" || flow === "heavy";

export interface Period {
  start: string;
  end: string;
  /** Days from this period's start to the next one's. */
  length?: number;
}

export interface CycleInfo {
  periods: Period[];
  /** Average cycle length over the last six cycles, or the length set in the plan. */
  average: number;
  averagePeriod: number;
  /** How much cycle lengths vary, in days. null with fewer than two cycles. */
  spread: number | null;
  last?: Period;
  next?: string;
  ovulation?: string;
  /** Day 1 is the first day of the latest period. */
  day?: number;
  inPeriod: boolean;
  /** Days until the next period. Negative when it is late. */
  toNext?: number;
}

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/** Works out past periods and estimates from the logged flow days. */
export function cycleInfo(days: DayLog[], cycleLength: number, periodLength: number): CycleInfo {
  const now = today();
  const periods: Period[] = [];
  for (const d of days.filter((d) => isPeriodFlow(d.flow)).map((d) => d.date).sort()) {
    const last = periods.at(-1);
    // A gap of one day inside a period is still the same period.
    if (last && diffDays(last.end, d) <= 2) last.end = d;
    else periods.push({ start: d, end: d });
  }

  const lengths: number[] = [];
  for (let i = 1; i < periods.length; i++) {
    const n = diffDays(periods[i - 1].start, periods[i].start);
    periods[i - 1].length = n;
    if (n >= 15 && n <= 60) lengths.push(n);
  }
  const recent = lengths.slice(-6);
  const average = recent.length ? Math.round(mean(recent)) : cycleLength;
  const finished = periods.slice(0, -1).map((p) => diffDays(p.start, p.end) + 1).slice(-6);
  const averagePeriod = finished.length ? Math.max(1, Math.round(mean(finished))) : periodLength;
  const spread = recent.length > 1 ? Math.sqrt(mean(recent.map((x) => (x - mean(recent)) ** 2))) : null;

  const last = periods.at(-1);
  const inPeriod = days.some((d) => d.date === now && isPeriodFlow(d.flow));
  if (!last) return { periods, average, averagePeriod, spread, inPeriod };

  const next = addDays(last.start, average);
  return { periods, average, averagePeriod, spread, last, next, ovulation: addDays(next, -14), day: diffDays(last.start, now) + 1, inPeriod, toNext: diffDays(now, next) };
}

/** What a date is: a logged period day, or an estimate from the cycle it falls in. */
export function classify(date: string, flow: string | null, info: CycleInfo): { phase: Phase; day?: number } | null {
  if (isPeriodFlow(flow)) return { phase: "period" };
  let index = -1;
  info.periods.forEach((p, i) => p.start <= date && (index = i));
  if (index < 0) return null;

  let start = info.periods[index].start;
  const following = info.periods[index + 1];
  let next = following ? following.start : addDays(start, info.average);
  let predicted = false;
  // Past the latest logged period, keep stepping forward one average cycle at a time.
  for (let guard = 0; !following && date >= next && guard < 24; guard++) {
    start = next;
    next = addDays(start, info.average);
    predicted = true;
  }

  const day = diffDays(start, date) + 1;
  const ovulation = addDays(next, -14);
  const fromOvulation = diffDays(ovulation, date);
  const toNext = diffDays(date, next);
  const phase: Phase =
    predicted && day <= info.averagePeriod ? "predicted" : fromOvulation === 0 ? "ovulation" : fromOvulation >= -5 && fromOvulation <= 1 ? "fertile" : toNext >= 1 && toNext <= 5 ? "pms" : date < ovulation ? "follicular" : "luteal";
  return { phase, day };
}
