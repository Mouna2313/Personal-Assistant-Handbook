import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { DayRangeDto } from '../common/day';
import { UpdateDayDto } from './days.dto';
import { DaysService } from './days.service';

/** The single-value facts of each day: water, steps, sleep, mood, screen time, period flow. */
@Controller('days')
@UseGuards(AuthGuard)
export class DaysController {
  constructor(private readonly days: DaysService) {}

  @Get()
  list(@UserId() userId: string, @Query() range: DayRangeDto) {
    return this.days.list(userId, range);
  }

  @Patch(':date')
  update(@UserId() userId: string, @Param('date') date: string, @Body() body: UpdateDayDto) {
    return this.days.update(userId, date, body);
  }
}
