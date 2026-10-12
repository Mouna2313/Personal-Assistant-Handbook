"use client";

import { useState } from "react";
import { Button, Field, FormMessage, Group, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { TimeField } from "@/components/ui/time-field";
import { WEEKDAYS } from "@/lib/dates";
import { EVERY_DAY, useAddDietSlot, useRemoveDietSlot, useSetDietItem, useUpdateDietSlot, type DietSlot } from "./api";

/** Adds a meal time to the diet plan, or changes one: its name, time, and what is eaten on each day. */
export function DietSlotSheet({ slot, onClose }: { slot: DietSlot | null; onClose: () => void }) {
  const addSlot = useAddDietSlot();
  const updateSlot = useUpdateDietSlot();
  const removeSlot = useRemoveDietSlot();
  const setItem = useSetDietItem();

  const [name, setName] = useState(slot?.name ?? "");
  const [time, setTime] = useState<string | null>(slot?.time ?? null);
  const [weekday, setWeekday] = useState(EVERY_DAY);
  const itemOn = (day: number) => slot?.items.find((i) => i.weekday === day);
  const [text, setText] = useState(itemOn(EVERY_DAY)?.text ?? "");
  const [kcal, setKcal] = useState(String(itemOn(EVERY_DAY)?.kcal ?? ""));
  const [protein, setProtein] = useState(String(itemOn(EVERY_DAY)?.protein ?? ""));
  const [error, setError] = useState("");
  const busy = addSlot.isPending || updateSlot.isPending || setItem.isPending;

  function pickWeekday(day: number) {
    const item = itemOn(day);
    setWeekday(day);
    setText(item?.text ?? "");
    setKcal(String(item?.kcal ?? ""));
    setProtein(String(item?.protein ?? ""));
  }

  async function save() {
    if (!name.trim()) return setError("Give the meal a name, for example Breakfast.");
    const k = Number(kcal || 0);
    const p = Number(protein || 0);
    if (text.trim() && (!Number.isInteger(k) || k < 0 || k > 5000 || !Number.isFinite(p) || p < 0 || p > 500)) return setError("Calories should be a whole number and protein in grams.");
    setError("");
    try {
      let id = slot?.id;
      if (!id) {
        const plan = await addSlot.mutateAsync({ name: name.trim(), time });
        id = plan.findLast((s) => s.name === name.trim())?.id;
      } else if (name.trim() !== slot!.name || time !== slot!.time) {
        await updateSlot.mutateAsync({ id, name: name.trim(), time });
      }
      if (id && (text.trim() || itemOn(weekday))) await setItem.mutateAsync({ slotId: id, weekday, text: text.trim(), kcal: k, protein: Math.round(p * 10) / 10 });
      onClose();
    } catch {
      // The reason is already shown as a message at the bottom of the screen.
    }
  }

  return (
    <Sheet
      title={slot ? `Change ${slot.name}` : "Add a meal time"}
      onClose={onClose}
      footer={
        <>
          {slot && (
            <Button
              className="mr-auto"
              onClick={() => {
                removeSlot.mutate(slot.id);
                onClose();
              }}
            >
              Remove
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2.5">
        <Field id="slot-name" label="Meal" placeholder="Breakfast" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <TimeField label="Time" value={time} fallback="08:00" onChange={setTime} />
      </div>

      <Group label="What you eat">
        <Select id="slot-weekday" label="On" value={weekday} onChange={(e) => pickWeekday(Number(e.target.value))}>
          <option value={EVERY_DAY}>Every day (the usual)</option>
          {WEEKDAYS.map((d, i) => (
            <option key={d} value={i}>
              {d} only{itemOn(i) ? " (set)" : ""}
            </option>
          ))}
        </Select>
        <Field id="slot-text" label="Food" placeholder="2 idli with sambar" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex gap-2.5">
          <Field id="slot-kcal" label="Calories (kcal)" type="number" inputMode="numeric" min="0" max="5000" value={kcal} onChange={(e) => setKcal(e.target.value)} />
          <Field id="slot-protein" label="Protein (g)" type="number" inputMode="decimal" step="0.1" min="0" max="500" value={protein} onChange={(e) => setProtein(e.target.value)} />
        </div>
        <p className="text-[13px] text-muted">
          {weekday === EVERY_DAY ? "A single weekday can have something different: choose that day above." : "Leave the food empty and save to go back to the usual item on this day."}
        </p>
      </Group>
      <FormMessage text={error} />
    </Sheet>
  );
}
