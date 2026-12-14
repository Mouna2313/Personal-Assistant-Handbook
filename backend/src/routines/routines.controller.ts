import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { DayRangeDto, Today } from '../common/day';
import { OrderRoutinesDto, SaveRoutineDto, SetCheckDto } from './routines.dto';
import { RoutinesService } from './routines.service';

/** Self-care routines and the daily ticks against them. */
@Controller()
@UseGuards(AuthGuard)
export class RoutinesController {
  constructor(private readonly routines: RoutinesService) {}

  @Get('routines')
  list(@UserId() userId: string) {
    return this.routines.list(userId);
  }

  @Post('routines')
  create(@UserId() userId: string, @Body() body: SaveRoutineDto, @Today() today: Date) {
    return this.routines.create(userId, body, today);
  }

  // Declared before the ":id" routes, so "order" is not read as a routine id.
  @Put('routines/order')
  reorder(@UserId() userId: string, @Body() body: OrderRoutinesDto) {
    return this.routines.reorder(userId, body.ids);
  }

  @Patch('routines/:id')
  update(@UserId() userId: string, @Param('id') id: string, @Body() body: SaveRoutineDto, @Today() today: Date) {
    return this.routines.update(userId, id, body, today);
  }

  @Delete('routines/:id')
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param('id') id: string, @Today() today: Date) {
    await this.routines.remove(userId, id, today);
  }

  @Get('routine-checks')
  checks(@UserId() userId: string, @Query() range: DayRangeDto) {
    return this.routines.checks(userId, range);
  }

  @Put('routine-checks/:date/:routineId/:slot')
  setCheck(
    @UserId() userId: string,
    @Param('date') date: string,
    @Param('routineId') routineId: string,
    @Param('slot') slot: string,
    @Body() body: SetCheckDto,
  ) {
    return this.routines.setCheck(userId, date, routineId, slot, body.done);
  }
}
