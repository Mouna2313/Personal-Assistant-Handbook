/** A refused request. `message` is ready to show to the person. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Json = Record<string, unknown> | unknown[];

/**
 * Calls the API on this app's own origin (Next.js passes /api through to NestJS),
 * so the sign-in cookie is sent automatically.
 */
export async function api<T>(path: string, init: { method?: string; body?: Json } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? "GET",
      credentials: "same-origin",
      headers: init.body ? { "content-type": "application/json" } : undefined,
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "The server could not be reached. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (res.ok) return data as T;

  // NestJS sends { message }, where validation failures are a list of messages.
  const raw = res.status === 429 ? "Too many tries. Wait a minute and try again." : (data?.message ?? "That did not work. Try again.");
  const text: string = Array.isArray(raw) ? raw[0] : raw;
  throw new ApiError(res.status, text.charAt(0).toUpperCase() + text.slice(1));
}
