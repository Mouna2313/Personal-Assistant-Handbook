"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./api";

export interface Me {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  hasPassword: boolean;
  hasGoogle: boolean;
  emailVerified: boolean;
}

export interface AuthOptions {
  google: boolean;
  registration: boolean;
}

const ME_KEY = ["me"];

/** The signed-in person, or null when signed out. */
export function useMe() {
  return useQuery<Me | null>({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return await api<Me>("/auth/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useAuthOptions() {
  return useQuery<AuthOptions>({ queryKey: ["auth-options"], queryFn: () => api<AuthOptions>("/auth/config"), staleTime: Infinity });
}

/** Sign-in actions. Each one refreshes "me" so the screens react at once. */
export function useAuthActions() {
  const queryClient = useQueryClient();
  const refresh = async () => {
    // Another account's cached records must never be shown to the next person on this browser.
    queryClient.clear();
    await queryClient.invalidateQueries({ queryKey: ME_KEY });
  };
  return {
    login: async (email: string, password: string) => {
      await api("/auth/login", { method: "POST", body: { email, password } });
      await refresh();
    },
    register: async (name: string, email: string, password: string) => {
      await api("/auth/register", { method: "POST", body: { name: name || undefined, email, password } });
      await refresh();
    },
    forgot: (email: string) => api("/auth/forgot", { method: "POST", body: { email } }),
    reset: async (token: string, newPassword: string) => {
      await api("/auth/reset", { method: "POST", body: { token, newPassword } });
      await refresh();
    },
    verify: (token: string) => api("/auth/verify", { method: "POST", body: { token } }),
    logout: async () => {
      await api("/auth/logout", { method: "POST" });
      await refresh();
    },
  };
}

export const firstName = (me: Me | null | undefined) => (me?.name ?? "").trim().split(/\s+/)[0] ?? "";
