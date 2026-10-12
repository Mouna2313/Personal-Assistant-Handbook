"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Field, FormMessage } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuthActions } from "@/lib/auth";

/** Reached from the emailed link: /reset#reset=<secret>. */
export default function ResetPage() {
  const router = useRouter();
  const { reset } = useAuthActions();
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // The secret is read once, then removed from the address bar and the browser history.
  useEffect(() => {
    const secret = new URLSearchParams(window.location.hash.slice(1)).get("reset") ?? "";
    setToken(secret);
    if (secret) window.history.replaceState(null, "", "/reset");
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setMessage("Password must be at least 8 characters.");
    setBusy(true);
    setMessage("");
    try {
      await reset(token ?? "", password);
      router.replace("/");
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "That did not work. Try again.");
      setBusy(false);
    }
  }

  if (token === "") {
    return (
      <>
        <p className="text-center text-muted">This page opens from the link in a password reset email. Ask for a new link from the sign-in screen.</p>
        <Link href="/login" className="self-center py-1.5 text-sm font-semibold text-accent">
          Back to sign in
        </Link>
      </>
    );
  }

  return (
    <>
      <p className="text-center text-muted">Choose a new password for your account.</p>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <Field
          id="new-password"
          label="New password"
          type="password"
          autoComplete="new-password"
          maxLength={128}
          hint="At least 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" variant="primary" disabled={busy || token === null}>
          Save new password
        </Button>
      </form>
      <FormMessage text={message} />
      <Link href="/login" className="self-center py-1.5 text-sm font-semibold text-accent">
        Back to sign in
      </Link>
    </>
  );
}
