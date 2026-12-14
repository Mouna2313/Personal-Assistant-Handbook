"use client";

import { useState, type InputHTMLAttributes } from "react";

/** A password box with a Show / Hide button, so a typing mistake can be checked before submitting. */
export function PasswordField({ label, hint, id, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; hint?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={shown ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="min-h-[46px] w-full min-w-0 rounded-xl border border-line bg-bg py-2.5 pr-[70px] pl-3 text-base font-medium text-ink"
          {...rest}
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-pressed={shown}
          aria-controls={id}
          aria-label={shown ? "Hide password" : "Show password"}
          className="absolute inset-y-1 right-1 cursor-pointer rounded-lg px-3 text-[13px] font-semibold text-accent"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
    </div>
  );
}
