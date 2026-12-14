import { today } from "./dates";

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

type Json = object;

/** The person's own date, so the server files "today" under the same day the screen shows. */
const dayHeader = () => ({ "x-client-day": today() });

function failure(status: number, data: { message?: string | string[] } | null) {
  // NestJS sends { message }, where validation failures are a list of messages.
  const raw = status === 429 ? "Too many tries. Wait a minute and try again." : (data?.message ?? "That did not work. Try again.");
  const text: string = Array.isArray(raw) ? raw[0] : raw;
  return new ApiError(status, text.charAt(0).toUpperCase() + text.slice(1));
}

/** Sends a picture to the server and returns where it now lives. */
export const uploadFile = (file: Blob): Promise<{ id: string; url: string }> => uploadTo("/files", file, "photo");

/** Sends one file to an API path as the form field "file", and returns the answer. */
export async function uploadTo<T>(path: string, file: Blob, name: string): Promise<T> {
  const form = new FormData();
  form.append("file", file, name);
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: "POST", credentials: "same-origin", headers: dayHeader(), body: form });
  } catch {
    throw new ApiError(0, "The server could not be reached. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw failure(res.status, data);
  return data;
}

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
      headers: init.body ? { ...dayHeader(), "content-type": "application/json" } : dayHeader(),
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "The server could not be reached. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (res.ok) return data as T;
  throw failure(res.status, data);
}
