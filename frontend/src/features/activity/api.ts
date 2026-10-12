"use client";

import { api } from "@/lib/api";
import { historyQuery, useAction, useLoad } from "@/lib/query";

/** The gym plan for one weekday (0 is Sunday). No exercises means a rest day. */
export interface PlanDay {
  weekday: number;
  title: string;
  exercises: string[];
}

export interface ExerciseLog {
  date: string;
  name: string;
  done: boolean;
  kg: number | null;
}

/** Something active outside the gym plan, such as a walk. */
export interface Activity {
  id: string;
  date: string;
  name: string;
  minutes: number;
}

export const useWorkoutPlan = () => useLoad<PlanDay[]>("workout-plan", "/workout-plan");

export const useSavePlanDay = () =>
  useAction<PlanDay, PlanDay[]>(({ weekday, ...body }) => api(`/workout-plan/${weekday}`, { method: "PUT", body }), ["workout-plan"]);

export const useExerciseLogs = () => useLoad<ExerciseLog[]>("exercise-logs", `/exercise-logs${historyQuery()}`);

/** Saves exercises for a day. One that is not done and has no weight is removed. */
export const useSetExercises = () =>
  useAction<{ date: string; entries: Omit<ExerciseLog, "date">[] }, ExerciseLog[], ExerciseLog[]>(
    ({ date, entries }) => api(`/exercise-logs/${date}`, { method: "PUT", body: { entries } }),
    ["exercise-logs"],
    {
      key: "exercise-logs",
      apply: (list, { date, entries }) => {
        const names = new Set(entries.map((e) => e.name));
        const kept = list.filter((l) => !(l.date === date && names.has(l.name)));
        return [...kept, ...entries.filter((e) => e.done || e.kg !== null).map((e) => ({ date, ...e }))];
      },
    },
  );

export const useActivities = () => useLoad<Activity[]>("activities", `/activities${historyQuery()}`);

export const useAddActivity = () => useAction<Omit<Activity, "id">, Activity>((body) => api("/activities", { method: "POST", body }), ["activities"]);

export const useRemoveActivity = () =>
  useAction<string, void, Activity[]>((id) => api(`/activities/${id}`, { method: "DELETE" }), ["activities"], {
    key: "activities",
    apply: (list, id) => list.filter((a) => a.id !== id),
  });
