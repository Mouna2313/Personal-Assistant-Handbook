"use client";

import { useState, type FormEvent } from "react";
import { useToast } from "@/app/providers";
import { Button, Card, Field, FormMessage, Stat, TextArea } from "@/components/ui";
import { TimeField } from "@/components/ui/time-field";
import { useProfile, useUpdateProfile, type Profile } from "@/features/profile/api";
import { useWeights } from "@/features/weight/api";
import { diffDays, today } from "@/lib/dates";

type NumberKey = {
  [K in keyof Profile]: Profile[K] extends number | null ? K : never;
}[keyof Profile];

/** One number box of the form: its label, limits, and whether it may be left empty. */
interface NumberSpec {
  key: NumberKey;
  label: string;
  min: number;
  max: number;
  step?: string;
  optional?: boolean;
}

const ABOUT: NumberSpec[] = [
  { key: "heightCm", label: "Height (cm)", min: 80, max: 250, optional: true },
  { key: "birthYear", label: "Year of birth", min: 1900, max: 2100, optional: true },
];
const GOAL: NumberSpec[] = [
  { key: "startWeightKg", label: "Starting weight (kg)", min: 20, max: 400, step: "0.1", optional: true },
  { key: "goalWeightKg", label: "Goal weight (kg)", min: 20, max: 400, step: "0.1", optional: true },
];
const DAILY: NumberSpec[] = [
  { key: "calorieTarget", label: "Calories (kcal)", min: 600, max: 6000 },
  { key: "proteinTarget", label: "Protein (g)", min: 0, max: 400 },
  { key: "waterGlasses", label: "Water (glasses)", min: 1, max: 40 },
  { key: "stepTarget", label: "Steps", min: 0, max: 100000 },
  { key: "screenLimitMin", label: "Phone limit (minutes)", min: 15, max: 1440 },
  { key: "sleepHours", label: "Sleep (hours)", min: 3, max: 14, step: "0.5" },
];
const GYM: NumberSpec[] = [
  { key: "gymSessionsPerWeek", label: "Gym days a week", min: 1, max: 7 },
  { key: "cardioMinutes", label: "Cardio each session (min)", min: 0, max: 180 },
];
const READING: NumberSpec[] = [
  { key: "readingDailyPages", label: "Pages a day", min: 0, max: 1000 },
  { key: "readingYearGoal", label: "Books this year", min: 1, max: 500 },
];
const CYCLE: NumberSpec[] = [
  { key: "cycleLength", label: "Usual cycle (days)", min: 15, max: 60 },
  { key: "periodLength", label: "Usual period (days)", min: 1, max: 12 },
];
const ALL = [...ABOUT, ...GOAL, ...DAILY, ...GYM, ...READING, ...CYCLE];

function PlanForm({ profile }: { profile: Profile }) {
  const update = useUpdateProfile();
  const toast = useToast();
  const { data: weights = [] } = useWeights();
  const [numbers, setNumbers] = useState<Record<string, string>>(() => Object.fromEntries(ALL.map((s) => [s.key, profile[s.key] === null ? "" : String(profile[s.key])])));
  const [startDate, setStartDate] = useState(profile.startDate ?? "");
  const [goalDate, setGoalDate] = useState(profile.goalDate ?? "");
  const [bedTime, setBedTime] = useState(profile.bedTime);
  const [wakeTime, setWakeTime] = useState(profile.wakeTime);
  const [activities, setActivities] = useState(profile.activityTypes.join("\n"));
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const patch: Record<string, unknown> = {};
    for (const spec of ALL) {
      const text = numbers[spec.key].trim();
      if (!text && spec.optional) {
        patch[spec.key] = null;
        continue;
      }
      const value = Number(text);
      if (!text || !Number.isFinite(value) || value < spec.min || value > spec.max || (!spec.step && !Number.isInteger(value))) {
        return setError(`${spec.label} should be between ${spec.min} and ${spec.max}.`);
      }
      patch[spec.key] = value;
    }
    if (startDate && goalDate && goalDate <= startDate) return setError("The goal date should be after the start date.");
    setError("");
    update.mutate(
      { ...patch, startDate: startDate || null, goalDate: goalDate || null, bedTime, wakeTime, activityTypes: activities.split("\n").map((a) => a.trim()).filter(Boolean) } as Partial<Profile>,
      { onSuccess: () => toast("Plan saved.") },
    );
  }

  const boxes = (specs: NumberSpec[]) => (
    <div className="grid grid-cols-2 gap-2.5">
      {specs.map((s) => (
        <Field
          key={s.key}
          id={`plan-${s.key}`}
          label={s.label}
          type="number"
          inputMode={s.step ? "decimal" : "numeric"}
          step={s.step ?? "1"}
          min={s.min}
          max={s.max}
          value={numbers[s.key]}
          onChange={(e) => setNumbers({ ...numbers, [s.key]: e.target.value })}
        />
      ))}
    </div>
  );

  // The figures below use what is typed in the form, so they update before saving.
  const num = (key: NumberKey) => (numbers[key].trim() ? Number(numbers[key]) : null);
  const current = weights.at(-1)?.kg ?? num("startWeightKg");
  const height = num("heightCm");
  const goal = num("goalWeightKg");
  const bmi = current && height ? current / (height / 100) ** 2 : null;
  const toGo = current !== null && goal !== null ? Math.max(0, current - goal) : null;
  const weeks = goalDate ? diffDays(today(), goalDate) / 7 : null;
  const perWeek = toGo !== null && weeks !== null && weeks > 0 ? toGo / weeks : null;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={bmi === null ? "–" : bmi.toFixed(1)} label="BMI now" accent />
        <Stat value={toGo === null ? "–" : toGo.toFixed(1)} label="Kg to go" />
        <Stat value={perWeek === null ? "–" : perWeek.toFixed(2)} label="Kg a week needed" />
      </div>
      {perWeek !== null && perWeek > 1 && (
        <p className="rounded-xl bg-accent-soft px-3.5 py-3 text-[13px] text-ink">
          Reaching {goal} kg by that date needs about {perWeek.toFixed(1)} kg a week. Half a kilo to one kilo a week is the pace most people can keep up without losing muscle, so a later date is worth considering.
        </p>
      )}

      <Card title="About you" icon="heart">
        {boxes(ABOUT)}
      </Card>

      <Card title="Your goal" icon="target">
        {boxes(GOAL)}
        <div className="grid grid-cols-2 gap-2.5">
          <Field id="plan-start" label="Start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Field id="plan-goal" label="Goal date" type="date" value={goalDate} onChange={(e) => setGoalDate(e.target.value)} />
        </div>
      </Card>

      <Card title="Daily targets" icon="check">
        {boxes(DAILY)}
        <div className="flex gap-2.5">
          <TimeField label="In bed by" value={bedTime} fallback="21:30" onChange={(t) => setBedTime(t ?? "21:30")} />
          <TimeField label="Up at" value={wakeTime} fallback="04:30" onChange={(t) => setWakeTime(t ?? "04:30")} />
        </div>
      </Card>

      <Card title="Gym and activity" icon="gym">
        {boxes(GYM)}
        <TextArea id="plan-activities" label="Activities you do outside the gym, one per line" rows={4} placeholder={"Walk\nYoga\nCycling"} value={activities} onChange={(e) => setActivities(e.target.value)} />
      </Card>

      <Card title="Reading" icon="book">
        {boxes(READING)}
      </Card>

      <Card title="Cycle" icon="drop" aside="Used until you have logged two periods">
        {boxes(CYCLE)}
      </Card>

      <FormMessage text={error} />
      <Button type="submit" variant="primary" block disabled={update.isPending}>
        Save plan
      </Button>
    </form>
  );
}

export default function PlanPage() {
  const { data: profile } = useProfile();
  if (!profile) return <p className="text-[13px] text-muted">Loading…</p>;
  return <PlanForm profile={profile} />;
}
