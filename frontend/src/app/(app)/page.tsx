"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Bar, Card, Stepper } from "@/components/ui";
import { Hero, type Scene } from "@/components/ui/hero";
import { useActivities, useExerciseLogs, useWorkoutPlan } from "@/features/activity/api";
import { useBooks } from "@/features/books/api";
import { classify, cycleInfo, PHASE_LABEL } from "@/features/cycle/logic";
import { moneyFormatter, useFinance, useSummary } from "@/features/finance/api";
import { HomeMoneyCard } from "@/features/finance/bills-card";
import { sleepMinutes, useDays, useUpdateDay } from "@/features/days/api";
import { dietFor, totals, useDiet, useMeals } from "@/features/food/api";
import { doseDay, useDoseChecks, useMedicines } from "@/features/medicines/api";
import { useProfile } from "@/features/profile/api";
import { careDay, useRoutineChecks, useRoutines } from "@/features/routines/api";
import { useWeights } from "@/features/weight/api";
import { firstName, useMe } from "@/lib/auth";
import { formatDay, formatDuration, today, weekdayOf } from "@/lib/dates";

function timeOfDay(): { scene: Scene; greeting: string } {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 8) return { scene: "dawn", greeting: "Good morning" };
  if (hour >= 8 && hour < 12) return { scene: "day", greeting: "Good morning" };
  if (hour >= 12 && hour < 17) return { scene: "day", greeting: "Good afternoon" };
  if (hour >= 17 && hour < 19) return { scene: "dusk", greeting: "Good evening" };
  return { scene: "night", greeting: "Good evening" };
}

/** One section's state for today, as a row that opens the section. */
function Row({ href, icon, title, text, value, max, done }: { href: string; icon: IconName; title: string; text: ReactNode; value?: number; max?: number; done?: boolean }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={href} className="flex items-center gap-3 py-3">
        <span className={`inline-flex size-10 flex-none items-center justify-center rounded-xl ${done ? "bg-accent text-on-accent" : "bg-accent-soft text-accent"}`}>
          <Icon name={done ? "check" : icon} className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline justify-between gap-2">
            <b>{title}</b>
            <span className="truncate text-[13px] text-muted">{text}</span>
          </span>
          {max !== undefined && <Bar value={value ?? 0} max={max} />}
        </span>
        <Icon name="right" className="size-[18px] flex-none text-muted" />
      </Link>
    </li>
  );
}

export default function TodayPage() {
  const { data: me } = useMe();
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
  const { data: books = [] } = useBooks();
  const days = useDays();
  const updateDay = useUpdateDay();
  const { data: finance } = useFinance();

  const date = today();
  const { data: moneyToday } = useSummary(date, date);
  const formatMoney = moneyFormatter(finance?.settings);
  const day = days.get(date);
  const { scene, greeting } = timeOfDay();
  const name = firstName(me);

  const latest = weights.at(-1);
  const goal = profile?.goalWeightKg ?? null;
  const start = profile?.startWeightKg ?? weights[0]?.kg ?? null;
  const lost = latest && start !== null ? Math.round((start - latest.kg) * 10) / 10 : null;

  const eaten = totals(meals.filter((m) => m.date === date));
  const calorieTarget = profile?.calorieTarget ?? 1600;
  const planned = dietFor(diet, date);
  const plannedEaten = planned.filter((p) => meals.some((m) => m.date === date && m.dietSlotId === p.slot.id)).length;

  const exercises = plan.find((p) => p.weekday === weekdayOf(date))?.exercises ?? [];
  const exercisesDone = exercises.filter((e) => logs.some((l) => l.date === date && l.name === e && l.done)).length;
  const otherMinutes = activities.filter((a) => a.date === date).reduce((sum, a) => sum + a.minutes, 0);

  const slept = sleepMinutes(day);
  const sleepTarget = (profile?.sleepHours ?? 7) * 60;
  const care = careDay(routines, routineChecks, date);
  const doses = doseDay(medicines, doseChecks, date);
  const reading = books.find((b) => b.shelf === "reading");
  const info = cycleInfo(days.list, profile?.cycleLength ?? 28, profile?.periodLength ?? 5);
  const phase = classify(date, day.flow, info);
  const screenLimit = profile?.screenLimitMin ?? 180;
  const glasses = profile?.waterGlasses ?? 12;
  const water = day.water ?? 0;
  const stepTarget = profile?.stepTarget ?? 10000;

  return (
    <>
      <Hero scene={scene} title={`${greeting}${name ? `, ${name}` : ""}`}>
        <p>{formatDay(date, { weekday: "long", day: "numeric", month: "long" })}</p>
        <p>
          {latest
            ? `${latest.kg} kg${lost !== null && lost > 0 ? `, ${lost} kg down` : ""}${goal !== null && latest.kg > goal ? `, ${Math.round((latest.kg - goal) * 10) / 10} kg to go` : ""}.`
            : "Add your first weigh-in under Body to start the line."}
        </p>
      </Hero>

      <Card title="Water" icon="glass" aside={`Target ${glasses} glasses`}>
        <Stepper label="glasses of water" value={water} max={60} unit="glasses" onChange={(v) => updateDay.mutate({ date, patch: { water: v } })} />
        <Bar value={water} max={glasses} />
      </Card>

      <Card title="Today" icon="home" aside="Tap a row to open it">
        <ul className="flex flex-col">
          <Row
            href="/food"
            icon="food"
            title="Food"
            text={`${eaten.kcal} of ${calorieTarget} kcal${planned.length ? ` · ${plannedEaten}/${planned.length} meals` : ""}`}
            value={eaten.kcal}
            max={calorieTarget}
            done={planned.length > 0 && plannedEaten === planned.length}
          />
          <Row
            href="/activity"
            icon="gym"
            title="Activity"
            text={
              exercises.length
                ? `${exercisesDone}/${exercises.length} exercises${day.steps !== null ? ` · ${day.steps.toLocaleString("en-IN")} steps` : ""}`
                : `Rest day${otherMinutes ? ` · ${otherMinutes} min active` : day.steps !== null ? ` · ${day.steps.toLocaleString("en-IN")} steps` : ""}`
            }
            value={exercises.length ? exercisesDone : (day.steps ?? 0)}
            max={exercises.length || stepTarget}
            done={exercises.length > 0 && exercisesDone === exercises.length}
          />
          <Row href="/sleep" icon="moon" title="Sleep" text={slept === null ? "Not logged yet" : formatDuration(slept)} value={slept ?? 0} max={sleepTarget} done={slept !== null && slept >= sleepTarget} />
          <Row href="/care" icon="heart" title="Self care" text={care.total ? `${care.done} of ${care.total} done` : "Nothing due"} value={care.done} max={care.total || 1} done={care.full} />
          {medicines.some((m) => !m.archivedOn) && (
            <Row href="/medicines" icon="pill" title="Medicines" text={doses.total ? `${doses.taken} of ${doses.total} doses` : "Nothing due"} value={doses.taken} max={doses.total || 1} done={doses.full} />
          )}
          <Row href="/books" icon="book" title="Reading" text={day.readToday ? `Read${day.readPages ? ` ${day.readPages} pages` : ""}` : reading ? reading.title : "Nothing on the go"} done={day.readToday} />
          {info.last && phase && <Row href="/cycle" icon="drop" title="Cycle" text={`${info.inPeriod ? "Period" : `Day ${info.day}`} · ${PHASE_LABEL[phase.phase]}`} />}
          <Row
            href="/screen-time"
            icon="phone"
            title="Screen time"
            text={day.screenMin === null ? "Not logged yet" : `${formatDuration(day.screenMin)} of ${formatDuration(screenLimit)}`}
            value={day.screenMin ?? 0}
            max={screenLimit}
            done={day.screenMin !== null && day.screenMin <= screenLimit}
          />
          {finance?.accounts.some((a) => !a.archivedOn) && (
            <Row
              href="/money"
              icon="wallet"
              title="Money"
              text={moneyToday && (moneyToday.expense || moneyToday.income) ? `${formatMoney(moneyToday.expense)} spent${moneyToday.income ? ` · ${formatMoney(moneyToday.income)} in` : ""}` : "Nothing logged today"}
            />
          )}
          <Row href="/body" icon="scale" title="Weight" text={latest ? `${latest.kg} kg on ${formatDay(latest.date, { day: "numeric", month: "short" })}` : "No weigh-in yet"} done={latest?.date === date} />
        </ul>
      </Card>

      {finance?.accounts.some((a) => !a.archivedOn) && <HomeMoneyCard setup={finance} format={formatMoney} />}
    </>
  );
}
