import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Medicine } from '@prisma/client';
import { dayRange, DayRangeDto, dayString, dayStringOrNull, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { CreateMedicineDto, DOSE_SLOTS, UpdateMedicineDto } from './medicines.dto';

const view = (m: Medicine) => ({
  id: m.id,
  name: m.name,
  dose: m.dose,
  slots: m.slots,
  plan: m.plan,
  startDate: dayString(m.startDate),
  days: m.days,
  onDays: m.onDays,
  offDays: m.offDays,
  stock: m.stock,
  note: m.note,
  hormonal: m.hormonal,
  paused: m.paused,
  archivedOn: dayStringOrNull(m.archivedOn),
});

const today = () => parseDay(new Date().toISOString().slice(0, 10));
// Kept in the order of the day, whatever order they were ticked in.
const ordered = (slots: string[] | undefined) => slots && DOSE_SLOTS.filter((s) => slots.includes(s));

@Injectable()
export class MedicinesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Includes archived medicines, so past days can still show what was due then. */
  async list(userId: string) {
    return (await this.prisma.medicine.findMany({ where: { userId }, orderBy: { position: 'asc' } })).map(view);
  }

  private async own(userId: string, id: string) {
    const medicine = await this.prisma.medicine.findFirst({ where: { id, userId } });
    if (!medicine) throw new NotFoundException('That medicine does not exist');
    return medicine;
  }

  private data(dto: UpdateMedicineDto) {
    return {
      name: dto.name?.trim(),
      dose: dto.dose?.trim(),
      slots: ordered(dto.slots),
      plan: dto.plan,
      startDate: dto.startDate === undefined ? undefined : parseDay(dto.startDate),
      days: dto.days,
      onDays: dto.onDays,
      offDays: dto.offDays,
      stock: dto.stock,
      note: dto.note?.trim(),
      hormonal: dto.hormonal,
      paused: dto.paused,
    };
  }

  async create(userId: string, dto: CreateMedicineDto) {
    const last = await this.prisma.medicine.aggregate({ where: { userId }, _max: { position: true } });
    const data = this.data(dto);
    return view(
      await this.prisma.medicine.create({
        data: { ...data, userId, name: dto.name.trim(), slots: ordered(dto.slots)!, startDate: data.startDate ?? today(), position: (last._max.position ?? -1) + 1 },
      }),
    );
  }

  async update(userId: string, id: string, dto: UpdateMedicineDto) {
    await this.own(userId, id);
    return view(await this.prisma.medicine.update({ where: { id }, data: this.data(dto) }));
  }

  /** Archives the medicine from today on. One with no doses ticked is simply deleted. */
  async remove(userId: string, id: string) {
    await this.own(userId, id);
    const used = await this.prisma.doseCheck.count({ where: { medicineId: id } });
    if (used) await this.prisma.medicine.update({ where: { id }, data: { archivedOn: today() } });
    else await this.prisma.medicine.delete({ where: { id } });
  }

  async doses(userId: string, range: DayRangeDto) {
    const rows = await this.prisma.doseCheck.findMany({ where: { userId, date: dayRange(range) }, select: { date: true, medicineId: true, slot: true } });
    return rows.map((r) => ({ date: dayString(r.date), medicineId: r.medicineId, slot: r.slot }));
  }

  /** Ticks or unticks one dose, and moves the tablet count with it when one is kept. */
  async setDose(userId: string, day: string, medicineId: string, slot: string, taken: boolean) {
    if (!(DOSE_SLOTS as readonly string[]).includes(slot)) throw new BadRequestException('Unknown time of day');
    const medicine = await this.own(userId, medicineId);
    const date = parseDay(day);
    const where = { userId_date_medicineId_slot: { userId, date, medicineId, slot } };

    const stock = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.doseCheck.findUnique({ where });
      if (taken === !!existing) return medicine.stock;
      if (taken) await tx.doseCheck.create({ data: { userId, date, medicineId, slot } });
      else await tx.doseCheck.delete({ where });
      if (medicine.stock === null) return null;
      const next = Math.max(0, medicine.stock + (taken ? -1 : 1));
      await tx.medicine.update({ where: { id: medicineId }, data: { stock: next } });
      return next;
    });
    return { date: day, medicineId, slot, taken, stock };
  }
}
