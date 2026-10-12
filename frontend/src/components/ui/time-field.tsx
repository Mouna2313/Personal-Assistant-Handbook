"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { formatTime } from "@/lib/dates";
import { Icon } from "../icons";
import { Button } from "./index";
import { Sheet } from "./sheet";

const ROW = 40;

/** One scrolling column of the time picker. The value in the middle band is the chosen one. */
function Wheel<T extends string | number>({ label, values, value, onChange, format }: { label: string; values: T[]; value: T; onChange: (value: T) => void; format: (value: T) => string }) {
  const ref = useRef<HTMLDivElement>(null);
  const index = Math.max(0, values.indexOf(value));

  // Start with the current value in the band.
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = index * ROW;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={ref}
      tabIndex={0}
      role="listbox"
      aria-label={label}
      onScroll={(e) => {
        const i = Math.max(0, Math.min(values.length - 1, Math.round(e.currentTarget.scrollTop / ROW)));
        if (values[i] !== value) onChange(values[i]);
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        e.currentTarget.scrollBy({ top: e.key === "ArrowDown" ? ROW : -ROW, behavior: "smooth" });
      }}
      className="relative z-10 h-[200px] w-[72px] snap-y snap-mandatory overflow-y-auto py-20 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {values.map((v, i) => (
        <div
          key={v}
          role="option"
          aria-selected={i === index}
          onClick={() => ref.current?.scrollTo({ top: i * ROW, behavior: "smooth" })}
          className={`flex h-10 cursor-pointer snap-center items-center justify-center tabular-nums transition-all ${i === index ? "text-[22px] font-bold text-ink" : "text-base text-muted"}`}
        >
          {format(v)}
        </div>
      ))}
    </div>
  );
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const HALVES: ("am" | "pm")[] = ["am", "pm"];

function Picker({ label, initial, onSave, onClear, onClose }: { label: string; initial: string; onSave: (time: string) => void; onClear?: () => void; onClose: () => void }) {
  const [h0, m0] = initial.split(":").map(Number);
  const [hour, setHour] = useState(h0 % 12 || 12);
  const [minute, setMinute] = useState(m0);
  const [half, setHalf] = useState<"am" | "pm">(h0 >= 12 ? "pm" : "am");
  const time = `${String((hour % 12) + (half === "pm" ? 12 : 0)).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

  return (
    <Sheet
      title={label}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {onClear && <Button onClick={onClear}>Clear</Button>}
          <Button variant="primary" className="flex-1" onClick={() => onSave(time)}>
            Save time
          </Button>
        </>
      }
    >
      <p className="text-center font-display text-[28px] font-bold tabular-nums">{formatTime(time)}</p>
      <div className="relative flex items-center justify-center gap-2">
        <div className="pointer-events-none absolute inset-x-6 top-1/2 h-10 -translate-y-1/2 rounded-xl bg-accent-soft" />
        <Wheel label="Hour" values={HOURS} value={hour} onChange={setHour} format={String} />
        <Wheel label="Minute" values={MINUTES} value={minute} onChange={setMinute} format={(v) => String(v).padStart(2, "0")} />
        <Wheel label="AM or PM" values={HALVES} value={half} onChange={setHalf} format={(v) => v.toUpperCase()} />
      </div>
    </Sheet>
  );
}

/** A time shown as a button. Pressing it opens a popup with scrolling hour, minute and AM/PM columns. */
export function TimeField({ label, value, fallback = "07:00", onChange }: { label: string; value: string | null; fallback?: string; onChange: (time: string | null) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label}: ${value ? formatTime(value) : "not set"}`}
        onClick={() => setOpen(true)}
        className="flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-line bg-bg px-3 py-2.5 text-base font-medium"
      >
        <span className={value ? "tabular-nums" : "text-muted"}>{value ? formatTime(value) : "Set time"}</span>
        <Icon name="clock" className="size-[18px] text-muted" />
      </button>
      {open && (
        <Picker
          label={label}
          initial={value ?? fallback}
          onClose={() => setOpen(false)}
          onClear={
            value
              ? () => {
                  onChange(null);
                  setOpen(false);
                }
              : undefined
          }
          onSave={(time) => {
            onChange(time);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
