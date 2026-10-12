"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { Button, Card, CheckRow, Chips, Empty, Field, FormMessage, IconButton, Meter, Rating, Stat, TextArea, Tile } from "@/components/ui";
import { DayNav } from "@/components/ui/day-nav";
import { Hero, HeroBar } from "@/components/ui/hero";
import { MiniBars } from "@/components/ui/mini-bars";
import { Sheet } from "@/components/ui/sheet";
import { CalGrid, LegendDot, StreakCard, streakOf } from "@/components/ui/streak";
import { TimeField } from "@/components/ui/time-field";
import {
  useActivities,
  useAddActivity,
  useExerciseLogs,
  useRemoveActivity,
  useSavePlanDay,
  useSetExercises,
  useWorkoutPlan,
  type PlanDay,
} from "@/features/activity/api";
import { gymMinutes, sleepMinutes, useDays, useUpdateDay, type DayPatch } from "@/features/days/api";
import { useProfile } from "@/features/profile/api";
import { formatDuration, lastDays, today, WEEKDAYS, weekdayOf } from "@/lib/dates";

function PlanDaySheet({ day, onClose }: { day: PlanDay; onClose: () => void }) {
  const save = useSavePlanDay();
  const [title, setTitle] = useState(day.title);
  const [text, setText] = useState(day.exercises.join("\n"));
  const exercises = text.split("\n").map((e) => e.trim()).filter(Boolean);

  return (
    <Sheet
      title={`${WEEKDAYS[day.weekday]} plan`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={save.isPending} onClick={() => save.mutate({ weekday: day.weekday, title: title.trim(), exercises }, { onSuccess: onClose })}>
            Save
          </Button>
        </>
      }
    >
      <Field id="plan-title" label="What the day is for" placeholder="Legs and glutes" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} />
      <TextArea id="plan-exercises" label="Exercises, one per line, in the order you do them" rows={8} placeholder={"Squat\nLeg press\nLeg curl"} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="text-[13px] text-muted">Leave the list empty to make this a rest day.</p>
    </Sheet>
  );
}

function AddActivity({ date, types }: { date: string; types: string[] }) {
  const add = useAddActivity();
  const [name, setName] = useState("");
  const [minutes, setMinutes] = useState("");
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const m = Number(minutes);
    if (!name.trim()) return setError("What did you do? For example Walk.");
    if (!minutes || !Number.isInteger(m) || m < 1 || m > 600) return setError("Enter how many minutes it took.");
    setError("");
    add.mutate(
      { date, name: name.trim(), minutes: m },
      {
        onSuccess: () => {
          setName("");
          setMinutes("");
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {types.length > 0 && <Chips label="Your activities" options={types.map((t) => ({ value: t, label: t }))} value={name} onToggle={setName} />}
      <div className="flex flex-wrap items-end gap-2.5">
        <Field id="act-name" label="Activity" placeholder="Walk" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <Field id="act-min" label="Minutes" type="number" inputMode="numeric" min="1" max="600" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        <Button type="submit" variant="primary" disabled={add.isPending}>
          Add
        </Button>
      </div>
      <FormMessage text={error} />
    </form>
  );
}

export default function ActivityPage() {
  const { data: plan = [] } = useWorkoutPlan();
  const { data: logs = [] } = useExerciseLogs();
  const { data: activities = [] } = useActivities();
  const { data: profile } = useProfile();
  const days = useDays();
  const updateDay = useUpdateDay();
  const setExercises = useSetExercises();
  const removeActivity = useRemoveActivity();

  const [date, setDate] = useState(today());
  const [editing, setEditing] = useState<PlanDay | null>(null);

  const day = days.get(date);
  const set = (patch: DayPatch) => updateDay.mutate({ date, patch });
  const planFor = (d: string) => plan.find((p) => p.weekday === weekdayOf(d));
  const todayPlan = planFor(date);
  const exercises = todayPlan?.exercises ?? [];
  const isRest = (d: string) => (planFor(d)?.exercises.length ?? 0) === 0;
  const logOn = (d: string) => logs.filter((l) => l.date === d);
  const dayLogs = logOn(date);
  const entry = (name: string) => dayLogs.find((l) => l.name === name);
  const doneCount = exercises.filter((name) => entry(name)?.done).length;
  const cardioMin = day.cardioMin ?? profile?.cardioMinutes ?? 15;
  const stepTarget = profile?.stepTarget ?? 10000;
  const dayActivities = activities.filter((a) => a.date === date);

  /** The weight last used for an exercise before this day, as a hint. */
  const lastKg = (name: string) => logs.findLast((l) => l.name === name && l.date < date && l.kg !== null)?.kg ?? null;

  const trained = (d: string) => days.get(d).cardioDone || logOn(d).some((l) => l.done);
  const active = (d: string) => trained(d) || activities.some((a) => a.date === d);
  const minutesOn = (d: string) => {
    const log = days.get(d);
    const gym = gymMinutes(log) ?? (trained(d) ? (log.cardioDone ? (log.cardioMin ?? 15) : 0) + (logOn(d).some((l) => l.done) ? 45 : 0) : 0);
    return gym + activities.filter((a) => a.date === d).reduce((sum, a) => sum + a.minutes, 0);
  };
  // A planned rest day does not break the streak.
  const streak = streakOf(active, isRest);
  const fortnight = lastDays(14);
  const week = lastDays(7);

  const slept = sleepMinutes(day);
  const advice =
    day.flow === "heavy"
      ? "Heavy flow today: go lighter if you need to. A walk still counts."
      : (day.soreness ?? 0) >= 4
        ? "You rated soreness high. Train easy today or take the rest."
        : slept !== null && slept < 360
          ? "Short sleep last night. Keep the session easy and skip adding weight."
          : isRest(date)
            ? "Rest day. A relaxed walk and some stretching is enough."
            : "";

  return (
    <>
      <Hero scene="activity" title={exercises.length ? todayPlan?.title || "Gym day" : "Rest day"}>
        <p>
          {exercises.length ? `${doneCount} of ${exercises.length} exercises done. ` : ""}
          {day.steps !== null ? `${day.steps.toLocaleString("en-IN")} steps. ` : ""}
          {minutesOn(date) > 0 ? `${formatDuration(minutesOn(date))} active.` : ""}
        </p>
        {exercises.length > 0 && <HeroBar value={doneCount + (day.cardioDone ? 1 : 0)} max={exercises.length + 1} />}
      </Hero>

      <DayNav date={date} onChange={setDate} />

      {advice && <p className="rounded-xl bg-accent-soft px-3.5 py-3 text-[13px] font-medium text-ink">{advice}</p>}

      <Card title={exercises.length ? `Gym: ${todayPlan?.title || WEEKDAYS[weekdayOf(date)]}` : "Gym"} icon="gym" aside={exercises.length ? `${doneCount} of ${exercises.length}` : "Rest day"}>
        <div className="flex flex-col">
          <CheckRow
            done={day.cardioDone}
            onToggle={() => set({ cardioDone: !day.cardioDone, cardioMin: day.cardioDone ? day.cardioMin : cardioMin })}
            lead={<Tile icon="walk" color="#D6457F" />}
            title="Cardio"
            sub={`${cardioMin} minutes`}
          />
          {exercises.map((name) => {
            const e = entry(name);
            const hint = lastKg(name);
            return (
              <CheckRow
                key={name}
                done={!!e?.done}
                onToggle={() => setExercises.mutate({ date, entries: [{ name, done: !e?.done, kg: e?.kg ?? null }] })}
                lead={<Tile icon="gym" seed={name} />}
                title={name}
                aside={
                  <>
                    <a
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} proper form`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-none text-[12px] font-semibold text-accent underline"
                      aria-label={`Watch how to do ${name}`}
                    >
                      How
                    </a>
                  <label className="flex w-[64px] flex-none flex-col text-[11px] font-semibold text-muted">
                    kg
                    <input
                      key={`${date}-${e?.kg ?? ""}`}
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0"
                      max="1000"
                      aria-label={`Weight used for ${name}, in kg`}
                      placeholder={hint === null ? "" : String(hint)}
                      defaultValue={e?.kg ?? ""}
                      onBlur={(ev) => {
                        const kg = ev.target.value.trim() ? Number(ev.target.value) : null;
                        if (kg !== (e?.kg ?? null) && (kg === null || (Number.isFinite(kg) && kg >= 0 && kg <= 1000))) setExercises.mutate({ date, entries: [{ name, done: !!e?.done, kg }] });
                      }}
                      className="min-h-10 w-full rounded-lg border border-line bg-bg px-2 text-base font-medium text-ink"
                    />
                  </label>
                  </>
                }
              />
            );
          })}
        </div>
        {exercises.length === 0 && <Empty>No exercises are planned for {WEEKDAYS[weekdayOf(date)]}. You can change the week below.</Empty>}
        {exercises.length > 0 && doneCount < exercises.length && (
          <Button block onClick={() => setExercises.mutate({ date, entries: exercises.map((name) => ({ name, done: true, kg: entry(name)?.kg ?? null })) })}>
            <Icon name="check" className="size-[18px]" />
            Mark the whole workout as done
          </Button>
        )}
        <div className="flex flex-wrap gap-2.5">
          <TimeField label="Started" value={day.gymStart} fallback="05:30" onChange={(gymStart) => set({ gymStart })} />
          <TimeField label="Finished" value={day.gymEnd} fallback="07:30" onChange={(gymEnd) => set({ gymEnd })} />
        </div>
        {gymMinutes(day) !== null && <p className="text-center text-[13px] text-muted">In the gym for {formatDuration(gymMinutes(day)!)}.</p>}
      </Card>

      <Card title="Steps" icon="walk" aside={`Target ${stepTarget.toLocaleString("en-IN")}`}>
        <Field
          key={`${date}-${day.steps}`}
          id="steps"
          label="Steps today, from your phone or watch"
          type="number"
          inputMode="numeric"
          min="0"
          max="200000"
          defaultValue={day.steps ?? ""}
          hint="Saves when you leave the box."
          onBlur={(e) => {
            const steps = e.target.value.trim() ? Math.round(Number(e.target.value)) : null;
            if (steps !== day.steps && (steps === null || (steps >= 0 && steps <= 200000))) set({ steps });
          }}
        />
        <Meter label="Against your target" value={day.steps ?? 0} target={stepTarget} unit="steps" />
      </Card>

      <Card title="Other activity" icon="plus" aside="Walks, yoga, sport">
        {dayActivities.length > 0 && (
          <ul className="flex flex-col">
            {dayActivities.map((a) => (
              <li key={a.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                <Tile icon="walk" seed={a.name} />
                <span className="min-w-0 flex-1 font-semibold">{a.name}</span>
                <span className="tabular-nums text-muted">{a.minutes} min</span>
                <IconButton icon="trash" label={`Remove ${a.name}`} danger onClick={() => removeActivity.mutate(a.id)} />
              </li>
            ))}
          </ul>
        )}
        <AddActivity date={date} types={profile?.activityTypes ?? []} />
      </Card>

      <Card title="How the body feels" icon="heart">
        <Rating label="Muscle soreness" value={day.soreness} onChange={(soreness) => set({ soreness })} low="None" high="Very sore" />
      </Card>

      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={`${week.filter(trained).length}/${profile?.gymSessionsPerWeek ?? 6}`} label="Gym days, 7 days" accent />
        <Stat value={formatDuration(week.reduce((sum, d) => sum + minutesOn(d), 0))} label="Active time, 7 days" />
        <Stat
          value={(() => {
            const counts = week.map((d) => days.get(d).steps).filter((s): s is number => s !== null);
            return counts.length ? Math.round(counts.reduce((a, b) => a + b, 0) / counts.length).toLocaleString("en-IN") : "–";
          })()}
          label="Average steps"
        />
      </div>

      <StreakCard streak={streak} icon="gym" first="First day" firstLong="one active day" totalLabel="Active days" note="A day counts with any exercise, cardio or other activity. Planned rest days do not break the streak." />

      <Card title="Last 14 days" icon="chart" aside="Active minutes">
        <MiniBars values={fortnight.map((d) => minutesOn(d) || null)} labels={fortnight.map((d) => String(Number(d.slice(8))))} unit="minutes" name="Active minutes over the last 14 days" />
      </Card>

      <Card title="Last 4 weeks" icon="gym">
        <CalGrid
          onPick={setDate}
          cell={(d) => (trained(d) ? { tone: "full", tip: "gym" } : active(d) ? { tone: "part", tip: "other activity" } : isRest(d) ? { tone: "none", tip: "rest day" } : { tone: "miss", tip: "nothing logged" })}
          legend={
            <>
              <LegendDot tone="full">Gym</LegendDot>
              <LegendDot tone="part">Other activity</LegendDot>
              <LegendDot tone="none">Rest day</LegendDot>
              <LegendDot tone="miss">Missed</LegendDot>
            </>
          }
        />
      </Card>

      <Card title="Your week" icon="edit" aside="Tap a day to change it">
        <ul className="flex flex-col">
          {[1, 2, 3, 4, 5, 6, 0].map((weekday) => {
            const p = plan.find((x) => x.weekday === weekday) ?? { weekday, title: "", exercises: [] };
            return (
              <li key={weekday} className="border-t border-line first:border-t-0">
                <button type="button" onClick={() => setEditing(p)} className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left">
                  <span className={`inline-flex size-10 flex-none items-center justify-center rounded-xl text-[13px] font-bold ${p.exercises.length ? "bg-accent-soft text-accent" : "bg-track text-muted"}`}>
                    {WEEKDAYS[weekday].slice(0, 3)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{p.exercises.length ? p.title || "Gym day" : "Rest day"}</span>
                    <span className="block truncate text-[13px] text-muted">{p.exercises.join(", ") || "No exercises"}</span>
                  </span>
                  <Icon name="edit" className="size-[18px] flex-none text-muted" />
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      {editing && <PlanDaySheet day={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
