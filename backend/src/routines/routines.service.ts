import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Routine } from '@prisma/client';
import { dayRange, DayRangeDto, dayString, dayStringOrNull, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { ROUTINE_SLOTS, SaveRoutineDto } from './routines.dto';

const view = (r: Routine) => ({
  id: r.id,
  name: r.name,
  category: r.category,
  icon: r.icon,
  slots: r.slots,
  weekdays: r.weekdays,
  everyDays: r.everyDays,
  fromDate: dayStringOrNull(r.fromDate),
  createdOn: dayString(r.createdOn),
  archivedOn: dayStringOrNull(r.archivedOn),
});

const today = () => parseDay(new Date().toISOString().slice(0, 10));

@Injectable()
export class RoutinesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Includes archived routines, so past days can still show what was due then. */
  async list(userId: string) {
    return (await this.prisma.routine.findMany({ where: { userId }, orderBy: { position: 'asc' } })).map(view);
  }

  private async own(userId: string, id: string) {
    const routine = await this.prisma.routine.findFirst({ where: { id, userId } });
    if (!routine) throw new NotFoundException('That routine does not exist');
    return routine;
  }

  private data(dto: SaveRoutineDto, existing?: Routine) {
    const everyDays = dto.everyDays ?? null;
    return {
      name: dto.name.trim(),
      category: dto.category,
      icon: dto.icon,
      slots: dto.slots,
      weekdays: everyDays ? [] : [...dto.weekdays].sort(),
      everyDays,
      // The count restarts when "every N days" is switched on or its length changes.
      fromDate: everyDays ? (existing && existing.everyDays === everyDays && existing.fromDate ? existing.fromDate : today()) : null,
    };
  }

  async create(userId: string, dto: SaveRoutineDto) {
    const last = await this.prisma.routine.aggregate({ where: { userId }, _max: { position: true } });
    return view(await this.prisma.routine.create({ data: { userId, position: (last._max.position ?? -1) + 1, createdOn: today(), ...this.data(dto) } }));
  }

  async update(userId: string, id: string, dto: SaveRoutineDto) {
    const existing = await this.own(userId, id);
    return view(await this.prisma.routine.update({ where: { id }, data: this.data(dto, existing) }));
  }

  /** Archives the routine from today on. One with no ticks at all is simply deleted. */
  async remove(userId: string, id: string) {
    await this.own(userId, id);
    const used = await this.prisma.routineCheck.count({ where: { routineId: id } });
    if (used) await this.prisma.routine.update({ where: { id }, data: { archivedOn: today() } });
    else await this.prisma.routine.delete({ where: { id } });
  }

  async reorder(userId: string, ids: string[]) {
    await this.prisma.$transaction(ids.map((id, position) => this.prisma.routine.updateMany({ where: { id, userId }, data: { position } })));
    return this.list(userId);
  }

  async checks(userId: string, range: DayRangeDto) {
    const rows = await this.prisma.routineCheck.findMany({ where: { userId, date: dayRange(range) }, select: { date: true, routineId: true, slot: true } });
    return rows.map((r) => ({ date: dayString(r.date), routineId: r.routineId, slot: r.slot }));
  }

  async setCheck(userId: string, day: string, routineId: string, slot: string, done: boolean) {
    if (!(ROUTINE_SLOTS as readonly string[]).includes(slot)) throw new BadRequestException('Unknown time of day');
    await this.own(userId, routineId);
    const date = parseDay(day);
    if (done) {
      await this.prisma.routineCheck.upsert({
        where: { userId_date_routineId_slot: { userId, date, routineId, slot } },
        update: {},
        create: { userId, date, routineId, slot },
      });
    } else {
      await this.prisma.routineCheck.deleteMany({ where: { userId, date, routineId, slot } });
    }
    return { date: day, routineId, slot, done };
  }
}
