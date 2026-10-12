"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Card, CheckRow, Empty, Rating, Tile } from "@/components/ui";
import { DayNav } from "@/components/ui/day-nav";
import { Hero, HeroBar } from "@/components/ui/hero";
import { CalGrid, LegendDot, StreakCard, streakOf } from "@/components/ui/streak";
import { useDays, useUpdateDay } from "@/features/days/api";
import { PhotoCard } from "@/features/photos/photo-card";
import { careDay, routineIcon, scheduleText, SLOTS, useRoutineChecks, useRoutines, useSaveRoutine, useSetRoutineCheck, type Routine, type RoutineInput } from "@/features/routines/api";
import { RoutineSheet } from "@/features/routines/routine-sheet";
import { today } from "@/lib/dates";

/** A sensible first list, offered once when there are no routines yet. */
const STARTERS: RoutineInput[] = [
  { name: "Brush teeth", category: "Teeth", icon: "tooth", slots: ["am", "pm"], weekdays: [], everyDays: null },
  { name: "Bath", category: "Body", icon: "shower", slots: ["am", "pm"], weekdays: [], everyDays: null },
  { name: "Face wash", category: "Skin", icon: "drop", slots: ["am", "pm"], weekdays: [], everyDays: null },
  { name: "Moisturiser", category: "Skin", icon: "sparkle", slots: ["am", "pm"], weekdays: [], everyDays: null },
  { name: "Sunscreen", category: "Skin", icon: "sun", slots: ["am", "mid"], weekdays: [], everyDays: null },
  { name: "Hair wash", category: "Hair", icon: "shower", slots: ["any"], weekdays: [], everyDays: 2 },
  { name: "Trim nails", category: "Nails", icon: "scissors", slots: ["any"], weekdays: [0], everyDays: null },
];

const SLOT_COLOR = { am: "#E08A2C", mid: "#2FA38A", pm: "#8A5FD0", any: "#D6457F" };

export default function CarePage() {
  const { data: routines = [] } = useRoutines();
  const { data: checks = [] } = useRoutineChecks();
  const days = useDays();
  const updateDay = useUpdateDay();
  const setCheck = useSetRoutineCheck();
  const saveRoutine = useSaveRoutine();

  const [date, setDate] = useState(today());
  const [sheet, setSheet] = useState<Routine | "new" | null>(null);

  const care = careDay(routines, checks, date);
  const current = routines.filter((r) => !r.archivedOn);
  const streak = streakOf(
    (d) => careDay(routines, checks, d).full,
    (d) => careDay(routines, checks, d).total === 0,
  );

  return (
    <>
      <Hero scene="care" title={care.total === 0 ? "Self care" : care.full ? "All done for the day" : `${care.done} of ${care.total} done`}>
        <p>{care.total === 0 ? "Small things done every day add up. Add the routines you want to keep." : care.full ? "Every routine ticked. That is consistency." : "Tick each one as you do it."}</p>
        {care.total > 0 && <HeroBar value={care.done} max={care.total} />}
      </Hero>

      <DayNav date={date} onChange={setDate} />

      {current.length === 0 && (
        <Card title="Start with a list" icon="sparkle">
          <p className="text-[13px] text-muted">
            A starter list covers the basics: brushing and bathing twice a day, face wash, moisturiser, sunscreen, hair wash on alternate days and nails once a week. You can change or remove any of them afterwards.
          </p>
          <Button variant="primary" block disabled={saveRoutine.isPending} onClick={() => STARTERS.reduce((chain, r) => chain.then(() => saveRoutine.mutateAsync(r)).then(() => undefined), Promise.resolve())}>
            Add the starter list
          </Button>
        </Card>
      )}

      {SLOTS.map((slot) => {
        const items = care.items.filter((i) => i.slot.value === slot.value);
        if (!items.length) return null;
        return (
          <Card key={slot.value} title={slot.label} icon={slot.value === "am" ? "sun" : slot.value === "pm" ? "moon" : slot.value === "mid" ? "clock" : "sparkle"} aside={`${items.filter((i) => i.done).length} of ${items.length}`}>
            <div className="flex flex-col">
              {items.map(({ routine, done }) => (
                <CheckRow
                  key={routine.id}
                  done={done}
                  onToggle={() => setCheck.mutate({ date, routineId: routine.id, slot: slot.value, done: !done })}
                  lead={<Tile icon={routineIcon(routine)} color={SLOT_COLOR[slot.value]} />}
                  title={routine.name}
                  sub={`${routine.category} · ${scheduleText(routine)}`}
                />
              ))}
            </div>
          </Card>
        );
      })}

      {current.length > 0 && care.total === 0 && (
        <Card>
          <Empty>Nothing is due on this day.</Empty>
        </Card>
      )}

      <Card title="How does your skin feel?" icon="smile">
        <Rating label="Skin today" value={days.get(date).skinFeel} onChange={(skinFeel) => updateDay.mutate({ date, patch: { skinFeel } })} low="Dry and dull" high="Soft and bright" />
      </Card>

      <StreakCard streak={streak} icon="sparkle" first="First day" firstLong="one day with everything ticked" totalLabel="Full days" note="A day counts when every routine due on it is ticked." />

      <Card title="Last 4 weeks" icon="heart">
        <CalGrid
          onPick={setDate}
          cell={(d) => {
            const c = careDay(routines, checks, d);
            return c.total === 0 ? { tone: "none", tip: "nothing due" } : { tone: c.full ? "full" : c.done ? "part" : "miss", tip: `${c.done} of ${c.total} done` };
          }}
          legend={
            <>
              <LegendDot tone="full">Everything</LegendDot>
              <LegendDot tone="part">Some</LegendDot>
              <LegendDot tone="miss">None</LegendDot>
            </>
          }
        />
      </Card>

      <Card title="Your routines" icon="edit" aside="Tap one to change it">
        {current.length === 0 ? (
          <Empty>No routines yet.</Empty>
        ) : (
          <ul className="flex flex-col">
            {current.map((r) => (
              <li key={r.id} className="border-t border-line first:border-t-0">
                <button type="button" onClick={() => setSheet(r)} className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left">
                  <Tile icon={routineIcon(r)} seed={r.category} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.name}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {SLOTS.filter((s) => r.slots.includes(s.value)).map((s) => s.label).join(", ")} · {scheduleText(r)}
                    </span>
                  </span>
                  <Icon name="edit" className="size-[18px] flex-none text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button block onClick={() => setSheet("new")}>
          <Icon name="plus" className="size-[18px]" />
          Add a routine
        </Button>
      </Card>

      <PhotoCard kind="skin" title="Skin photos" hint="A photo every week or two, in the same light, shows changes the mirror hides. Only you can see these." />

      {sheet && <RoutineSheet routine={sheet === "new" ? null : sheet} onClose={() => setSheet(null)} />}
    </>
  );
}
