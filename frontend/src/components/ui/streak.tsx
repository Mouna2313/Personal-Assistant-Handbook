import type { CSSProperties, ReactNode } from "react";
import { addDays, formatDay, fromDay, lastDays, today, weekdayOf } from "@/lib/dates";
import { Icon, type IconName } from "../icons";
import { Bar, Card, Stat } from "./index";

export interface Streak {
  current: number;
  best: number;
  total: number;
}

/**
 * Counts days in a row for which `met` is true. Today not being done yet does not break the run.
 * `skip` marks days that neither count nor break it, such as a planned rest day.
 */
export function streakOf(met: (day: string) => boolean, skip: (day: string) => boolean = () => false): Streak {
  const days = lastDays(400);
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const day = days[i];
    if (met(day)) current++;
    else if (skip(day) || i === days.length - 1) continue;
    else break;
  }
  let best = 0;
  let run = 0;
  let total = 0;
  for (const day of days) {
    if (met(day)) {
      total++;
      run++;
      best = Math.max(best, run);
    } else if (!skip(day)) run = 0;
  }
  return { current, best: Math.max(best, current), total };
}

function Medal({ on, icon, label }: { on: boolean; icon: IconName; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center" title={on ? "Earned" : "Not earned yet"}>
      <span className={`inline-flex size-12 items-center justify-center rounded-full border-2 ${on ? "border-accent bg-accent text-on-accent" : "border-dashed border-line bg-bg text-muted"}`}>
        <Icon name={icon} className="size-[22px]" />
      </span>
      <span className={`text-[11px] font-semibold leading-tight ${on ? "text-ink" : "text-muted"}`}>{label}</span>
      <span className="sr-only">{on ? "earned" : "not earned yet"}</span>
    </div>
  );
}

/** Current and best streak, the next badge to earn, and the five badges. */
export function StreakCard({ streak, icon, first, firstLong, totalLabel, note }: { streak: Streak; icon: IconName; first: string; firstLong: string; totalLabel: string; note: string }) {
  const tiers: [number, string, boolean][] = [
    [1, first, streak.total >= 1],
    [3, "3 days", streak.best >= 3],
    [7, "1 week", streak.best >= 7],
    [14, "2 weeks", streak.best >= 14],
    [30, "30 days", streak.best >= 30],
  ];
  const next = tiers.find((t) => !t[2]);
  const have = next ? (next[0] === 1 ? streak.total : Math.min(streak.current, next[0])) : 0;

  return (
    <Card title="Streak and badges" icon="flame">
      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={streak.current} label="Current streak" accent />
        <Stat value={streak.best} label="Best streak" />
        <Stat value={streak.total} label={totalLabel} />
      </div>
      {next ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-2 text-[13px]">
            <span>Next badge: {next[0] === 1 ? firstLong : `${next[0]} days in a row`}</span>
            <span className="tabular-nums text-muted">
              {have} / {next[0]}
            </span>
          </div>
          <Bar value={have} max={next[0]} />
        </div>
      ) : (
        <p className="text-center text-[13px] text-muted">All five badges earned.</p>
      )}
      <div className="flex gap-1.5">
        {tiers.map((t) => (
          <Medal key={t[0]} on={t[2]} icon={icon} label={t[1]} />
        ))}
      </div>
      <p className="text-center text-[13px] text-muted">{note}</p>
    </Card>
  );
}

export interface CalCell {
  /** "full" met the goal, "part" did some of it, "miss" did none, "none" had nothing due. */
  tone?: "full" | "part" | "miss" | "none";
  /** A custom look, in place of a tone. */
  style?: CSSProperties;
  tip: string;
}

const TONES = {
  full: "bg-accent text-on-accent",
  part: "bg-accent-soft text-accent",
  miss: "bg-track text-muted",
  none: "border border-dashed border-line text-muted",
};

/** Whole weeks, Monday first, ending with the current week (plus `ahead` weeks to come). */
export function CalGrid({ cell, legend, weeks = 4, ahead = 0, onPick }: { cell: (day: string) => CalCell; legend?: ReactNode; weeks?: number; ahead?: number; onPick?: (day: string) => void }) {
  const now = today();
  const monday = addDays(now, -((weekdayOf(now) + 6) % 7));
  const start = addDays(monday, -7 * (weeks - 1));
  const days = Array.from({ length: 7 * (weeks + ahead) }, (_, i) => addDays(start, i));

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className="text-[11px] font-semibold text-muted">
            {d}
          </span>
        ))}
        {days.map((day) => {
          const future = day > now;
          const c: CalCell = future && !ahead ? { tone: "none", tip: "upcoming" } : cell(day);
          const cls = `flex aspect-square items-center justify-center rounded-[10px] text-[13px] font-semibold tabular-nums ${c.style ? "" : TONES[c.tone ?? "none"]} ${
            day === now ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : ""
          } ${future && !ahead ? "opacity-40" : ""}`;
          const title = `${formatDay(day)}: ${c.tip}`;
          return onPick && !future ? (
            <button key={day} type="button" onClick={() => onPick(day)} title={title} aria-label={title} className={`${cls} cursor-pointer`} style={c.style}>
              {fromDay(day).getDate()}
            </button>
          ) : (
            <span key={day} title={title} className={cls} style={c.style}>
              {fromDay(day).getDate()}
            </span>
          );
        })}
      </div>
      {legend && <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[12px] text-muted">{legend}</div>}
    </div>
  );
}

/** One entry of a calendar legend. */
export function LegendDot({ tone, color, children }: { tone?: keyof typeof TONES; color?: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block size-3 rounded-[4px] ${color ? "" : TONES[tone ?? "none"]}`} style={color ? { background: color } : undefined} />
      {children}
    </span>
  );
}
