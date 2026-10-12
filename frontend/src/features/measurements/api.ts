"use client";

import { api } from "@/lib/api";
import { historyQuery, useAction, useLoad } from "@/lib/query";

/** A body part that is measured, such as Waist. */
export interface MeasureType {
  id: string;
  name: string;
}

export interface Measurement {
  date: string;
  typeId: string;
  cm: number;
}

export const useMeasureTypes = () => useLoad<MeasureType[]>("measure-types", "/measure-types");

/** Replaces the list of body parts. A name that is left out loses its history. */
export const useSetMeasureTypes = () =>
  useAction<string[], MeasureType[]>((names) => api("/measure-types", { method: "PUT", body: { names } }), ["measure-types", "measurements"]);

export const useMeasurements = () => useLoad<Measurement[]>("measurements", `/measurements${historyQuery()}`);

/** Saves one day's tape measurements. null removes a value. */
export const useSetMeasurements = () =>
  useAction<{ date: string; values: Record<string, number | null> }, Measurement[]>(
    ({ date, values }) => api(`/measurements/${date}`, { method: "PUT", body: { values } }),
    ["measurements"],
  );
