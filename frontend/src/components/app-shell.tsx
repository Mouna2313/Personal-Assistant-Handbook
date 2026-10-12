"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { firstName, useAuthActions, type Me } from "@/lib/auth";
import { Icon, type IconName } from "./icons";

interface Section {
  href: string;
  label: string;
  icon: IconName;
  /** Built in this app. Sections without it still live in the classic app. */
  ready?: boolean;
}

// The order here is the order of the side menu.
export const SECTIONS: Section[] = [
  { href: "/", label: "Today", icon: "home", ready: true },
  { href: "/body", label: "Body and weight", icon: "scale", ready: true },
  { href: "/food", label: "Food", icon: "food", ready: true },
  { href: "/activity", label: "Activity", icon: "gym", ready: true },
  { href: "/sleep", label: "Sleep", icon: "moon", ready: true },
  { href: "/care", label: "Self care", icon: "heart", ready: true },
  { href: "/books", label: "Books", icon: "book", ready: true },
  { href: "/cycle", label: "Cycle", icon: "drop" },
  { href: "/medicines", label: "Medicines", icon: "pill" },
  { href: "/screen-time", label: "Screen time", icon: "phone", ready: true },
  { href: "/progress", label: "Progress", icon: "chart" },
  { href: "/plan", label: "Plan and goals", icon: "target", ready: true },
];

const TABS: Section[] = [
  { href: "/", label: "Today", icon: "home" },
  { href: "/body", label: "Body", icon: "scale" },
];

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const saved = document.documentElement.dataset.theme;
    setDark(saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);
  const toggle = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("daybook-theme", next);
    } catch {
      /* private browsing: the choice lasts for this visit only */
    }
    setDark(!dark);
  };
  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-xl border border-line bg-surface"
    >
      <Icon name={dark ? "sun" : "moon"} />
    </button>
  );
}

function Drawer({ me, open, onClose }: { me: Me; open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuthActions();
  if (!open) return null;

  const signOut = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <div className="fixed inset-0 z-40 bg-[rgba(15,8,22,.55)]" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="All sections"
        onClick={(e) => e.stopPropagation()}
        className="absolute inset-y-0 left-0 flex w-[min(300px,84%)] flex-col gap-1 overflow-y-auto bg-surface px-3.5 pb-4 pt-[calc(16px+env(safe-area-inset-top,0px))] shadow-2xl"
      >
        <div className="mb-2 flex items-center justify-between">
          <b className="font-display text-[19px]">{firstName(me) ? `${firstName(me)}’s Daybook` : "Daybook"}</b>
          <button onClick={onClose} aria-label="Close menu" className="inline-flex size-11 cursor-pointer items-center justify-center rounded-xl text-muted">
            <Icon name="close" />
          </button>
        </div>
        {SECTIONS.map((s) => {
          const active = s.href === "/" ? pathname === "/" : pathname.startsWith(s.href);
          const cls = `flex w-full items-center gap-3 rounded-xl p-3 text-left text-[15px] font-semibold ${active ? "bg-accent-soft text-accent" : "text-ink"}`;
          return s.ready ? (
            <Link key={s.href} href={s.href} onClick={onClose} className={cls} aria-current={active ? "page" : undefined}>
              <Icon name={s.icon} className={`size-5 flex-none ${active ? "" : "text-muted"}`} />
              {s.label}
            </Link>
          ) : (
            <span key={s.href} className="flex w-full items-center gap-3 rounded-xl p-3 text-[15px] font-semibold text-muted">
              <Icon name={s.icon} className="size-5 flex-none" />
              {s.label}
              <span className="ml-auto text-[11px] font-semibold">Classic app</span>
            </span>
          );
        })}
        <span className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Account</span>
        <p className="break-all px-3 pb-1 text-[13px] text-muted">
          {me.email}
          {!me.emailVerified && " (not confirmed)"}
        </p>
        <button onClick={signOut} className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-3 text-left text-[15px] font-semibold">
          <Icon name="out" className="size-5 flex-none text-muted" />
          Sign out
        </button>
      </aside>
    </div>
  );
}

/** The frame around every signed-in screen: header, side menu and bottom tab bar. */
export function AppShell({ me, children }: { me: Me; children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const title = firstName(me) ? `${firstName(me)}’s Daybook` : "Daybook";

  return (
    <>
      <div className="mx-auto max-w-[720px] px-4 pb-[calc(92px+env(safe-area-inset-bottom,0px))]">
        <header className="sticky top-[env(safe-area-inset-top,0px)] z-10 flex items-center gap-3 bg-bg py-3">
          <button
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-xl border border-line bg-surface"
          >
            <Icon name="menu" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-[21px] font-bold tracking-tight">{title}</h1>
          <ThemeToggle />
        </header>
        <main className="flex flex-col gap-4 pt-1">{children}</main>
      </div>

      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-20 flex justify-center border-t border-line bg-surface px-2 pb-[calc(6px+env(safe-area-inset-bottom,0px))] pt-1.5"
      >
        {TABS.map((t) => {
          const active = t.href === "/" ? pathname === "/" : pathname.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`flex max-w-44 flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1 text-[11px] font-semibold tracking-wide ${active ? "text-accent" : "text-muted"}`}
            >
              <span className={`rounded-full px-3 py-1 ${active ? "bg-accent-soft" : ""}`}>
                <Icon name={t.icon} className="size-[22px]" />
              </span>
              {t.label}
            </Link>
          );
        })}
        <button
          onClick={() => setMenuOpen(true)}
          aria-haspopup="dialog"
          className="flex max-w-44 flex-1 cursor-pointer flex-col items-center gap-0.5 rounded-xl px-0.5 py-1 text-[11px] font-semibold tracking-wide text-muted"
        >
          <span className="rounded-full px-3 py-1">
            <Icon name="menu" className="size-[22px]" />
          </span>
          More
        </button>
      </nav>

      <Drawer me={me} open={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}
