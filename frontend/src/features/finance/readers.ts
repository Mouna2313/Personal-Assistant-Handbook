/** Reading dates, amounts and bank messages as people write them, and when a bill falls due. No React here. */
import { fromDay, toDay } from "@/lib/dates";

/** The day a bill falls due between two dates (a month), or null when it does not fall in them. */
export function dueDateIn(bill: { dueDay: number }, from: string, to: string) {
  const start = fromDay(from);
  for (let i = 0; i < 3; i++) {
    const last = new Date(start.getFullYear(), start.getMonth() + i + 1, 0).getDate();
    const due = toDay(new Date(start.getFullYear(), start.getMonth() + i, Math.min(bill.dueDay, last)));
    if (due >= from && due <= to) return due;
  }
  return null;
}

/**
 * Every day a bill falls due between two dates: one day for a monthly bill, or each one for a bill that repeats
 * every so many days from its start date (every Monday, for a weekly one started on a Monday).
 */
export function dueDatesIn(bill: { dueDay: number; everyDays?: number | null; startDate?: string | null }, from: string, to: string): string[] {
  if (!bill.everyDays || !bill.startDate) {
    const one = dueDateIn(bill, from, to);
    return one ? [one] : [];
  }
  const step = bill.everyDays * 86400000;
  const start = fromDay(bill.startDate).getTime();
  const first = fromDay(from).getTime();
  // The first due day on or after `from`, counting whole steps from the start (and never before the start).
  let at = start >= first ? start : start + Math.ceil((first - start) / step) * step;
  const dates: string[] = [];
  // Days are read at noon, so a clock change never moves one onto the day before.
  for (; dates.length < 400; at += step) {
    const day = toDay(new Date(at + 12 * 3600000));
    if (day > to) break;
    dates.push(day);
  }
  return dates;
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };

/**
 * Reads a date as people write it: 2026-12-14, 14/12/2026, 14-12-26, 14 Dec 2026, 14-Dec-2026, Dec 14, 2026.
 * Day before month, as in India. Returns yyyy-mm-dd, or null.
 */
export function parseDate(text: string, fallbackYear = new Date().getFullYear()): string | null {
  const t = text.trim().toLowerCase().replace(/,/g, " ");
  const make = (y: number, m: number, d: number) => {
    if (y < 100) y += 2000;
    const date = new Date(y, m, d);
    return date.getMonth() === m && date.getDate() === d ? toDay(date) : null;
  };
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return make(+m[1], +m[2] - 1, +m[3]);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) return make(+m[3], +m[2] - 1, +m[1]);
  m = t.match(/^(\d{1,2})[\s/-]*([a-z]{3,9})[\s/-]*(\d{2,4})?/);
  if (m && MONTHS[m[2].slice(0, 4)] !== undefined) return make(m[3] ? +m[3] : fallbackYear, MONTHS[m[2].slice(0, 4)] ?? MONTHS[m[2].slice(0, 3)], +m[1]);
  if (m && MONTHS[m[2].slice(0, 3)] !== undefined) return make(m[3] ? +m[3] : fallbackYear, MONTHS[m[2].slice(0, 3)], +m[1]);
  m = t.match(/^([a-z]{3,9})\s+(\d{1,2})\s+(\d{2,4})/);
  if (m && MONTHS[m[1].slice(0, 3)] !== undefined) return make(+m[3], MONTHS[m[1].slice(0, 3)], +m[2]);
  return null;
}

/** Reads an amount from a cell: "₹1,250.50", "-500", "(500)", "Rs. 40". Keeps the sign. */
export function parseSignedAmount(text: string): number | null {
  const t = text.replace(/[₹,\s]|rs\.?|inr/gi, "");
  const negative = /^\(.*\)$/.test(t) || t.startsWith("-") || t.endsWith("-");
  const n = Number(t.replace(/[()+-]/g, ""));
  if (!t || !Number.isFinite(n) || n === 0) return null;
  return Math.round((negative ? -n : n) * 100) / 100;
}

/** What a bank or UPI message says: how much, which way, when, and with whom. Anything it cannot find is left out. */
export function parseBankMessage(text: string): { amount?: number; kind?: "expense" | "income"; date?: string; payee?: string } {
  const t = text.replace(/\s+/g, " ");
  const amount = t.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i) ?? t.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:rs|inr)\b/i);
  const lower = t.toLowerCase();
  const credited = /\b(credited|received|deposited|refund(ed)?)\b/.test(lower);
  const debited = /\b(debited|spent|paid|sent|withdrawn|purchase|debit)\b/.test(lower);
  const kind = credited && !debited ? "income" : debited ? "expense" : undefined;
  const dateText = t.match(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}[- ]?[A-Za-z]{3}[- ]?\d{2,4}|\d{4}-\d{2}-\d{2})\b/);
  const date = dateText ? (parseDate(dateText[1]) ?? undefined) : undefined;
  // Money in names who sent it ("from"); money out names who got it ("to", "at"). The account's own words are skipped.
  const stop = String.raw`(?=\s+(?:on|ref|upi|via|using|for|avl|a\/c|-)\b|\.(?:\s|$)|,|$)`;
  const name = String.raw`(?:VPA\s+)?(?!(?:your|a\/c|ac|acct|account)\b)([A-Za-z0-9@._&' -]{2,40}?)`;
  const toWho = new RegExp(String.raw`\b(?:to|at|towards)\s+` + name + stop, "i");
  const fromWho = new RegExp(String.raw`\bfrom\s+` + name + stop, "i");
  const order = kind === "income" ? [fromWho, toWho] : [toWho, fromWho];
  const payeeMatch = order.map((r) => t.match(r)).find(Boolean) ?? t.match(/\bInfo:?\s*([A-Za-z0-9@._&' -]{2,40})/i);
  let payee = payeeMatch?.[1]?.trim();
  // A UPI handle such as rapido.rides@axisbank reads better as "rapido rides".
  if (payee?.includes("@"))
    payee = payee
      .split("@")[0]
      .replace(/[._-]+/g, " ")
      .trim();
  return { amount: amount ? Number(amount[1].replace(/,/g, "")) : undefined, kind, date, payee: payee || undefined };
}
