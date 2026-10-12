"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Chips, Field, FormMessage, Group, Select, Tabs } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { CATEGORIES, ROUTINE_ICONS, routineIcon, SLOTS, useRemoveRoutine, useSaveRoutine, type Routine, type RoutineSlot } from "./api";

type Repeat = "daily" | "weekdays" | "interval";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, i) => ({ value: String((i + 1) % 7), label }));

/** Adds a self-care routine, or changes one: what it is, when in the day, and how often. */
export function RoutineSheet({ routine, onClose }: { routine: Routine | null; onClose: () => void }) {
  const save = useSaveRoutine();
  const remove = useRemoveRoutine();
  const [name, setName] = useState(routine?.name ?? "");
  const [category, setCategory] = useState(routine?.category ?? "Skin");
  const [icon, setIcon] = useState(routine ? routineIcon(routine) : "sparkle");
  const [slots, setSlots] = useState<RoutineSlot[]>(routine?.slots ?? ["am"]);
  const [repeat, setRepeat] = useState<Repeat>(routine?.everyDays ? "interval" : routine?.weekdays.length ? "weekdays" : "daily");
  const [weekdays, setWeekdays] = useState<string[]>((routine?.weekdays ?? []).map(String));
  const [every, setEvery] = useState(String(routine?.everyDays ?? 2));
  const [error, setError] = useState("");

  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  function submit() {
    const n = Number(every);
    if (!name.trim()) return setError("Give it a name, for example Sunscreen.");
    if (!slots.length) return setError("Choose at least one time of day.");
    if (repeat === "weekdays" && !weekdays.length) return setError("Choose the days of the week.");
    if (repeat === "interval" && (!Number.isInteger(n) || n < 2 || n > 60)) return setError("Every how many days? Enter a number from 2 to 60.");
    setError("");
    save.mutate(
      {
        id: routine?.id,
        name: name.trim(),
        category,
        icon,
        // Kept in the order of the day, whatever order they were ticked in.
        slots: SLOTS.map((s) => s.value).filter((s) => slots.includes(s)),
        weekdays: repeat === "weekdays" ? weekdays.map(Number) : [],
        everyDays: repeat === "interval" ? n : null,
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Sheet
      title={routine ? "Change routine" : "Add a routine"}
      onClose={onClose}
      footer={
        <>
          {routine && (
            <Button
              className="mr-auto"
              onClick={() => {
                remove.mutate(routine.id);
                onClose();
              }}
            >
              Remove
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={save.isPending} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2.5">
        <Field id="routine-name" label="Name" placeholder="Sunscreen" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Select id="routine-category" label="Kind" value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </div>

      <Group label="Picture">
        <div role="group" aria-label="Picture" className="flex flex-wrap gap-2">
          {ROUTINE_ICONS.map((i) => (
            <button
              key={i}
              type="button"
              aria-pressed={icon === i}
              aria-label={i}
              onClick={() => setIcon(i)}
              className={`inline-flex size-11 cursor-pointer items-center justify-center rounded-xl border ${icon === i ? "border-accent bg-accent text-on-accent" : "border-line bg-bg text-ink"}`}
            >
              <Icon name={i} />
            </button>
          ))}
        </div>
      </Group>

      <Group label="When in the day">
        <Chips label="When in the day" options={SLOTS} value={slots} onToggle={(s) => setSlots(toggle(slots, s))} />
      </Group>

      <Group label="How often">
        <Tabs
          label="How often"
          value={repeat}
          onChange={setRepeat}
          options={[
            { value: "daily", label: "Every day" },
            { value: "weekdays", label: "Certain days" },
            { value: "interval", label: "Every few days" },
          ]}
        />
        {repeat === "weekdays" && <Chips label="Days of the week" options={DAYS} value={weekdays} onToggle={(d) => setWeekdays(toggle(weekdays, d))} />}
        {repeat === "interval" && <Field id="routine-every" label="Every how many days" type="number" inputMode="numeric" min="2" max="60" value={every} onChange={(e) => setEvery(e.target.value)} hint="For example 2 for alternate days. The count starts today." />}
      </Group>
      <FormMessage text={error} />
      {routine && <p className="text-[13px] text-muted">Removing a routine keeps the ticks you already made on earlier days.</p>}
    </Sheet>
  );
}
