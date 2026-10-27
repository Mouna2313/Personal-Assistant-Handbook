import { IsBoolean, IsInt, IsISO8601, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { CLOCK_TIME, Nullable } from '../common/day';

export class SaveDietSlotDto {
  @IsString() @MinLength(1) @MaxLength(40)
  name: string;

  /** "HH:MM", or null for a meal with no fixed time. */
  @IsOptional() @Nullable() @Matches(CLOCK_TIME)
  time?: string | null;
}

export class SaveDietItemDto {
  @IsString() @MinLength(1) @MaxLength(300)
  text: string;

  @IsInt() @Min(0) @Max(5000)
  kcal: number;

  @IsNumber({ maxDecimalPlaces: 1 }) @Min(0) @Max(500)
  protein: number;
}

export class AddMealDto {
  @IsISO8601({ strict: true })
  date: string;

  @IsString() @MinLength(1) @MaxLength(120)
  name: string;

  @IsString() @MinLength(1) @MaxLength(40)
  slot: string;

  @IsInt() @Min(0) @Max(10000)
  kcal: number;

  @IsNumber({ maxDecimalPlaces: 1 }) @Min(0) @Max(1000)
  protein: number;
}

export class SetPlannedMealDto {
  @IsBoolean()
  eaten: boolean;
}

export class SaveFoodDto {
  @IsString() @MinLength(1) @MaxLength(120)
  name: string;

  @IsOptional() @IsString() @MaxLength(200)
  amount?: string;

  @IsInt() @Min(0) @Max(10000)
  kcal: number;

  @IsNumber({ maxDecimalPlaces: 1 }) @Min(0) @Max(1000)
  protein: number;

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;
}
