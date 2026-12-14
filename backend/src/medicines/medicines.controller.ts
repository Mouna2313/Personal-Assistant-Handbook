import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { DayRangeDto, Today } from '../common/day';
import { CreateMedicineDto, SetDoseDto, UpdateMedicineDto } from './medicines.dto';
import { MedicinesService } from './medicines.service';

/** Medicines, their schedules, and the doses ticked off each day. */
@Controller()
@UseGuards(AuthGuard)
export class MedicinesController {
  constructor(private readonly medicines: MedicinesService) {}

  @Get('medicines')
  list(@UserId() userId: string) {
    return this.medicines.list(userId);
  }

  @Post('medicines')
  create(@UserId() userId: string, @Body() body: CreateMedicineDto, @Today() today: Date) {
    return this.medicines.create(userId, body, today);
  }

  @Patch('medicines/:id')
  update(@UserId() userId: string, @Param('id') id: string, @Body() body: UpdateMedicineDto) {
    return this.medicines.update(userId, id, body);
  }

  @Delete('medicines/:id')
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param('id') id: string, @Today() today: Date) {
    await this.medicines.remove(userId, id, today);
  }

  @Get('dose-checks')
  doses(@UserId() userId: string, @Query() range: DayRangeDto) {
    return this.medicines.doses(userId, range);
  }

  @Put('dose-checks/:date/:medicineId/:slot')
  setDose(
    @UserId() userId: string,
    @Param('date') date: string,
    @Param('medicineId') medicineId: string,
    @Param('slot') slot: string,
    @Body() body: SetDoseDto,
  ) {
    return this.medicines.setDose(userId, date, medicineId, slot, body.taken);
  }
}
