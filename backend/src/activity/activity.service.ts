import { BadRequestException, Injectable } from '@nestjs/common';
import { dayRange, DayRangeDto, dayString, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { AddActivityDto, ExerciseEntryDto, SavePlanDayDto } from './activity.dto';

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  /* ---- gym plan ---- */

  /** All seven weekdays (0 = Sunday), with rest days as empty exercise lists. */
  async plan(userId: string) {
    const rows = await this.prisma.planDay.findMany({ where: { userId } });
    return [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
      const row = rows.find((r) => r.weekday === weekday);
      return { weekday, title: row?.title ?? '', exercises: row?.exercises ?? [] };
    });
  }

  async savePlanDay(userId: string, weekdayParam: string, dto: SavePlanDayDto) {
    const weekday = Number(weekdayParam);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new BadRequestException('Weekday must be 0 (Sunday) to 6');
    const data = { title: dto.title.trim(), exercises: [...new Set(dto.exercises.map((e) => e.trim()).filter(Boolean))] };
    await this.prisma.planDay.upsert({ where: { userId_weekday: { userId, weekday } }, update: data, create: { userId, weekday, ...data } });
    return this.plan(userId);
  }

  /* ---- what was done ---- */

  async exercises(userId: string, range: DayRangeDto) {
    const rows = await this.prisma.exerciseLog.findMany({ where: { userId, date: dayRange(range) }, orderBy: { date: 'asc' } });
    return rows.map((r) => ({ date: dayString(r.date), name: r.name, done: r.done, kg: r.kg?.toNumber() ?? null }));
  }

  /** Saves the given exercises for a day. An entry that is not done and has no weight is removed. */
  async setExercises(userId: string, day: string, entries: ExerciseEntryDto[]) {
    const date = parseDay(day);
    await this.prisma.$transaction(
      entries.map((e) => {
        const name = e.name.trim();
        const kg = e.kg ?? null;
        return !e.done && kg === null
          ? this.prisma.exerciseLog.deleteMany({ where: { userId, date, name } })
          : this.prisma.exerciseLog.upsert({
              where: { userId_date_name: { userId, date, name } },
              update: { done: e.done, kg },
              create: { userId, date, name, done: e.done, kg },
            });
      }),
    );
    return this.exercises(userId, { from: day, to: day });
  }

  async activities(userId: string, range: DayRangeDto) {
    const rows = await this.prisma.activityLog.findMany({ where: { userId, date: dayRange(range) }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] });
    return rows.map((r) => ({ id: r.id, date: dayString(r.date), name: r.name, minutes: r.minutes }));
  }

  async addActivity(userId: string, dto: AddActivityDto) {
    const row = await this.prisma.activityLog.create({ data: { userId, date: parseDay(dto.date), name: dto.name.trim(), minutes: dto.minutes } });
    return { id: row.id, date: dto.date, name: row.name, minutes: row.minutes };
  }

  async removeActivity(userId: string, id: string) {
    await this.prisma.activityLog.deleteMany({ where: { id, userId } });
  }
}
