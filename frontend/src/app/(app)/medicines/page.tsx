"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Button, Card, CheckRow, Empty, Tile } from "@/components/ui";
import { DayNav } from "@/components/ui/day-nav";
import { Hero, HeroBar } from "@/components/ui/hero";
import { CalGrid, LegendDot, StreakCard, streakOf } from "@/components/ui/streak";
import { DOSE_SLOTS, doseDay, medicineStatus, useDoseChecks, useMedicines, useSetDose, type Medicine } from "@/features/medicines/api";
import { MedicineSheet } from "@/features/medicines/medicine-sheet";
import { today } from "@/lib/dates";

const LOW_STOCK = 5;

export default function MedicinesPage() {
  const { data: medicines = [] } = useMedicines();
  const { data: checks = [] } = useDoseChecks();
  const setDose = useSetDose();
  const [date, setDate] = useState(today());
  const [sheet, setSheet] = useState<Medicine | "new" | null>(null);

  const doses = doseDay(medicines, checks, date);
  const current = medicines.filter((m) => !m.archivedOn);
  const low = current.filter((m) => m.stock !== null && m.stock <= LOW_STOCK && !m.paused);
  const streak = streakOf(
    (d) => doseDay(medicines, checks, d).full,
    (d) => doseDay(medicines, checks, d).total === 0,
  );

  return (
    <>
      <Hero scene="medicines" title={doses.total === 0 ? "Medicines" : doses.full ? "All doses taken" : `${doses.taken} of ${doses.total} doses taken`}>
        <p>{current.length === 0 ? "Add your medicines and tick each dose as you take it." : doses.total === 0 ? "Nothing is due on this day." : doses.full ? "Nothing left for the day." : "Tick each dose as you take it."}</p>
        {doses.total > 0 && <HeroBar value={doses.taken} max={doses.total} />}
      </Hero>

      <DayNav date={date} onChange={setDate} />

      {low.length > 0 && (
        <p className="rounded-xl bg-accent-soft px-3.5 py-3 text-[13px] font-medium text-ink">
          Running low: {low.map((m) => `${m.name} (${m.stock} left)`).join(", ")}. Time to refill.
        </p>
      )}

      {DOSE_SLOTS.map((slot) => {
        const items = doses.items.filter((i) => i.slot.value === slot.value);
        if (!items.length) return null;
        return (
          <Card key={slot.value} title={slot.label} icon="pill" aside={`${items.filter((i) => i.taken).length} of ${items.length}`}>
            <div className="flex flex-col">
              {items.map(({ medicine, taken }) => (
                <CheckRow
                  key={medicine.id}
                  done={taken}
                  onToggle={() => setDose.mutate({ date, medicineId: medicine.id, slot: slot.value, taken: !taken })}
                  lead={<Tile icon="pill" seed={medicine.name} />}
                  title={medicine.name}
                  sub={[medicine.dose, medicineStatus(medicine, date), medicine.note].filter(Boolean).join(" · ")}
                />
              ))}
            </div>
          </Card>
        );
      })}

      <StreakCard streak={streak} icon="pill" first="First day" firstLong="one day with every dose taken" totalLabel="Full days" note="A day counts when every dose due on it is ticked. Break days do not break the streak." />

      <Card title="Last 4 weeks" icon="pill">
        <CalGrid
          onPick={setDate}
          cell={(d) => {
            const c = doseDay(medicines, checks, d);
            return c.total === 0 ? { tone: "none", tip: "nothing due" } : { tone: c.full ? "full" : c.taken ? "part" : "miss", tip: `${c.taken} of ${c.total} doses` };
          }}
          legend={
            <>
              <LegendDot tone="full">All taken</LegendDot>
              <LegendDot tone="part">Some</LegendDot>
              <LegendDot tone="miss">Missed</LegendDot>
              <LegendDot tone="none">Nothing due</LegendDot>
            </>
          }
        />
      </Card>

      <Card title="Your medicines" icon="edit" aside="Tap one to change it">
        {current.length === 0 ? (
          <Empty>No medicines yet.</Empty>
        ) : (
          <ul className="flex flex-col">
            {current.map((m) => (
              <li key={m.id} className="border-t border-line first:border-t-0">
                <button type="button" onClick={() => setSheet(m)} className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left">
                  <Tile icon="pill" seed={m.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{m.name}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {[m.dose, DOSE_SLOTS.filter((s) => m.slots.includes(s.value)).map((s) => s.label).join(", "), medicineStatus(m, today())].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {m.stock !== null && <span className={`flex-none text-[13px] font-semibold tabular-nums ${m.stock <= LOW_STOCK ? "text-warn" : "text-muted"}`}>{m.stock} left</span>}
                  <Icon name="edit" className="size-[18px] flex-none text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button block onClick={() => setSheet("new")}>
          <Icon name="plus" className="size-[18px]" />
          Add a medicine
        </Button>
      </Card>

      {sheet && <MedicineSheet medicine={sheet === "new" ? null : sheet} onClose={() => setSheet(null)} />}
    </>
  );
}
