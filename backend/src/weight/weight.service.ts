import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.module';
import { WeightEntryView } from './weight.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar day has no time zone, so it is stored and compared at midnight UTC. */
export function parseDay(value: string): Date {
  const date = DATE.test(value) ? new Date(`${value}T00:00:00.000Z`) : new Date(NaN);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('Date must be a real day written as YYYY-MM-DD');
  }
  return date;
}

@Injectable()
export class WeightService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, from?: string, to?: string): Promise<WeightEntryView[]> {
    const rows = await this.prisma.weightEntry.findMany({
      where: { userId, date: { gte: from ? parseDay(from) : undefined, lte: to ? parseDay(to) : undefined } },
      orderBy: { date: 'asc' },
      select: { date: true, kg: true },
    });
    return rows.map((r) => ({ date: r.date.toISOString().slice(0, 10), kg: r.kg.toNumber() }));
  }

  async set(userId: string, day: string, kg: number): Promise<WeightEntryView> {
    const date = parseDay(day);
    // "Today" starts up to 14 hours earlier in the furthest-ahead time zone than it does in UTC.
    if (date.getTime() > Date.now() + 14 * 60 * 60 * 1000) throw new BadRequestException('A weigh-in cannot be in the future');
    const row = await this.prisma.weightEntry.upsert({
      where: { userId_date: { userId, date } },
      update: { kg },
      create: { userId, date, kg },
    });
    return { date: day, kg: row.kg.toNumber() };
  }

  async remove(userId: string, day: string): Promise<void> {
    await this.prisma.weightEntry.deleteMany({ where: { userId, date: parseDay(day) } });
  }
}
