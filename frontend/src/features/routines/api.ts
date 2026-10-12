"use client";

import type { IconName } from "@/components/icons";
import { api } from "@/lib/api";
import { diffDays, weekdayOf } from "@/lib/dates";
import { historyQuery, useAction, useLoad } from "@/lib/query";

export type RoutineSlot = "am" | "mid" | "pm" | "any";

/** A self-care step, such as "Sunscreen" every morning or "Hair wash" every 2 days. */
export interface Routine {
  id: string;
  name: string;
  category: string;
  icon: string;
  slots: RoutineSlot[];
  /** Empty means every day. */
  weekdays: number[];
  everyDays: number | null;
  fromDate: string | null;
  createdOn: string;
  archivedOn: string | null;
}

export type RoutineInput = Pick<Routine, "name" | "category" | "icon" | "slots" | "weekdays" | "everyDays">;

export interface RoutineCheck {
  date: string;
  routineId: string;
  slot: string;
}

export const SLOTS: { value: RoutineSlot; label: string }[] = [
  { value: "am", label: "Morning" },
  { value: "mid", label: "Midday" },
  { value: "pm", label: "Night" },
  { value: "any", label: "Any time" },
];

export const CATEGORIES = ["Skin", "Hair", "Teeth", "Body", "Nails", "Other"];

/** The pictures a routine can use. */
export const ROUTINE_ICONS: IconName[] = ["sparkle", "drop", "sun", "moon", "tooth", "shower", "scissors", "leaf", "smile", "heart"];

export const routineIcon = (r: Pick<Routine, "icon">): IconName => ((ROUTINE_ICONS as string[]).includes(r.icon) ? (r.icon as IconName) : "sparkle");

export const useRoutines = () => useLoad<Routine[]>("routines", "/routines");

export const useSaveRoutine = () =>
  useAction<{ id?: string } & RoutineInput, Routine>(({ id, ...body }) => (id ? api(`/routines/${id}`, { method: "PATCH", body }) : api("/routines", { method: "POST", body })), ["routines"]);

/** Removes a routine from today on. Earlier days keep their ticks. */
export const useRemoveRoutine = () => useAction<string, void>((id) => api(`/routines/${id}`, { method: "DELETE" }), ["routines"]);

export const useRoutineChecks = () => useLoad<RoutineCheck[]>("routine-checks", `/routine-checks${historyQuery()}`);

export const useSetRoutineCheck = () =>
  useAction<RoutineCheck & { done: boolean }, unknown, RoutineCheck[]>(
    ({ date, routineId, slot, done }) => api(`/routine-checks/${date}/${routineId}/${slot}`, { method: "PUT", body: { done } }),
    ["routine-checks"],
    {
      key: "routine-checks",
      apply: (list, { done, ...check }) => {
        const rest = list.filter((c) => !(c.date === check.date && c.routineId === check.routineId && c.slot === check.slot));
        return done ? [...rest, check] : rest;
      },
    },
  );

/** Whether a routine is due on a date. */
export function routineDue(r: Routine, date: string) {
  if (date < r.createdOn || (r.archivedOn && date >= r.archivedOn)) return false;
  if (r.everyDays) return !!r.fromDate && date >= r.fromDate && diffDays(r.fromDate, date) % r.everyDays === 0;
  return r.weekdays.length === 0 || r.weekdays.includes(weekdayOf(date));
}

/** How a routine repeats, in words. */
export function scheduleText(r: Pick<Routine, "weekdays" | "everyDays">) {
  if (r.everyDays) return `Every ${r.everyDays} days`;
  if (r.weekdays.length === 0 || r.weekdays.length === 7) return "Every day";
  return r.weekdays.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ");
}

/** What is due on a date, one entry per routine and time of day, with whether it is ticked. */
export function careDay(routines: Routine[], checks: RoutineCheck[], date: string) {
  const ticked = new Set(checks.filter((c) => c.date === date).map((c) => `${c.routineId}|${c.slot}`));
  const items = SLOTS.flatMap((slot) =>
    routines.filter((r) => r.slots.includes(slot.value) && routineDue(r, date)).map((routine) => ({ routine, slot, done: ticked.has(`${routine.id}|${slot.value}`) })),
  );
  const done = items.filter((i) => i.done).length;
  return { items, total: items.length, done, full: items.length > 0 && done === items.length };
}
