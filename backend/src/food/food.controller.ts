import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { DayRangeDto } from '../common/day';
import { AddMealDto, SaveDietItemDto, SaveDietSlotDto, SaveFoodDto, SetPlannedMealDto } from './food.dto';
import { FoodService } from './food.service';

/** The diet plan (planned meals per weekday) and the meals actually eaten. */
@Controller()
@UseGuards(AuthGuard)
export class FoodController {
  constructor(private readonly food: FoodService) {}

  @Get('diet')
  diet(@UserId() userId: string) {
    return this.food.diet(userId);
  }

  @Post('diet/slots')
  addSlot(@UserId() userId: string, @Body() body: SaveDietSlotDto) {
    return this.food.addSlot(userId, body);
  }

  @Patch('diet/slots/:id')
  updateSlot(@UserId() userId: string, @Param('id') id: string, @Body() body: SaveDietSlotDto) {
    return this.food.updateSlot(userId, id, body);
  }

  @Delete('diet/slots/:id')
  removeSlot(@UserId() userId: string, @Param('id') id: string) {
    return this.food.removeSlot(userId, id);
  }

  /** weekday is -1 for "every day", or 0 (Sunday) to 6 for one weekday. */
  @Put('diet/slots/:id/items/:weekday')
  setItem(@UserId() userId: string, @Param('id') id: string, @Param('weekday') weekday: string, @Body() body: SaveDietItemDto) {
    return this.food.setItem(userId, id, weekday, body);
  }

  @Delete('diet/slots/:id/items/:weekday')
  removeItem(@UserId() userId: string, @Param('id') id: string, @Param('weekday') weekday: string) {
    return this.food.removeItem(userId, id, weekday);
  }

  @Get('meals')
  meals(@UserId() userId: string, @Query() range: DayRangeDto) {
    return this.food.meals(userId, range);
  }

  @Post('meals')
  addMeal(@UserId() userId: string, @Body() body: AddMealDto) {
    return this.food.addMeal(userId, body);
  }

  @Delete('meals/:id')
  @HttpCode(204)
  async removeMeal(@UserId() userId: string, @Param('id') id: string) {
    await this.food.removeMeal(userId, id);
  }

  @Put('meals/planned/:date/:slotId')
  setPlanned(@UserId() userId: string, @Param('date') date: string, @Param('slotId') slotId: string, @Body() body: SetPlannedMealDto) {
    return this.food.setPlanned(userId, date, slotId, body.eaten);
  }

  @Get('foods')
  foods(@UserId() userId: string) {
    return this.food.foods(userId);
  }

  @Post('foods')
  addFood(@UserId() userId: string, @Body() body: SaveFoodDto) {
    return this.food.addFood(userId, body);
  }

  @Patch('foods/:id')
  updateFood(@UserId() userId: string, @Param('id') id: string, @Body() body: SaveFoodDto) {
    return this.food.updateFood(userId, id, body);
  }

  @Delete('foods/:id')
  @HttpCode(204)
  async removeFood(@UserId() userId: string, @Param('id') id: string) {
    await this.food.removeFood(userId, id);
  }
}
