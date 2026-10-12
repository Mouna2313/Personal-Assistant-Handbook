"use client";

import { useState } from "react";
import { Button, CheckRow, Chips, Field, FormMessage, Group, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { today } from "@/lib/dates";
import { DOSE_SLOTS, PLANS, useRemoveMedicine, useSaveMedicine, type DoseSlot, type Medicine, type MedicinePlan } from "./api";

/** Adds a medicine, or changes one: its dose, times of day, schedule and tablet count. */
export function MedicineSheet({ medicine, onClose }: { medicine: Medicine | null; onClose: () => void }) {
  const save = useSaveMedicine();
  const remove = useRemoveMedicine();
  const [name, setName] = useState(medicine?.name ?? "");
  const [dose, setDose] = useState(medicine?.dose ?? "");
  const [slots, setSlots] = useState<DoseSlot[]>(medicine?.slots ?? ["am"]);
  const [plan, setPlan] = useState<MedicinePlan>(medicine?.plan ?? "daily");
  const [startDate, setStartDate] = useState(medicine?.startDate ?? today());
  const [days, setDays] = useState(String(medicine?.days ?? 10));
  const [onDays, setOnDays] = useState(String(medicine?.onDays ?? 21));
  const [offDays, setOffDays] = useState(String(medicine?.offDays ?? 7));
  const [stock, setStock] = useState(medicine?.stock === null || medicine?.stock === undefined ? "" : String(medicine.stock));
  const [note, setNote] = useState(medicine?.note ?? "");
  const [hormonal, setHormonal] = useState(medicine?.hormonal ?? false);
  const [paused, setPaused] = useState(medicine?.paused ?? false);
  const [error, setError] = useState("");

  const whole = (text: string, min: number, max: number) => {
    const n = Number(text);
    return text.trim() !== "" && Number.isInteger(n) && n >= min && n <= max ? n : null;
  };

  function submit() {
    if (!name.trim()) return setError("Enter the name of the medicine.");
    if (!slots.length) return setError("Choose at least one time of day.");
    if (!startDate) return setError("Choose the date you start it.");
    const d = whole(days, 1, 365);
    const on = whole(onDays, 1, 120);
    const off = whole(offDays, 0, 120);
    if (plan === "course" && d === null) return setError("For how many days? Enter a number from 1 to 365.");
    if (plan === "pack" && (on === null || off === null)) return setError("Enter the days on and the days of break, for example 21 and 7.");
    const left = stock.trim() ? whole(stock, 0, 5000) : null;
    if (stock.trim() && left === null) return setError("Tablets left should be a whole number.");
    setError("");
    save.mutate(
      { id: medicine?.id, name: name.trim(), dose: dose.trim(), slots, plan, startDate, days: d ?? 10, onDays: on ?? 21, offDays: off ?? 7, stock: left, note: note.trim(), hormonal, paused },
      { onSuccess: onClose },
    );
  }

  return (
    <Sheet
      title={medicine ? "Change medicine" : "Add a medicine"}
      onClose={onClose}
      footer={
        <>
          {medicine && (
            <Button
              className="mr-auto"
              onClick={() => {
                remove.mutate(medicine.id);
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
        <Field id="med-name" label="Medicine" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Field id="med-dose" label="Dose" placeholder="1 tablet" maxLength={60} value={dose} onChange={(e) => setDose(e.target.value)} />
      </div>
      <Group label="When in the day">
        <Chips label="When in the day" options={DOSE_SLOTS} value={slots} onToggle={(s) => setSlots(slots.includes(s) ? slots.filter((x) => x !== s) : [...slots, s])} />
      </Group>
      <div className="flex flex-wrap gap-2.5">
        <Select id="med-plan" label="Schedule" value={plan} onChange={(e) => setPlan(e.target.value as MedicinePlan)}>
          {PLANS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
        <Field id="med-start" label="Start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      </div>
      {plan === "course" && <Field id="med-days" label="Number of days" type="number" inputMode="numeric" min="1" max="365" value={days} onChange={(e) => setDays(e.target.value)} />}
      {plan === "pack" && (
        <div className="flex gap-2.5">
          <Field id="med-on" label="Days taking it" type="number" inputMode="numeric" min="1" max="120" value={onDays} onChange={(e) => setOnDays(e.target.value)} />
          <Field id="med-off" label="Days of break" type="number" inputMode="numeric" min="0" max="120" value={offDays} onChange={(e) => setOffDays(e.target.value)} />
        </div>
      )}
      <Field id="med-stock" label="Tablets left (optional)" type="number" inputMode="numeric" min="0" value={stock} onChange={(e) => setStock(e.target.value)} hint="Counts down by one each time you tick a dose." />
      <Field id="med-note" label="Note (optional)" placeholder="After food" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-col">
        <CheckRow done={hormonal} onToggle={() => setHormonal(!hormonal)} title="This is a hormonal medicine" sub="The Cycle section then notes that its estimates are less certain" />
        {medicine && <CheckRow done={paused} onToggle={() => setPaused(!paused)} title="Paused" sub="No doses are due while it is paused" />}
      </div>
      <FormMessage text={error} />
      <p className="text-[13px] text-muted">Daybook only keeps track of what you were prescribed. Ask your doctor before changing, stopping or skipping a medicine.</p>
    </Sheet>
  );
}
