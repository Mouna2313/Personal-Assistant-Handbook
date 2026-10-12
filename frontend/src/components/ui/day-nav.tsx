"use client";

import { addDays, formatDay, relativeDay, today } from "@/lib/dates";
import { Icon } from "../icons";

/** Steps the screen back and forward one day at a time. Days after today cannot be opened. */
export function DayNav({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  const now = today();
  const btn = "inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-xl border border-line bg-surface disabled:cursor-default disabled:opacity-40";
  return (
    <div className="flex items-center gap-2.5">
      <button type="button" className={btn} aria-label="Previous day" onClick={() => onChange(addDays(date, -1))}>
        <Icon name="left" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col items-center leading-tight">
        <b className="text-[15px]">{relativeDay(date)}</b>
        <span className="text-[12px] text-muted">{formatDay(date, { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>
      {date !== now && (
        <button type="button" onClick={() => onChange(now)} className="min-h-11 cursor-pointer rounded-xl px-2.5 text-[13px] font-semibold text-accent">
          Today
        </button>
      )}
      <button type="button" className={btn} aria-label="Next day" disabled={date >= now} onClick={() => onChange(addDays(date, 1))}>
        <Icon name="right" />
      </button>
    </div>
  );
}
