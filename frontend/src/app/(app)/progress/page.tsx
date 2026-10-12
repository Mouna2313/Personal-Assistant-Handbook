"use client";

import { Bar, Card, Empty, Stat } from "@/components/ui";
import { MiniBars } from "@/components/ui/mini-bars";
import { streakOf } from "@/components/ui/streak";
import { useActivities, useExerciseLogs, useWorkoutPlan } from "@/features/activity/api";
import { sleepMinutes, useDays } from "@/features/days/api";
import { dietFor, totals, useDiet, useMeals } from "@/features/food/api";
import { doseDay, useDoseChecks, useMedicines } from "@/features/medicines/api";
import { useProfile } from "@/features/profile/api";
import { careDay, useRoutineChecks, useRoutines } from "@/features/routines/api";
import { useWeights } from "@/features/weight/api";
import { WeightChart } from "@/features/weight/weight-chart";
import { diffDays, formatDay, lastDays, today, weekdayOf } from "@/lib/dates";

const round1 = (n: number) => Math.round(n * 10) / 10;

export default function ProgressPage() {
  const { data: profile } = useProfile();
  const { data: weights = [] } = useWeights();
  const { data: diet = [] } = useDiet();
  const { data: meals = [] } = useMeals();
  const { data: plan = [] } = useWorkoutPlan();
  const { data: logs = [] } = useExerciseLogs();
  const { data: activities = [] } = useActivities();
  const { data: routines = [] } = useRoutines();
  const { data: routineChecks = [] } = useRoutineChecks();
  const { data: medicines = [] } = useMedicines();
  const { data: doseChecks = [] } = useDoseChecks();
  const days = useDays();

  const latest = weights.at(-1);
  const start = profile?.startWeightKg ?? weights[0]?.kg ?? null;
  const goal = profile?.goalWeightKg ?? null;
  const lost = latest && start !== null ? round1(start - latest.kg) : null;
  const total = start !== null && goal !== null ? round1(start - goal) : null;
  const daysLeft = profile?.goalDate ? diffDays(today(), profile.goalDate) : null;

  // Average change per week over the last four weeks of weigh-ins.
  const recent = weights.filter((w) => diffDays(w.date, today()) <= 28);
  const span = recent.length > 1 ? diffDays(recent[0].date, recent.at(-1)!.date) : 0;
  const perWeek = span >= 7 ? round1(((recent[0].kg - recent.at(-1)!.kg) / span) * 7) : null;

  const fortnight = lastDays(14);
  const labels = fortnight.map((d) => String(Number(d.slice(8))));
  const kcalOn = (d: string) => totals(meals.filter((m) => m.date === d)).kcal;
  const sleepOn = (d: string) => {
    const m = sleepMinutes(days.get(d));
    return m === null ? null : m / 60;
  };

  const sleepTarget = profile?.sleepHours ?? 7;
  const screenLimit = profile?.screenLimitMin ?? 180;
  const isRest = (d: string) => (plan.find((p) => p.weekday === weekdayOf(d))?.exercises.length ?? 0) === 0;
  const active = (d: string) => days.get(d).cardioDone || logs.some((l) => l.date === d && l.done) || activities.some((a) => a.date === d);
  const onPlan = (d: string) => {
    const due = dietFor(diet, d);
    return due.length > 0 && due.every((p) => meals.some((m) => m.date === d && m.dietSlotId === p.slot.id));
  };

  const streaks = [
    { label: "Sleep at target", streak: streakOf((d) => (sleepOn(d) ?? 0) >= sleepTarget) },
    { label: "Food on plan", streak: streakOf(onPlan) },
    { label: "Active days", streak: streakOf(active, isRest) },
    { label: "Self care", streak: streakOf((d) => careDay(routines, routineChecks, d).full, (d) => careDay(routines, routineChecks, d).total === 0) },
    { label: "Medicines", streak: streakOf((d) => doseDay(medicines, doseChecks, d).full, (d) => doseDay(medicines, doseChecks, d).total === 0) },
    { label: "Reading", streak: streakOf((d) => days.get(d).readToday) },
    {
      label: "Screen time in limit",
      streak: streakOf((d) => {
        const m = days.get(d).screenMin;
        return m !== null && m <= screenLimit;
      }),
    },
  ];

  return (
    <>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat value={latest ? latest.kg : "–"} label="Weight now (kg)" accent />
        <Stat value={lost === null ? "–" : `${lost > 0 ? "−" : lost < 0 ? "+" : ""}${Math.abs(lost)}`} label="Change since start (kg)" />
        <Stat value={perWeek === null ? "–" : `${perWeek > 0 ? "−" : perWeek < 0 ? "+" : ""}${Math.abs(perWeek)}`} label="Per week, last 4 weeks" />
      </div>

      <Card title="Towards your goal" icon="target" aside={goal !== null ? `Goal ${goal} kg` : undefined}>
        {total === null || lost === null || total <= 0 ? (
          <Empty>Set a starting weight and a goal weight under Plan and goals to see how far along you are.</Empty>
        ) : (
          <>
            <div className="flex justify-between text-[13px] text-muted">
              <span>Start {start} kg</span>
              <span className="font-semibold text-ink">{Math.max(0, Math.min(100, Math.round((lost / total) * 100)))}% of the way</span>
              <span>Goal {goal} kg</span>
            </div>
            <Bar value={Math.max(0, lost)} max={total} />
            <p className="text-center text-[13px] text-muted">
              {round1(Math.max(0, total - lost))} kg to go
              {daysLeft !== null && daysLeft > 0 && `, with ${daysLeft} days until ${formatDay(profile!.goalDate!, { day: "numeric", month: "long" })}`}.
              {perWeek !== null && perWeek > 0 && total - lost > 0 && ` At your recent pace that is about ${Math.ceil((total - lost) / perWeek)} weeks.`}
            </p>
          </>
        )}
      </Card>

      <Card title="Weight" icon="chart">
        <WeightChart entries={weights} />
      </Card>

      <Card title="Streaks" icon="flame" aside="Current · best">
        <ul className="flex flex-col">
          {streaks.map((s) => (
            <li key={s.label} className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
              <span className="font-semibold">{s.label}</span>
              <span className="tabular-nums text-muted">
                <b className={s.streak.current ? "text-accent" : "text-ink"}>{s.streak.current}</b> · {s.streak.best} days
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Calories" icon="food" aside="Last 14 days">
        <MiniBars values={fortnight.map((d) => kcalOn(d) || null)} labels={labels} unit="kcal" name="Calories eaten over the last 14 days" target={profile?.calorieTarget} />
      </Card>

      <Card title="Sleep" icon="moon" aside="Hours, last 14 nights">
        <MiniBars values={fortnight.map(sleepOn)} labels={labels} unit="hours" name="Hours asleep over the last 14 nights" target={sleepTarget} />
      </Card>

      <Card title="Steps" icon="walk" aside="Last 14 days">
        <MiniBars values={fortnight.map((d) => days.get(d).steps)} labels={labels} unit="steps" name="Steps over the last 14 days" target={profile?.stepTarget} />
      </Card>

      <Card title="Screen time" icon="phone" aside="Hours, last 14 days">
        <MiniBars values={fortnight.map((d) => (days.get(d).screenMin === null ? null : days.get(d).screenMin! / 60))} labels={labels} unit="hours" name="Hours on the phone over the last 14 days" target={screenLimit / 60} />
      </Card>
    </>
  );
}
