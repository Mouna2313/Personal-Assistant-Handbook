import { Body, Controller, Delete, Get, HttpCode, Param, Put, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { DayRangeDto } from '../common/day';
import { SetWeightDto } from './weight.dto';
import { WeightService } from './weight.service';

/** Weigh-ins, one per day. Every route works on the signed-in user's own entries only. */
@Controller('weights')
@UseGuards(AuthGuard)
export class WeightController {
  constructor(private readonly weights: WeightService) {}

  @Get()
  list(@UserId() userId: string, @Query() range: DayRangeDto) {
    return this.weights.list(userId, range);
  }

  /** Creates the day's weigh-in, or replaces it. */
  @Put(':date')
  set(@UserId() userId: string, @Param('date') date: string, @Body() body: SetWeightDto) {
    return this.weights.set(userId, date, body.kg);
  }

  @Delete(':date')
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param('date') date: string) {
    await this.weights.remove(userId, date);
  }
}
