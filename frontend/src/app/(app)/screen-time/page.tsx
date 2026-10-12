"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, Field, FormMessage, Meter, Stat } from "@/components/ui";
import { DayNav } from "@/components/ui/day-nav";
import { Hero, HeroBar } from "@/components/ui/hero";
import { MiniBars } from "@/components/ui/mini-bars";
import { CalGrid, LegendDot, StreakCard, streakOf } from "@/components/ui/streak";
import { useDays, useUpdateDay } from "@/features/days/api";
import { useProfile } from "@/features/profile/api";
import { formatDuration, lastDays, today } from "@/lib/dates";

function ScreenForm({ date, minutes }: { date: string; minutes: number | null }) {
  const update = useUpdateDay();
  const [hours, setHours] = useState(minutes === null ? "" : String(Math.floor(minutes / 60)));
  const [mins, setMins] = useState(minutes === null ? "" : String(minutes % 60));
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const total = Number(hours || 0) * 60 + Number(mins || 0);
    if ((!hours && !mins) || !Number.isInteger(total) || total < 0 || total > 1440) return setError("Enter the hours and minutes from your phone, for example 3 hours 20 minutes.");
    setError("");
    update.mutate({ date, patch: { screenMin: total } });
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="flex flex-wrap items-end gap-2.5">
        <Field id="screen-hours" label="Hours" type="number" inputMode="numeric" min="0" max="24" value={hours} onChange={(e) => setHours(e.target.value)} />
        <Field id="screen-mins" label="Minutes" type="number" inputMode="numeric" min="0" max="59" value={mins} onChange={(e) => setMins(e.target.value)} />
        <Button type="submit" variant="primary">
          Save
        </Button>
        {minutes !== null && (
          <Button
            onClick={() => {
              setHours("");
              setMins("");
              update.mutate({ date, patch: { screenMin: null } });
            }}
          >
            Clear
          </Button>
        )}
      </form>
      <FormMessage text={error} />
    </>
  );
}

export default function ScreenTimePage() {
  const days = useDays();
  const { data: profile } = useProfile();
  const [date, setDate] = useState(today());

  const limit = profile?.screenLimitMin ?? 180;
  const minutes = days.get(date).screenMin;
  const on = (d: string) => days.get(d).screenMin;
  const streak = streakOf((d) => {
    const m = on(d);
    return m !== null && m <= limit;
  });
  const fortnight = lastDays(14);
  const week = lastDays(7).map(on).filter((m): m is number => m !== null);
  const weekAverage = week.length ? Math.round(week.reduce((a, b) => a + b, 0) / week.length) : null;

  return (
    <>
      <Hero scene="screen" title={minutes === null ? "Phone time today" : `${formatDuration(minutes)} on your phone`}>
        <p>{minutes === null ? `Your limit is ${formatDuration(limit)} a day.` : minutes <= limit ? `Within your ${formatDuration(limit)} limit.` : `${formatDuration(minutes - limit)} over your ${formatDuration(limit)} limit.`}</p>
        <HeroBar value={minutes ?? 0} max={limit} />
      </Hero>

      <DayNav date={date} onChange={setDate} />

      <Card title="Screen time" icon="phone" aside="From your phone’s settings">
        <ScreenForm key={`${date}-${minutes}`} date={date} minutes={minutes} />
        {minutes !== null && <Meter label="Against your limit" value={minutes} target={limit} unit="min" limit />}
        <p className="text-[13px] text-muted">On Android open Settings, then Digital Wellbeing. On iPhone open Settings, then Screen Time.</p>
      </Card>

      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={weekAverage === null ? "–" : formatDuration(weekAverage)} label="Daily average, 7 days" accent />
        <Stat value={`${week.filter((m) => m <= limit).length}/7`} label="Days within limit" />
        <Stat value={formatDuration(limit)} label="Daily limit" />
      </div>

      <StreakCard
        streak={streak}
        icon="phone"
        first="First day"
        firstLong="one day within your limit"
        totalLabel="Days within limit"
        note={`A day counts when you log it and stay at or under ${formatDuration(limit)}.`}
      />

      <Card title="Last 14 days" icon="chart" aside="Hours on phone">
        <MiniBars
          values={fortnight.map((d) => (on(d) === null ? null : on(d)! / 60))}
          labels={fortnight.map((d) => String(Number(d.slice(8))))}
          unit="hours"
          name="Hours on the phone over the last 14 days"
          target={limit / 60}
        />
      </Card>

      <Card title="Last 4 weeks" icon="phone">
        <CalGrid
          onPick={setDate}
          cell={(d) => {
            const m = on(d);
            return m === null ? { tone: "miss", tip: "not logged" } : { tone: m <= limit ? "full" : "part", tip: formatDuration(m) };
          }}
          legend={
            <>
              <LegendDot tone="full">Within limit</LegendDot>
              <LegendDot tone="part">Over limit</LegendDot>
              <LegendDot tone="miss">Not logged</LegendDot>
            </>
          }
        />
      </Card>
    </>
  );
}
