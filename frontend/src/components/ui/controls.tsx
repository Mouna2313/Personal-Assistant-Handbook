import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { Icon, type IconName } from "../icons";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export function TextArea({ label, id, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold text-muted">
        {label}
      </label>
      <textarea id={id} rows={4} className={cx("w-full rounded-xl border border-line bg-bg px-3 py-2.5 text-base text-ink", className)} {...rest} />
    </div>
  );
}

export function Select({ label, id, children, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold text-muted">
        {label}
      </label>
      <select id={id} className={cx("min-h-[46px] w-full min-w-0 rounded-xl border border-line bg-bg px-3 py-2.5 text-base font-medium text-ink", className)} {...rest}>
        {children}
      </select>
    </div>
  );
}

/** A small label above a group of controls that is not a single input. */
export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted">{label}</span>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-2 text-center text-[13px] text-muted">{children}</p>;
}

/** A progress bar. `over` turns it amber, for a limit that has been passed. */
export function Bar({ value, max, over }: { value: number; max: number; over?: boolean }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-track" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx("h-full rounded-full transition-[width]", over ? "bg-warn" : "bg-accent")} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** A value against its target, with a bar. With `limit`, going past the target is the bad direction. */
export function Meter({ label, value, target, unit, limit }: { label: string; value: number; target: number; unit: string; limit?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-muted">
          <b className="text-ink">{value}</b> / {target} {unit}
        </span>
      </div>
      <Bar value={value} max={target} over={limit && value > target} />
    </div>
  );
}

export interface Option<T extends string> {
  value: T;
  label: string;
}

/** Pill buttons. Pass one value for a single choice or a list for several. */
export function Chips<T extends string>({ options, value, onToggle, label }: { options: Option<T>[]; value: T | T[] | null; onToggle: (value: T) => void; label: string }) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={on(o.value)}
          onClick={() => onToggle(o.value)}
          className={cx(
            "min-h-10 cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
            on(o.value) ? "border-accent bg-accent text-on-accent" : "border-line bg-bg text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A 1 to 5 rating. Pressing the chosen number again clears it. */
export function Rating({ label, value, onChange, low, high }: { label: string; value: number | null; onChange: (value: number | null) => void; low?: string; high?: string }) {
  return (
    <Group label={label}>
      <div role="group" aria-label={label} className="flex items-center gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            aria-label={`${n} out of 5`}
            onClick={() => onChange(value === n ? null : n)}
            className={cx(
              "size-11 flex-none cursor-pointer rounded-full border text-sm font-bold tabular-nums transition-colors",
              value !== null && n <= value ? "border-accent bg-accent text-on-accent" : "border-line bg-bg text-muted",
            )}
          >
            {n}
          </button>
        ))}
      </div>
      {(low || high) && (
        <div className="flex max-w-[252px] justify-between text-[11px] text-muted">
          <span>{low}</span>
          <span>{high}</span>
        </div>
      )}
    </Group>
  );
}

/** Minus and plus around a number. */
export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  label,
  unit,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  unit?: string;
}) {
  const btn = "inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border border-line bg-bg disabled:cursor-default disabled:opacity-40";
  return (
    <div className="flex items-center justify-center gap-4" role="group" aria-label={label}>
      <button type="button" className={btn} aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
        <Icon name="minus" />
      </button>
      <span className="min-w-20 text-center">
        <b className="font-display text-[30px] leading-none tabular-nums">{value}</b>
        {unit && <span className="ml-1 text-[13px] text-muted">{unit}</span>}
      </span>
      <button type="button" className={btn} aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

/** A coloured square holding an icon. The colour comes from the text, so the same name always gets the same colour. */
export function Tile({ icon, seed, color }: { icon: IconName; seed?: string; color?: string }) {
  let hue = 0;
  for (const ch of seed ?? "") hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span className="inline-flex size-10 flex-none items-center justify-center rounded-xl text-white" style={{ background: color ?? `hsl(${hue} 50% 44%)` }}>
      <Icon name={icon} className="size-5" />
    </span>
  );
}

/** One line of a checklist: the row is the tick button. */
export function CheckRow({ done, onToggle, title, sub, lead, aside }: { done: boolean; onToggle: () => void; title: string; sub?: ReactNode; lead?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
      <button type="button" role="checkbox" aria-checked={done} onClick={onToggle} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
        {lead}
        <span className="min-w-0 flex-1">
          <span className={cx("block font-semibold", done && "text-muted line-through")}>{title}</span>
          {sub && <span className="block text-[13px] text-muted">{sub}</span>}
        </span>
        <span className={cx("inline-flex size-8 flex-none items-center justify-center rounded-full border-2", done ? "border-accent bg-accent text-on-accent" : "border-line text-transparent")}>
          <Icon name="check" className="size-[18px]" strokeWidth={2.6} />
        </span>
      </button>
      {aside}
    </div>
  );
}

/** A small button holding only an icon. */
export function IconButton({ icon, label, danger, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx("inline-flex size-10 flex-none cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-bg", danger ? "hover:text-bad" : "hover:text-ink", className)}
      {...rest}
    >
      <Icon name={icon} className="size-[18px]" />
    </button>
  );
}

/** A row of tabs that switch what is shown below them. */
export function Tabs<T extends string>({ options, value, onChange, label }: { options: Option<T>[]; value: T; onChange: (value: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 rounded-xl bg-track p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("min-h-10 flex-1 cursor-pointer rounded-lg px-2 text-[13px] font-semibold", value === o.value ? "bg-surface text-ink shadow-sm" : "text-muted")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
