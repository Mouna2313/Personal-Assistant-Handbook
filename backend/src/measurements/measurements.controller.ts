import { Body, Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { DayRangeDto } from '../common/day';
import { SetMeasurementsDto, SetMeasureTypesDto } from './measurements.dto';
import { MeasurementsService } from './measurements.service';

/** Body measurements in centimetres, per body part and day. */
@Controller()
@UseGuards(AuthGuard)
export class MeasurementsController {
  constructor(private readonly measurements: MeasurementsService) {}

  @Get('measure-types')
  types(@UserId() userId: string) {
    return this.measurements.types(userId);
  }

  @Put('measure-types')
  setTypes(@UserId() userId: string, @Body() body: SetMeasureTypesDto) {
    return this.measurements.setTypes(userId, body.names);
  }

  @Get('measurements')
  list(@UserId() userId: string, @Query() range: DayRangeDto) {
    return this.measurements.list(userId, range);
  }

  @Put('measurements/:date')
  setDay(@UserId() userId: string, @Param('date') date: string, @Body() body: SetMeasurementsDto) {
    return this.measurements.setDay(userId, date, body.values);
  }
}
