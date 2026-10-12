"use client";

import { useMemo } from "react";
import { api } from "@/lib/api";
import { clockMinutes } from "@/lib/dates";
import { historyQuery, useAction, useLoad } from "@/lib/query";

/** The once-a-day numbers and notes for one calendar day. */
export interface DayLog {
  date: string;
  water: number | null;
  steps: number | null;
  screenMin: number | null;
  bedTime: string | null;
  wakeTime: string | null;
  sleepQuality: number | null;
  journal: string | null;
  mood: string | null;
  stress: number | null;
  energy: number | null;
  soreness: number | null;
  skinFeel: number | null;
  readToday: boolean;
  readPages: number;
  flow: string | null;
  symptoms: string[];
  cycleNote: string | null;
  gymStart: string | null;
  gymEnd: string | null;
  cardioDone: boolean;
  cardioMin: number | null;
  gymExtra: boolean;
}

export type DayPatch = Partial<Omit<DayLog, "date">>;

export const emptyDay = (date: string): DayLog => ({
  date,
  water: null,
  steps: null,
  screenMin: null,
  bedTime: null,
  wakeTime: null,
  sleepQuality: null,
  journal: null,
  mood: null,
  stress: null,
  energy: null,
  soreness: null,
  skinFeel: null,
  readToday: false,
  readPages: 0,
  flow: null,
  symptoms: [],
  cycleNote: null,
  gymStart: null,
  gymEnd: null,
  cardioDone: false,
  cardioMin: null,
  gymExtra: false,
});

/** Every logged day. `get` always answers, with an empty day for one that has nothing yet. */
export function useDays() {
  const query = useLoad<DayLog[]>("days", `/days${historyQuery()}`);
  return useMemo(() => {
    const list = query.data ?? [];
    const byDate = new Map(list.map((d) => [d.date, d]));
    return { list, isPending: query.isPending, get: (date: string) => byDate.get(date) ?? emptyDay(date) };
  }, [query.data, query.isPending]);
}

/** Saves the fields that changed on one day. The screen updates straight away. */
export const useUpdateDay = () =>
  useAction<{ date: string; patch: DayPatch }, DayLog, DayLog[]>(({ date, patch }) => api<DayLog>(`/days/${date}`, { method: "PATCH", body: patch }), ["days"], {
    key: "days",
    apply: (list, { date, patch }) =>
      list.some((d) => d.date === date)
        ? list.map((d) => (d.date === date ? { ...d, ...patch } : d))
        : [...list, { ...emptyDay(date), ...patch }].sort((a, b) => (a.date < b.date ? -1 : 1)),
  });

/** Minutes asleep, for a night that has both times. A bed time after the wake time means the night before. */
export function sleepMinutes(day: DayLog): number | null {
  if (!day.bedTime || !day.wakeTime) return null;
  const minutes = clockMinutes(day.wakeTime) - clockMinutes(day.bedTime);
  return minutes <= 0 ? minutes + 1440 : minutes;
}

/** Minutes in the gym, from the start and end times. */
export function gymMinutes(day: DayLog): number | null {
  if (!day.gymStart || !day.gymEnd) return null;
  const minutes = clockMinutes(day.gymEnd) - clockMinutes(day.gymStart);
  return minutes < 0 ? minutes + 1440 : minutes;
}
