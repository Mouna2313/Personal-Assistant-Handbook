"use client";

import { api } from "@/lib/api";
import { diffDays, formatDay } from "@/lib/dates";
import { historyQuery, useAction, useLoad } from "@/lib/query";

export type DoseSlot = "am" | "noon" | "eve" | "bed";
export type MedicinePlan = "daily" | "course" | "pack";

export interface Medicine {
  id: string;
  name: string;
  dose: string;
  slots: DoseSlot[];
  plan: MedicinePlan;
  startDate: string;
  /** Length of a "course". */
  days: number;
  /** A "pack" is taken for onDays, then left for offDays, and repeats. */
  onDays: number;
  offDays: number;
  stock: number | null;
  note: string;
  hormonal: boolean;
  paused: boolean;
  archivedOn: string | null;
}

export type MedicineInput = Omit<Medicine, "id" | "archivedOn">;

export interface DoseCheck {
  date: string;
  medicineId: string;
  slot: string;
}

export const DOSE_SLOTS: { value: DoseSlot; label: string }[] = [
  { value: "am", label: "Morning" },
  { value: "noon", label: "Afternoon" },
  { value: "eve", label: "Evening" },
  { value: "bed", label: "Bedtime" },
];

export const PLANS: { value: MedicinePlan; label: string }[] = [
  { value: "daily", label: "Every day" },
  { value: "course", label: "For a set number of days" },
  { value: "pack", label: "Pack: days on, then a break" },
];

export const useMedicines = () => useLoad<Medicine[]>("medicines", "/medicines");

export const useSaveMedicine = () =>
  useAction<{ id?: string } & Partial<MedicineInput>, Medicine>(
    ({ id, ...body }) => (id ? api(`/medicines/${id}`, { method: "PATCH", body }) : api("/medicines", { method: "POST", body })),
    ["medicines"],
  );

/** Removes a medicine from today on. Earlier days keep their ticks. */
export const useRemoveMedicine = () => useAction<string, void>((id) => api(`/medicines/${id}`, { method: "DELETE" }), ["medicines"]);

export const useDoseChecks = () => useLoad<DoseCheck[]>("dose-checks", `/dose-checks${historyQuery()}`);

/** Ticks a dose. The tablet count, when one is kept, moves with it. */
export const useSetDose = () =>
  useAction<DoseCheck & { taken: boolean }, unknown, DoseCheck[]>(
    ({ date, medicineId, slot, taken }) => api(`/dose-checks/${date}/${medicineId}/${slot}`, { method: "PUT", body: { taken } }),
    ["dose-checks", "medicines"],
    {
      key: "dose-checks",
      apply: (list, { taken, ...check }) => {
        const rest = list.filter((c) => !(c.date === check.date && c.medicineId === check.medicineId && c.slot === check.slot));
        return taken ? [...rest, check] : rest;
      },
    },
  );

/** Whether a medicine is to be taken on a date. */
export function medicineOn(m: Medicine, date: string) {
  if (m.paused || date < m.startDate || (m.archivedOn && date >= m.archivedOn)) return false;
  const n = diffDays(m.startDate, date);
  if (m.plan === "course") return n < m.days;
  if (m.plan === "pack") return n % (m.onDays + m.offDays) < m.onDays;
  return true;
}

/** Where a medicine is in its schedule on a date, in words. Empty for a plain daily one. */
export function medicineStatus(m: Medicine, date: string) {
  if (m.paused) return "Paused";
  if (date < m.startDate) return `Starts ${formatDay(m.startDate, { day: "numeric", month: "short" })}`;
  const n = diffDays(m.startDate, date);
  if (m.plan === "course") return n < m.days ? `Day ${n + 1} of ${m.days}` : "Course finished";
  if (m.plan === "pack") {
    const k = n % (m.onDays + m.offDays);
    return k < m.onDays ? `Pill day ${k + 1} of ${m.onDays}` : `Break day ${k - m.onDays + 1} of ${m.offDays}`;
  }
  return "";
}

/** The doses due on a date, in order through the day, with whether each is ticked. */
export function doseDay(medicines: Medicine[], checks: DoseCheck[], date: string) {
  const ticked = new Set(checks.filter((c) => c.date === date).map((c) => `${c.medicineId}|${c.slot}`));
  const items = DOSE_SLOTS.flatMap((slot) =>
    medicines.filter((m) => m.slots.includes(slot.value) && medicineOn(m, date)).map((medicine) => ({ medicine, slot, taken: ticked.has(`${medicine.id}|${slot.value}`) })),
  );
  const taken = items.filter((i) => i.taken).length;
  return { items, total: items.length, taken, full: items.length > 0 && taken === items.length };
}
