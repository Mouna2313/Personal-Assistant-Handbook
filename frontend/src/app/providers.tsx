"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { useAuthActions } from "@/lib/auth";

const ToastContext = createContext<(text: string) => void>(() => {});

/** Shows a short message at the bottom of the screen for a few seconds. */
export const useToast = () => useContext(ToastContext);

/**
 * Emailed links arrive as /#reset=<secret> or /#verify=<secret>. The secret sits after the # so it is
 * never sent to the server in a page address. This picks it up wherever the link lands.
 */
function EmailLinks() {
  const router = useRouter();
  const { verify } = useAuthActions();
  const toast = useToast();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const reset = hash.get("reset");
    const verifyToken = hash.get("verify");
    if (reset && window.location.pathname !== "/reset") {
      handled.current = true;
      router.replace(`/reset#reset=${reset}`);
    } else if (verifyToken) {
      handled.current = true;
      window.history.replaceState(null, "", window.location.pathname);
      verify(verifyToken)
        .then(() => toast("Email confirmed."))
        .catch((e) => toast(e instanceof ApiError ? e.message : "That link did not work."));
    }
  }, [router, verify, toast]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } } }));
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 6000);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ToastContext.Provider value={toast}>
        <EmailLinks />
        {children}
        {message && (
          <div
            role="status"
            className="fixed bottom-[calc(96px+env(safe-area-inset-bottom,0px))] left-1/2 z-50 max-w-[calc(100%-32px)] -translate-x-1/2 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-surface shadow-lg"
          >
            {message}
          </div>
        )}
      </ToastContext.Provider>
    </QueryClientProvider>
  );
}
