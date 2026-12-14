"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AppShell } from "@/components/app-shell";
import { useMe } from "@/lib/auth";

/** Everything under (app) needs a signed-in person. Signed-out visitors are sent to the sign-in screen. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { data: me, isPending, isError } = useMe();

  useEffect(() => {
    // An emailed reset link lands here first; the reset screen takes over, so do not redirect past it.
    // The address's ?signin=... (from Google) is kept, so the sign-in screen can say what happened.
    if (me === null && !window.location.hash.startsWith("#reset=")) router.replace(`/login${window.location.search}`);
  }, [me, router]);

  if (isError) return <p className="p-6 text-center text-muted">The server could not be reached. Check your connection and reload.</p>;
  if (isPending || !me) return <p className="p-6 text-center text-muted">Loading your log…</p>;
  return <AppShell me={me}>{children}</AppShell>;
}
