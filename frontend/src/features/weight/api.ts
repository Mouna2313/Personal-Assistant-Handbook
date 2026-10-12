"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface WeightEntry {
  /** YYYY-MM-DD */
  date: string;
  kg: number;
}

const KEY = ["weights"];

/** Every weigh-in, oldest first. */
export function useWeights() {
  return useQuery<WeightEntry[]>({ queryKey: KEY, queryFn: () => api<WeightEntry[]>("/weights") });
}

export function useSetWeight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ date, kg }: WeightEntry) => api<WeightEntry>(`/weights/${date}`, { method: "PUT", body: { kg } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteWeight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (date: string) => api<void>(`/weights/${date}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
