import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "../icons";

export * from "./controls";
export * from "./password-field";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost"; block?: boolean };

export function Button({ variant = "secondary", block, className, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-default disabled:opacity-60",
        variant === "primary" && "bg-accent text-on-accent",
        variant === "secondary" && "border border-line bg-surface text-ink hover:bg-bg",
        variant === "ghost" && "text-accent hover:bg-accent-soft",
        block && "w-full",
        className,
      )}
      {...rest}
    />
  );
}

export function Card({ title, icon, aside, children }: { title?: string; icon?: IconName; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3.5 rounded-[18px] border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(36,28,46,.04),0_6px_18px_rgba(36,28,46,.05)]">
      {title && (
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <h2 className="flex items-center text-[17px] font-bold">
            {icon && (
              <span className="mr-2.5 inline-flex size-[30px] items-center justify-center rounded-[9px] bg-accent-soft text-accent">
                <Icon name={icon} className="size-[18px]" />
              </span>
            )}
            {title}
          </h2>
          {aside && <span className="text-[13px] text-muted">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

export function Field({ label, hint, id, className, ...rest }: FieldProps) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold text-muted">
        {label}
      </label>
      <input
        id={id}
        className={cx("min-h-[46px] w-full min-w-0 rounded-xl border border-line bg-bg px-3 py-2.5 text-base font-medium text-ink", className)}
        {...rest}
      />
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
    </div>
  );
}

/** A message under a form: red for a problem, green for a confirmation. */
export function FormMessage({ text, ok }: { text: string; ok?: boolean }) {
  if (!text) return null;
  return (
    <p role="status" className={cx("text-center text-[13px]", ok ? "text-good" : "text-bad")}>
      {text}
    </p>
  );
}

export function Stat({ value, label, accent, note }: { value: ReactNode; label: string; accent?: boolean; note?: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 justify-center rounded-[14px] border border-line bg-surface px-1.5 py-3 text-center">
      <b className={cx("font-display leading-tight tabular-nums", String(value).length > 6 ? "text-[19px]" : "text-[26px]", accent && "text-accent")}>{value}</b>
      <span className="text-[11px] font-semibold text-muted">{label}</span>
      {note && <span className="text-[11px] text-muted tabular-nums">{note}</span>}
    </div>
  );
}
