import { Injectable } from '@nestjs/common';
import { DayLog } from '@prisma/client';
import { dayRange, DayRangeDto, dayString, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { UpdateDayDto } from './days.dto';

function view(d: DayLog) {
  const { id: _id, userId: _userId, updatedAt: _updatedAt, ...rest } = d;
  return { ...rest, date: dayString(d.date) };
}

export type DayView = ReturnType<typeof view>;

@Injectable()
export class DaysService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, range: DayRangeDto): Promise<DayView[]> {
    const rows = await this.prisma.dayLog.findMany({ where: { userId, date: dayRange(range) }, orderBy: { date: 'asc' } });
    return rows.map(view);
  }

  /** Changes the given fields of one day, creating the day's row when it is the first entry. */
  async update(userId: string, day: string, dto: UpdateDayDto): Promise<DayView> {
    const date = parseDay(day);
    return view(await this.prisma.dayLog.upsert({ where: { userId_date: { userId, date } }, update: dto, create: { userId, date, ...dto } }));
  }
}
