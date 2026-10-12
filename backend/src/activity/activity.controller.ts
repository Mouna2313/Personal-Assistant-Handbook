import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { DayRangeDto } from '../common/day';
import { AddActivityDto, SavePlanDayDto, SetExercisesDto } from './activity.dto';
import { ActivityService } from './activity.service';

/** The weekly gym plan, the exercises done each day, and any other activity. */
@Controller()
@UseGuards(AuthGuard)
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get('workout-plan')
  plan(@UserId() userId: string) {
    return this.activity.plan(userId);
  }

  @Put('workout-plan/:weekday')
  savePlanDay(@UserId() userId: string, @Param('weekday') weekday: string, @Body() body: SavePlanDayDto) {
    return this.activity.savePlanDay(userId, weekday, body);
  }

  @Get('exercise-logs')
  exercises(@UserId() userId: string, @Query() range: DayRangeDto) {
    return this.activity.exercises(userId, range);
  }

  @Put('exercise-logs/:date')
  setExercises(@UserId() userId: string, @Param('date') date: string, @Body() body: SetExercisesDto) {
    return this.activity.setExercises(userId, date, body.entries);
  }

  @Get('activities')
  activities(@UserId() userId: string, @Query() range: DayRangeDto) {
    return this.activity.activities(userId, range);
  }

  @Post('activities')
  addActivity(@UserId() userId: string, @Body() body: AddActivityDto) {
    return this.activity.addActivity(userId, body);
  }

  @Delete('activities/:id')
  @HttpCode(204)
  async removeActivity(@UserId() userId: string, @Param('id') id: string) {
    await this.activity.removeActivity(userId, id);
  }
}
