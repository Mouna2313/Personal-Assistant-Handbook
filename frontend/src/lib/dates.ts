/** Calendar days are handled as "YYYY-MM-DD" strings in the person's own time zone. */

const pad = (n: number) => String(n).padStart(2, "0");

export const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const today = () => toDay(new Date());

export function fromDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day: string, n: number): string {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

/** Whole days from `a` to `b`: positive when `b` is later. */
export const diffDays = (a: string, b: string) => Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 86_400_000);

/** 0 is Sunday. */
export const weekdayOf = (day: string) => fromDay(day).getDay();

/** The `n` days ending on `end`, oldest first. */
export const lastDays = (n: number, end = today()) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const formatDay = (day: string, options: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  fromDay(day).toLocaleDateString("en-GB", options);

/** "Today", "Yesterday", or the date. */
export function relativeDay(day: string) {
  const n = diffDays(day, today());
  return n === 0 ? "Today" : n === 1 ? "Yesterday" : n === -1 ? "Tomorrow" : formatDay(day);
}

/** Minutes since midnight for an "HH:MM" time. */
export function clockMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** "21:30" as "9:30 pm". */
export function formatTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? "pm" : "am"}`;
}

/** 430 as "7 h 10 min". */
export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}
