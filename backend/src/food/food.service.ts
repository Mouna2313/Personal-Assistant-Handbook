import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Meal, SavedFood } from '@prisma/client';
import { dayRange, DayRangeDto, dayString, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { AddMealDto, SaveDietItemDto, SaveDietSlotDto, SaveFoodDto } from './food.dto';

/** -1 is the item used on every day; 0 (Sunday) to 6 overrides a single weekday. */
const EVERY_DAY = -1;

const mealView = (m: Meal) => ({
  id: m.id,
  date: dayString(m.date),
  name: m.name,
  slot: m.slot,
  kcal: m.kcal,
  protein: m.protein.toNumber(),
  dietSlotId: m.dietSlotId,
});

const foodView = (f: SavedFood) => ({ id: f.id, name: f.name, amount: f.amount, kcal: f.kcal, protein: f.protein.toNumber(), note: f.note });

const foodData = (dto: SaveFoodDto) => ({ name: dto.name.trim(), amount: dto.amount?.trim() ?? '', kcal: dto.kcal, protein: dto.protein, note: dto.note?.trim() ?? '' });

@Injectable()
export class FoodService {
  constructor(private readonly prisma: PrismaService) {}

  /* ---- diet plan ---- */

  async diet(userId: string) {
    const slots = await this.prisma.dietSlot.findMany({ where: { userId }, orderBy: { position: 'asc' }, include: { items: true } });
    return slots.map((s) => ({
      id: s.id,
      name: s.name,
      time: s.time,
      items: s.items.map((i) => ({ weekday: i.weekday, text: i.text, kcal: i.kcal, protein: i.protein.toNumber() })),
    }));
  }

  private async ownSlot(userId: string, id: string) {
    const slot = await this.prisma.dietSlot.findFirst({ where: { id, userId } });
    if (!slot) throw new NotFoundException('That meal is not in your plan');
    return slot;
  }

  async addSlot(userId: string, dto: SaveDietSlotDto) {
    const last = await this.prisma.dietSlot.aggregate({ where: { userId }, _max: { position: true } });
    await this.prisma.dietSlot.create({ data: { userId, name: dto.name.trim(), time: dto.time ?? null, position: (last._max.position ?? -1) + 1 } });
    return this.diet(userId);
  }

  async updateSlot(userId: string, id: string, dto: SaveDietSlotDto) {
    await this.ownSlot(userId, id);
    await this.prisma.dietSlot.update({ where: { id }, data: { name: dto.name.trim(), time: dto.time ?? null } });
    return this.diet(userId);
  }

  async removeSlot(userId: string, id: string) {
    await this.prisma.dietSlot.deleteMany({ where: { id, userId } });
    return this.diet(userId);
  }

  private weekday(value: string) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < EVERY_DAY || n > 6) throw new BadRequestException('Weekday must be -1 (every day) or 0 to 6');
    return n;
  }

  async setItem(userId: string, slotId: string, weekdayParam: string, dto: SaveDietItemDto) {
    await this.ownSlot(userId, slotId);
    const weekday = this.weekday(weekdayParam);
    const data = { text: dto.text.trim(), kcal: dto.kcal, protein: dto.protein };
    await this.prisma.dietItem.upsert({ where: { slotId_weekday: { slotId, weekday } }, update: data, create: { slotId, weekday, ...data } });
    return this.diet(userId);
  }

  async removeItem(userId: string, slotId: string, weekdayParam: string) {
    await this.ownSlot(userId, slotId);
    await this.prisma.dietItem.deleteMany({ where: { slotId, weekday: this.weekday(weekdayParam) } });
    return this.diet(userId);
  }

  /* ---- meals eaten ---- */

  async meals(userId: string, range: DayRangeDto) {
    const rows = await this.prisma.meal.findMany({ where: { userId, date: dayRange(range) }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] });
    return rows.map(mealView);
  }

  async addMeal(userId: string, dto: AddMealDto) {
    const meal = await this.prisma.meal.create({
      data: { userId, date: parseDay(dto.date), name: dto.name.trim(), slot: dto.slot.trim(), kcal: dto.kcal, protein: dto.protein },
    });
    return mealView(meal);
  }

  async removeMeal(userId: string, id: string) {
    await this.prisma.meal.deleteMany({ where: { id, userId } });
  }

  /**
   * Ticks or unticks a planned meal for a day. The calories come from the plan as it stands now,
   * read on the server, so the client cannot log a planned meal with made-up numbers.
   */
  async setPlanned(userId: string, day: string, slotId: string, eaten: boolean) {
    const date = parseDay(day);
    const slot = await this.prisma.dietSlot.findFirst({ where: { id: slotId, userId }, include: { items: true } });
    if (!slot) throw new NotFoundException('That meal is not in your plan');

    await this.prisma.meal.deleteMany({ where: { userId, date, dietSlotId: slotId } });
    if (eaten) {
      const weekday = date.getUTCDay();
      const item = slot.items.find((i) => i.weekday === weekday) ?? slot.items.find((i) => i.weekday === EVERY_DAY);
      if (!item) throw new BadRequestException('Nothing is planned for that meal on this day');
      await this.prisma.meal.create({ data: { userId, date, name: item.text, slot: slot.name, kcal: item.kcal, protein: item.protein, dietSlotId: slotId } });
    }
    return this.meals(userId, { from: day, to: day });
  }

  /* ---- saved foods ---- */

  async foods(userId: string) {
    return (await this.prisma.savedFood.findMany({ where: { userId }, orderBy: { name: 'asc' } })).map(foodView);
  }

  async addFood(userId: string, dto: SaveFoodDto) {
    return foodView(await this.prisma.savedFood.create({ data: { userId, ...foodData(dto) } }));
  }

  async updateFood(userId: string, id: string, dto: SaveFoodDto) {
    const found = await this.prisma.savedFood.findFirst({ where: { id, userId } });
    if (!found) throw new NotFoundException('That food is not in your list');
    return foodView(await this.prisma.savedFood.update({ where: { id }, data: foodData(dto) }));
  }

  async removeFood(userId: string, id: string) {
    await this.prisma.savedFood.deleteMany({ where: { id, userId } });
  }
}
