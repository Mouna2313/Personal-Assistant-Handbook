"use client";

import { api } from "@/lib/api";
import { useAction, useLoad } from "@/lib/query";

/** Who the person is, where they are heading, and their daily targets. */
export interface Profile {
  heightCm: number | null;
  birthYear: number | null;
  activityFactor: number;
  startDate: string | null;
  startWeightKg: number | null;
  goalDate: string | null;
  goalWeightKg: number | null;
  calorieTarget: number;
  proteinTarget: number;
  waterGlasses: number;
  stepTarget: number;
  sleepHours: number;
  bedTime: string;
  wakeTime: string;
  screenLimitMin: number;
  readingDailyPages: number;
  readingYearGoal: number;
  gymSessionsPerWeek: number;
  cardioMinutes: number;
  cycleLength: number;
  periodLength: number;
  activityTypes: string[];
}

export const useProfile = () => useLoad<Profile>("profile", "/profile");

export const useUpdateProfile = () =>
  useAction<Partial<Profile>, Profile, Profile>((patch) => api<Profile>("/profile", { method: "PATCH", body: patch }), ["profile"], {
    key: "profile",
    apply: (current, patch) => ({ ...current, ...patch }),
  });
