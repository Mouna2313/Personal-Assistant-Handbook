"use client";

import { api } from "@/lib/api";
import { weekdayOf } from "@/lib/dates";
import { historyQuery, useAction, useLoad } from "@/lib/query";

/** What is planned for a meal. weekday -1 is the usual item; 0 (Sunday) to 6 replaces it on that day. */
export interface DietItem {
  weekday: number;
  text: string;
  kcal: number;
  protein: number;
}

/** A meal time in the diet plan, such as "Breakfast" at 08:00. */
export interface DietSlot {
  id: string;
  name: string;
  time: string | null;
  items: DietItem[];
}

/** Something eaten. `dietSlotId` is set when it was ticked off from the plan. */
export interface Meal {
  id: string;
  date: string;
  name: string;
  slot: string;
  kcal: number;
  protein: number;
  dietSlotId: string | null;
}

export const EVERY_DAY = -1;

export const useDiet = () => useLoad<DietSlot[]>("diet", "/diet");

export const useAddDietSlot = () => useAction<{ name: string; time: string | null }, DietSlot[]>((body) => api("/diet/slots", { method: "POST", body }), ["diet"]);

export const useUpdateDietSlot = () =>
  useAction<{ id: string; name: string; time: string | null }, DietSlot[]>(({ id, ...body }) => api(`/diet/slots/${id}`, { method: "PATCH", body }), ["diet"]);

export const useRemoveDietSlot = () => useAction<string, DietSlot[]>((id) => api(`/diet/slots/${id}`, { method: "DELETE" }), ["diet", "meals"]);

/** Sets what is planned for a meal on a weekday. An empty text removes it. */
export const useSetDietItem = () =>
  useAction<{ slotId: string } & DietItem, DietSlot[]>(
    ({ slotId, weekday, ...body }) =>
      body.text.trim() ? api(`/diet/slots/${slotId}/items/${weekday}`, { method: "PUT", body }) : api(`/diet/slots/${slotId}/items/${weekday}`, { method: "DELETE" }),
    ["diet"],
  );

export const useMeals = () => useLoad<Meal[]>("meals", `/meals${historyQuery()}`);

export const useAddMeal = () => useAction<Omit<Meal, "id" | "dietSlotId">, Meal>((body) => api("/meals", { method: "POST", body }), ["meals"]);

export const useRemoveMeal = () =>
  useAction<string, void, Meal[]>((id) => api(`/meals/${id}`, { method: "DELETE" }), ["meals"], { key: "meals", apply: (list, id) => list.filter((m) => m.id !== id) });

/** Ticks a planned meal as eaten, or unticks it. The server fills in the calories from the plan. */
export const useSetPlannedMeal = () =>
  useAction<{ date: string; slot: DietSlot; item: DietItem; eaten: boolean }, Meal[], Meal[]>(
    ({ date, slot, eaten }) => api(`/meals/planned/${date}/${slot.id}`, { method: "PUT", body: { eaten } }),
    ["meals"],
    {
      key: "meals",
      apply: (list, { date, slot, item, eaten }) => {
        const rest = list.filter((m) => !(m.date === date && m.dietSlotId === slot.id));
        return eaten ? [...rest, { id: `pending-${slot.id}`, date, name: item.text, slot: slot.name, kcal: item.kcal, protein: item.protein, dietSlotId: slot.id }] : rest;
      },
    },
  );

/** The planned meals for a date, in time order. */
export function dietFor(diet: DietSlot[], date: string) {
  const weekday = weekdayOf(date);
  return diet
    .map((slot) => ({ slot, item: slot.items.find((i) => i.weekday === weekday) ?? slot.items.find((i) => i.weekday === EVERY_DAY) }))
    .filter((x): x is { slot: DietSlot; item: DietItem } => !!x.item)
    .sort((a, b) => ((a.slot.time ?? "12:00") < (b.slot.time ?? "12:00") ? -1 : 1));
}

export const totals = (meals: Meal[]) => ({
  kcal: meals.reduce((sum, m) => sum + m.kcal, 0),
  protein: Math.round(meals.reduce((sum, m) => sum + m.protein, 0) * 10) / 10,
});

/** A food kept for reference, with how much and its calories. It can be logged to a day with one tap. */
export interface SavedFood {
  id: string;
  name: string;
  amount: string;
  kcal: number;
  protein: number;
  note: string;
}

export type SavedFoodInput = Omit<SavedFood, "id">;

export const useFoods = () => useLoad<SavedFood[]>("foods", "/foods");

export const useSaveFood = () =>
  useAction<{ id?: string } & SavedFoodInput, SavedFood>(({ id, ...body }) => (id ? api(`/foods/${id}`, { method: "PATCH", body }) : api("/foods", { method: "POST", body })), ["foods"]);

export const useRemoveFood = () => useAction<string, void>((id) => api(`/foods/${id}`, { method: "DELETE" }), ["foods"]);
