"use client";

import { useState } from "react";
import { Card, Chips, Empty, Group, Stat, TextArea } from "@/components/ui";
import { DayNav } from "@/components/ui/day-nav";
import { Hero } from "@/components/ui/hero";
import { MiniBars } from "@/components/ui/mini-bars";
import { CalGrid, LegendDot } from "@/components/ui/streak";
import { classify, cycleInfo, FLOWS, PHASE_COLOR, PHASE_LABEL, SYMPTOMS } from "@/features/cycle/logic";
import { useDays, useUpdateDay, type DayPatch } from "@/features/days/api";
import { useMedicines } from "@/features/medicines/api";
import { useProfile } from "@/features/profile/api";
import { diffDays, formatDay, today } from "@/lib/dates";

const FLOW_OPTIONS = FLOWS.map((f) => ({ value: f.value as string, label: f.label }));
const SYMPTOM_OPTIONS = SYMPTOMS.map((s) => ({ value: s, label: s }));

export default function CyclePage() {
  const days = useDays();
  const { data: profile } = useProfile();
  const { data: medicines = [] } = useMedicines();
  const update = useUpdateDay();
  const [date, setDate] = useState(today());

  const day = days.get(date);
  const set = (patch: DayPatch) => update.mutate({ date, patch });
  const info = cycleInfo(days.list, profile?.cycleLength ?? 28, profile?.periodLength ?? 5);
  const now = classify(today(), days.get(today()).flow, info);
  const hormonal = medicines.some((m) => m.hormonal && !m.paused && !m.archivedOn);

  const title = !info.last ? "Track your cycle" : info.inPeriod ? `Period, day ${diffDays(info.last.start, today()) + 1}` : `Cycle day ${info.day}`;
  const nextText =
    info.toNext === undefined
      ? "Log the first day of your period and the estimates start from there."
      : info.inPeriod
        ? `Next period expected around ${formatDay(info.next!, { day: "numeric", month: "long" })}.`
        : info.toNext > 0
          ? `Next period in about ${info.toNext} ${info.toNext === 1 ? "day" : "days"}, around ${formatDay(info.next!, { day: "numeric", month: "long" })}.`
          : info.toNext === 0
            ? "Your period is expected today."
            : `Your period is ${-info.toNext} ${info.toNext === -1 ? "day" : "days"} later than expected.`;

  const cycles = info.periods.filter((p) => p.length !== undefined).slice(-8);

  return (
    <>
      <Hero scene="cycle" title={title}>
        {now && info.last && <p className="font-semibold text-white">{PHASE_LABEL[now.phase]}</p>}
        <p>{nextText}</p>
      </Hero>

      <DayNav date={date} onChange={setDate} />

      <Card title="Log this day" icon="drop" aside={formatDay(date)}>
        <Group label="Flow">
          <Chips label="Flow" options={FLOW_OPTIONS} value={day.flow} onToggle={(f) => set({ flow: day.flow === f ? null : f })} />
        </Group>
        <Group label="Symptoms">
          <Chips label="Symptoms" options={SYMPTOM_OPTIONS} value={day.symptoms} onToggle={(s) => set({ symptoms: day.symptoms.includes(s) ? day.symptoms.filter((x) => x !== s) : [...day.symptoms, s] })} />
        </Group>
        <TextArea
          key={`${date}-${day.cycleNote === null}`}
          id="cycle-note"
          label="Note"
          rows={2}
          maxLength={1000}
          placeholder="Anything worth remembering. It saves when you leave the box."
          defaultValue={day.cycleNote ?? ""}
          onBlur={(e) => {
            const text = e.target.value.trim();
            if (text !== (day.cycleNote ?? "")) set({ cycleNote: text || null });
          }}
        />
        <p className="text-[13px] text-muted">Tap the chosen flow again to clear it. Spotting alone does not start a new period.</p>
      </Card>

      <Card title="Calendar" icon="drop" aside="Tap a past day to log it">
        <CalGrid
          weeks={4}
          ahead={2}
          onPick={setDate}
          cell={(d) => {
            const c = classify(d, days.get(d).flow, info);
            if (!c) return { tone: "none", tip: "no estimate yet" };
            const tip = `${PHASE_LABEL[c.phase]}${c.day ? `, cycle day ${c.day}` : ""}`;
            if (c.phase === "predicted") return { tip, style: { border: "2px dashed var(--accent)", color: "var(--accent)" } };
            if (c.phase === "follicular") return { tip, style: { background: "var(--track)", color: "var(--ink)" } };
            return { tip, style: { background: PHASE_COLOR[c.phase], color: c.phase === "period" ? "var(--on-accent)" : "#fff" } };
          }}
          legend={
            <>
              <LegendDot color="var(--accent)">Period</LegendDot>
              <LegendDot color={PHASE_COLOR.fertile}>Fertile window</LegendDot>
              <LegendDot color={PHASE_COLOR.luteal}>Luteal</LegendDot>
              <LegendDot color={PHASE_COLOR.pms}>Days before period</LegendDot>
            </>
          }
        />
        <p className="text-center text-[13px] text-muted">Dashed days are when the next period is expected. Everything except logged period days is an estimate.</p>
      </Card>

      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={info.average} label="Cycle length (days)" accent />
        <Stat value={info.averagePeriod} label="Period length (days)" />
        <Stat value={info.spread === null ? "–" : `±${info.spread.toFixed(1)}`} label="Variation (days)" />
      </div>

      {hormonal && (
        <p className="rounded-xl bg-accent-soft px-3.5 py-3 text-[13px] text-ink">
          You take a hormonal medicine, which sets the timing of your bleed. The fertile window and ovulation estimates here assume a natural cycle, so treat them as a rough guide only.
        </p>
      )}

      <Card title="Past cycles" icon="chart">
        {cycles.length === 0 ? (
          <Empty>After two periods are logged, the length of each cycle is charted here.</Empty>
        ) : (
          <MiniBars values={cycles.map((p) => p.length!)} labels={cycles.map((p) => formatDay(p.start, { day: "numeric", month: "short" }))} unit="days" name="Length of past cycles" />
        )}
        {info.periods.length > 0 && (
          <ul className="flex flex-col">
            {[...info.periods].reverse().slice(0, 8).map((p) => (
              <li key={p.start} className="flex items-center justify-between gap-3 border-t border-line py-2 text-sm first:border-t-0">
                <span className="font-semibold">{formatDay(p.start, { day: "numeric", month: "short", year: "numeric" })}</span>
                <span className="tabular-nums text-muted">
                  {diffDays(p.start, p.end) + 1} day period{p.length ? ` · ${p.length} day cycle` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
