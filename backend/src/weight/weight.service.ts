import { Injectable } from '@nestjs/common';
import { assertNotFuture, dayRange, DayRangeDto, dayString, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { WeightEntryView } from './weight.dto';

@Injectable()
export class WeightService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, range: DayRangeDto): Promise<WeightEntryView[]> {
    const rows = await this.prisma.weightEntry.findMany({
      where: { userId, date: dayRange(range) },
      orderBy: { date: 'asc' },
      select: { date: true, kg: true },
    });
    return rows.map((r) => ({ date: dayString(r.date), kg: r.kg.toNumber() }));
  }

  async set(userId: string, day: string, kg: number): Promise<WeightEntryView> {
    const date = parseDay(day);
    assertNotFuture(date);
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
