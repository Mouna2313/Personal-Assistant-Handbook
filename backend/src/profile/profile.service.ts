import { Injectable } from '@nestjs/common';
import { Profile } from '@prisma/client';
import { dayStringOrNull, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { UpdateProfileDto } from './profile.dto';

/** The profile as the API returns it: plain numbers and YYYY-MM-DD strings. */
function view(p: Profile) {
  const { userId: _userId, updatedAt: _updatedAt, ...rest } = p;
  return {
    ...rest,
    startDate: dayStringOrNull(p.startDate),
    goalDate: dayStringOrNull(p.goalDate),
    startWeightKg: p.startWeightKg?.toNumber() ?? null,
    goalWeightKg: p.goalWeightKg?.toNumber() ?? null,
  };
}

@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  /** Everyone has a profile: it is created with the default targets the first time it is asked for. */
  async get(userId: string) {
    return view(await this.prisma.profile.upsert({ where: { userId }, update: {}, create: { userId } }));
  }

  async update(userId: string, dto: UpdateProfileDto) {
    const { startDate, goalDate, activityTypes, ...rest } = dto;
    const data = {
      ...rest,
      ...(startDate !== undefined ? { startDate: startDate === null ? null : parseDay(startDate) } : {}),
      ...(goalDate !== undefined ? { goalDate: goalDate === null ? null : parseDay(goalDate) } : {}),
      ...(activityTypes ? { activityTypes: [...new Set(activityTypes.map((t) => t.trim()).filter(Boolean))] } : {}),
    };
    return view(await this.prisma.profile.upsert({ where: { userId }, update: data, create: { userId, ...data } }));
  }
}
