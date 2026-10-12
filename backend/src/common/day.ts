import { BadRequestException } from '@nestjs/common';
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
