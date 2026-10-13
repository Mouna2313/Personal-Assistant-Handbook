"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Field, FormMessage } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuthActions, useAuthOptions, useMe } from "@/lib/auth";

type Mode = "in" | "up" | "forgot";

const SUBMIT_LABEL: Record<Mode, string> = { in: "Sign in", up: "Create account", forgot: "Send reset link" };

export default function LoginPage() {
  const router = useRouter();
  const { data: me } = useMe();
  const { data: options } = useAuthOptions();
  const { login, register, forgot } = useAuthActions();

  const [mode, setMode] = useState<Mode>("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<{ text: string; ok?: boolean }>({ text: "" });
  const [busy, setBusy] = useState(false);

  // Already signed in: go straight to the app.
  useEffect(() => {
    if (me) router.replace("/");
  }, [me, router]);

  // Google sends people back with ?signin=... when sign-in was cancelled or refused.
  useEffect(() => {
    const why = new URLSearchParams(window.location.search).get("signin");
    if (!why) return;
    setMessage({
      text:
        why === "denied" ? "That Google account is not allowed to use this app." : why === "cancelled" ? "Sign-in was cancelled." : "Sign-in did not go through. Try again.",
    });
  }, []);

  // Each form starts empty, so nothing typed for one carries over into another.
  const switchTo = (next: Mode) => {
    setMode(next);
    setName("");
    setEmail("");
    setPassword("");
    setMessage({ text: "" });
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return setMessage({ text: "Enter your email." });
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMessage({ text: "Enter your full email address, for example name@gmail.com." });
    if (mode !== "forgot" && !password) return setMessage({ text: "Enter your password." });
    if (mode === "up" && password.length < 8) return setMessage({ text: "Password must be at least 8 characters." });

    setBusy(true);
    setMessage({ text: "" });
    try {
      if (mode === "in") await login(email.trim(), password);
      else if (mode === "up") await register(name.trim(), email.trim(), password);
      else {
        await forgot(email.trim());
        setMessage({ text: "If that email has an account, a reset link is on its way. It works for one hour.", ok: true });
      }
    } catch (err) {
      setMessage({ text: err instanceof ApiError ? err.message : "That did not work. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="text-center text-muted">Your private log for food, activity, sleep, self care, reading and health.</p>

      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        {mode === "forgot" ? (
          <p className="text-center text-[13px] text-muted">Enter your email and we will send you a link to choose a new password.</p>
        ) : (
          <div role="group" aria-label="Sign in or create an account" className="grid grid-cols-2 gap-1.5">
            {(["in", "up"] as const)
              .filter((m) => m === "in" || options?.registration !== false)
              .map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => switchTo(m)}
                  className={`h-10 cursor-pointer rounded-xl border text-xs font-bold ${mode === m ? "border-accent bg-accent text-on-accent" : "border-line bg-bg text-ink"}`}
                >
                  {m === "in" ? "Sign in" : "Create account"}
                </button>
              ))}
          </div>
        )}

        {mode === "up" && <Field id="name" label="Your name" autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}
        <Field id="email" label="Email" type="email" inputMode="email" autoComplete="username" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== "forgot" && (
          <Field
            id="password"
            label="Password"
            type="password"
            autoComplete={mode === "up" ? "new-password" : "current-password"}
            maxLength={128}
            hint={mode === "up" ? "At least 8 characters." : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}

        <Button type="submit" variant="primary" disabled={busy}>
          {SUBMIT_LABEL[mode]}
        </Button>
        {mode === "in" && (
          <button type="button" onClick={() => switchTo("forgot")} className="cursor-pointer self-center py-1.5 text-sm font-semibold text-accent">
            Forgot password?
          </button>
        )}
        {mode === "forgot" && (
          <button type="button" onClick={() => switchTo("in")} className="cursor-pointer self-center py-1.5 text-sm font-semibold text-accent">
            Back to sign in
          </button>
        )}
      </form>

      <FormMessage text={message.text} ok={message.ok} />

      {options?.google && (
        <>
          <div className="flex items-center gap-3 text-[13px] text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</div>
          {/* A plain link, so the browser does a full page load: Google sign-in is a redirect handled by the API. */}
          <a href="/api/auth/google" className="flex min-h-12 items-center justify-center gap-2.5 rounded-xl border border-line bg-surface text-[15px] font-semibold hover:bg-bg">
            <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5">
              <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.6 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
              <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.9-6.2z" />
              <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
            </svg>
            Continue with Google
          </a>
        </>
      )}
    </>
  );
}
