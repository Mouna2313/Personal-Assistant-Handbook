"use client";

import Link from "next/link";
import { SECTIONS } from "@/components/app-shell";
import { Icon } from "@/components/icons";
import { Card } from "@/components/ui";
import { useWeights } from "@/features/weight/api";
import { firstName, useMe } from "@/lib/auth";

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export default function TodayPage() {
  const { data: me } = useMe();
  const { data: weights } = useWeights();
  const latest = weights?.at(-1);
  const name = firstName(me);

  return (
    <>
      <div className="flex min-h-[188px] flex-col justify-end gap-2 rounded-[20px] bg-[linear-gradient(140deg,#4A1D5C,#A93670_60%,#F0907F)] p-[18px] text-white">
        <h2 className="text-[23px] font-bold">
          {greeting()}
          {name && `, ${name}`}
        </h2>
        <p className="text-[#F1E6F2]">{latest ? `Latest weigh-in: ${latest.kg} kg.` : "Add your first weigh-in under Body and weight."}</p>
      </div>

      <Card title="Sections" icon="home" aside="New app, in progress">
        <p className="text-[13px] text-muted">
          Daybook is moving to this new app one section at a time. Sections marked “Classic app” still work in the original version, with all your existing data.
        </p>
        <ul className="flex flex-col">
          {SECTIONS.filter((s) => s.href !== "/").map((s) => (
            <li key={s.href} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
              <span className="inline-flex size-9 flex-none items-center justify-center rounded-[11px] bg-accent-soft text-accent">
                <Icon name={s.icon} className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1 font-semibold">{s.label}</span>
              {s.ready ? (
                <Link href={s.href} className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-on-accent">
                  Open
                </Link>
              ) : (
                <span className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-muted">Classic app</span>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
