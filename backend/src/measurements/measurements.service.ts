import { BadRequestException, Injectable } from '@nestjs/common';
import { assertNotFuture, dayRange, DayRangeDto, dayString, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';

const DEFAULT_TYPES = ['Chest', 'Waist', 'Hips', 'Thigh', 'Upper arm', 'Neck'];

@Injectable()
export class MeasurementsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The person's body parts in display order. A starter list is created the first time. */
  async types(userId: string) {
    const select = { id: true, name: true, position: true };
    let rows = await this.prisma.measureType.findMany({ where: { userId }, orderBy: { position: 'asc' }, select });
    if (!rows.length) {
      await this.prisma.measureType.createMany({ data: DEFAULT_TYPES.map((name, position) => ({ userId, name, position })), skipDuplicates: true });
      rows = await this.prisma.measureType.findMany({ where: { userId }, orderBy: { position: 'asc' }, select });
    }
    return rows;
  }

  async setTypes(userId: string, rawNames: string[]) {
    const names = [...new Set(rawNames.map((n) => n.trim()).filter(Boolean))];
    if (!names.length) throw new BadRequestException('Keep at least one body part');
    await this.prisma.$transaction([
      this.prisma.measureType.deleteMany({ where: { userId, name: { notIn: names } } }),
      ...names.map((name, position) =>
        this.prisma.measureType.upsert({ where: { userId_name: { userId, name } }, update: { position }, create: { userId, name, position } }),
      ),
    ]);
    return this.types(userId);
  }

  async list(userId: string, range: DayRangeDto) {
    const rows = await this.prisma.measurement.findMany({
      where: { userId, date: dayRange(range) },
      orderBy: { date: 'asc' },
      select: { date: true, typeId: true, cm: true },
    });
    return rows.map((r) => ({ date: dayString(r.date), typeId: r.typeId, cm: r.cm.toNumber() }));
  }

  async setDay(userId: string, day: string, values: Record<string, number | null>) {
    const date = parseDay(day);
    assertNotFuture(date);
    const owned = new Set((await this.prisma.measureType.findMany({ where: { userId }, select: { id: true } })).map((t) => t.id));
    for (const [typeId, cm] of Object.entries(values)) {
      if (!owned.has(typeId)) throw new BadRequestException('Unknown body part');
      if (cm !== null && (typeof cm !== 'number' || !(cm > 0) || cm > 400)) throw new BadRequestException('A measurement must be between 0 and 400 cm');
    }
    await this.prisma.$transaction(
      Object.entries(values).map(([typeId, cm]) =>
        cm === null
          ? this.prisma.measurement.deleteMany({ where: { userId, date, typeId } })
          : this.prisma.measurement.upsert({
              where: { userId_date_typeId: { userId, date, typeId } },
              update: { cm },
              create: { userId, date, typeId, cm },
            }),
      ),
    );
    return this.list(userId, { from: day, to: day });
  }
}
