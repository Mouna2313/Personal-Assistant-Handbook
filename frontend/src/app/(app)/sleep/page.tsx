"use client";

import { useState } from "react";
import { Card, Chips, Rating, Stat, TextArea } from "@/components/ui";
import { DayNav } from "@/components/ui/day-nav";
import { Hero, HeroBar } from "@/components/ui/hero";
import { MiniBars } from "@/components/ui/mini-bars";
import { CalGrid, LegendDot, StreakCard, streakOf } from "@/components/ui/streak";
import { TimeField } from "@/components/ui/time-field";
import { sleepMinutes, useDays, useUpdateDay, type DayPatch } from "@/features/days/api";
import { useProfile } from "@/features/profile/api";
import { addDays, clockMinutes, formatDay, formatDuration, formatTime, lastDays, today } from "@/lib/dates";

const MOODS = ["happy", "calm", "motivated", "tired", "sad", "anxious", "stressed", "angry"].map((m) => ({ value: m, label: m.charAt(0).toUpperCase() + m.slice(1) }));

const average = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

export default function SleepPage() {
  const days = useDays();
  const { data: profile } = useProfile();
  const update = useUpdateDay();
  const [date, setDate] = useState(today());

  const day = days.get(date);
  const set = (patch: DayPatch) => update.mutate({ date, patch });
  const target = profile?.sleepHours ?? 7;
  const minutes = sleepMinutes(day);
  const hoursOn = (d: string) => {
    const m = sleepMinutes(days.get(d));
    return m === null ? null : m / 60;
  };
  const met = (d: string) => (hoursOn(d) ?? 0) >= target;
  const streak = streakOf(met);

  const fortnight = lastDays(14);
  const week = lastDays(7).map(hoursOn).filter((h): h is number => h !== null);
  const weekAverage = average(week);
  // Bed times after midnight belong to the same night, so they are counted as past 24:00.
  const bedTimes = lastDays(7)
    .map((d) => days.get(d).bedTime)
    .filter((t): t is string => !!t)
    .map((t) => (clockMinutes(t) < 720 ? clockMinutes(t) + 1440 : clockMinutes(t)));
  const bedAverage = average(bedTimes);
  const bedText = bedAverage === null ? "–" : formatTime(`${String(Math.floor((bedAverage % 1440) / 60)).padStart(2, "0")}:${String(Math.round(bedAverage % 60) % 60).padStart(2, "0")}`);

  // Does a stressful day cost sleep? Compare the nights after high-stress and low-stress days.
  const after = (test: (stress: number) => boolean) =>
    average(
      lastDays(60)
        .filter((d) => {
          const stress = days.get(addDays(d, -1)).stress;
          return stress !== null && test(stress);
        })
        .map(hoursOn)
        .filter((h): h is number => h !== null),
    );
  const tense = after((s) => s >= 4);
  const easy = after((s) => s <= 2);

  return (
    <>
      <Hero scene="night" title={minutes === null ? "How did you sleep?" : `You slept ${formatDuration(minutes)}`}>
        <p>
          Your target is {target} hours, in bed by {formatTime(profile?.bedTime ?? "21:30")} and up at {formatTime(profile?.wakeTime ?? "04:30")}.
        </p>
        <HeroBar value={minutes ?? 0} max={target * 60} />
      </Hero>

      <DayNav date={date} onChange={setDate} />

      <Card title="The night" icon="moon" aside={date === today() ? "Last night" : formatDay(date)}>
        <div className="flex flex-wrap gap-2.5">
          <TimeField label="Fell asleep" value={day.bedTime} fallback={profile?.bedTime ?? "21:30"} onChange={(bedTime) => set({ bedTime })} />
          <TimeField label="Woke up" value={day.wakeTime} fallback={profile?.wakeTime ?? "04:30"} onChange={(wakeTime) => set({ wakeTime })} />
        </div>
        {minutes !== null && (
          <p className={`rounded-xl px-3 py-2.5 text-center text-sm font-semibold ${minutes >= target * 60 ? "bg-accent-soft text-accent" : "bg-bg text-ink"}`}>
            {minutes >= target * 60 ? `Target met: ${formatDuration(minutes)}.` : `${formatDuration(minutes)}, which is ${formatDuration(target * 60 - minutes)} short of your target.`}
          </p>
        )}
        <Rating label="How rested do you feel?" value={day.sleepQuality} onChange={(sleepQuality) => set({ sleepQuality })} low="Worn out" high="Fully rested" />
      </Card>

      <Card title="Diary" icon="edit" aside="Mood and stress">
        <Chips label="Mood" options={MOODS} value={day.mood} onToggle={(m) => set({ mood: day.mood === m ? null : m })} />
        <Rating label="Stress today" value={day.stress} onChange={(stress) => set({ stress })} low="Calm" high="Very stressed" />
        <Rating label="Energy today" value={day.energy} onChange={(energy) => set({ energy })} low="Drained" high="Full of energy" />
        <TextArea
          key={`${date}-${day.journal === null}`}
          id="journal"
          label="What is on your mind?"
          placeholder="A few lines about the day. It saves when you leave the box."
          defaultValue={day.journal ?? ""}
          maxLength={8000}
          onBlur={(e) => {
            const text = e.target.value.trim();
            if (text !== (day.journal ?? "")) set({ journal: text || null });
          }}
        />
      </Card>

      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={weekAverage === null ? "–" : weekAverage.toFixed(1)} label="Average hours, 7 nights" accent />
        <Stat value={bedText} label="Usual bed time" />
        <Stat value={`${week.filter((h) => h >= target).length}/7`} label="Nights at target" />
      </div>

      <StreakCard
        streak={streak}
        icon="moon"
        first="First night"
        firstLong="one night at your target"
        totalLabel="Nights at target"
        note={`A night counts when you sleep ${target} hours or more.`}
      />

      <Card title="Last 14 nights" icon="chart" aside="Hours asleep">
        <MiniBars values={fortnight.map(hoursOn)} labels={fortnight.map((d) => String(Number(d.slice(8))))} unit="hours" name="Hours asleep over the last 14 nights" target={target} />
        {tense !== null && easy !== null && (
          <p className="text-center text-[13px] text-muted">
            After stressful days you sleep {tense.toFixed(1)} hours on average, and {easy.toFixed(1)} hours after calm ones.
          </p>
        )}
      </Card>

      <Card title="Last 4 weeks" icon="moon">
        <CalGrid
          onPick={setDate}
          cell={(d) => {
            const h = hoursOn(d);
            return h === null ? { tone: "miss", tip: "not logged" } : { tone: h >= target ? "full" : "part", tip: `${h.toFixed(1)} hours` };
          }}
          legend={
            <>
              <LegendDot tone="full">At target</LegendDot>
              <LegendDot tone="part">Short night</LegendDot>
              <LegendDot tone="miss">Not logged</LegendDot>
            </>
          }
        />
      </Card>
    </>
  );
}
