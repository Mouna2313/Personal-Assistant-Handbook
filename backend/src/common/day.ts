import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { IsISO8601, IsOptional, ValidateIf } from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Matches a clock time written as "HH:MM" on the 24-hour clock. */
export const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A calendar day has no time zone, so it is stored and compared at midnight UTC. */
export function parseDay(value: string): Date {
  const date = DAY.test(value) ? new Date(`${value}T00:00:00.000Z`) : new Date(NaN);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('Date must be a real day written as YYYY-MM-DD');
  }
  return date;
}

export const dayString = (date: Date): string => date.toISOString().slice(0, 10);

export const dayStringOrNull = (date: Date | null): string | null => (date ? dayString(date) : null);

/** "Today" starts up to 14 hours earlier in the furthest-ahead time zone than it does in UTC. */
export function assertNotFuture(date: Date) {
  if (date.getTime() > Date.now() + 14 * 60 * 60 * 1000) throw new BadRequestException('The date cannot be in the future');
}

/** The header the app sends with the person's own date, as their device's clock shows it. */
export const CLIENT_DAY_HEADER = 'x-client-day';

/**
 * The person's "today". The server runs on UTC, which is a different date for part of the day
 * almost everywhere (before 05:30 in India, for example), so the app sends its own date.
 * It is used only when it is a real day within the span of time zones on Earth; otherwise UTC's date.
 */
export function clientToday(header: string | string[] | undefined): Date {
  const utc = parseDay(new Date().toISOString().slice(0, 10));
  const value = Array.isArray(header) ? header[0] : header;
  if (!value || !DAY.test(value)) return utc;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return utc;
  // Time zones run from UTC-12 to UTC+14, so a real local date is never more than a day from UTC's.
  return Math.abs(date.getTime() - utc.getTime()) <= 24 * 60 * 60 * 1000 ? date : utc;
}

/** The person's own date for this request, from the header the app sends. */
export const Today = createParamDecorator((_: unknown, context: ExecutionContext): Date => {
  return clientToday(context.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>().headers[CLIENT_DAY_HEADER]);
});

/** Optional ?from=YYYY-MM-DD&to=YYYY-MM-DD, both inclusive. */
export class DayRangeDto {
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;
}

export const dayRange = (range: DayRangeDto) => ({
  gte: range.from ? parseDay(range.from) : undefined,
  lte: range.to ? parseDay(range.to) : undefined,
});

/** Lets a field be sent as null (to clear it) while still validating any real value. */
export const Nullable = () => ValidateIf((_, value) => value !== null);
