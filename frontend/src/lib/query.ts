"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/app/providers";
import { api, ApiError } from "./api";
import { addDays, today } from "./dates";

/** Day-by-day records are loaded this far back: enough for streaks, charts and cycle averages. */
export const historyQuery = () => `?from=${addDays(today(), -400)}`;

/** Loads a list (or object) from the API and keeps it under `key`. */
export function useLoad<T>(key: string, path: string) {
  return useQuery<T>({ queryKey: [key], queryFn: () => api<T>(path) });
}

/**
 * A change sent to the server. Afterwards the lists named in `refresh` are loaded again.
 * With `optimistic`, the screen changes at once and is put back if the server refuses.
 */
export function useAction<V, R = unknown, C = unknown>(
  run: (input: V) => Promise<R>,
  refresh: string[],
  optimistic?: { key: string; apply: (current: C, input: V) => C },
) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation<R, Error, V, { previous: C | undefined } | undefined>({
    mutationFn: run,
    onMutate: async (input) => {
      if (!optimistic) return undefined;
      await queryClient.cancelQueries({ queryKey: [optimistic.key] });
      const previous = queryClient.getQueryData<C>([optimistic.key]);
      if (previous !== undefined) queryClient.setQueryData<C>([optimistic.key], optimistic.apply(previous, input));
      return { previous };
    },
    onError: (error, _input, context) => {
      if (optimistic && context?.previous !== undefined) queryClient.setQueryData([optimistic.key], context.previous);
      toast(error instanceof ApiError ? error.message : "That did not save. Try again.");
    },
    onSettled: () => Promise.all(refresh.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  });
}
