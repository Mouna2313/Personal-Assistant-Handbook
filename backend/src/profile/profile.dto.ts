import { ArrayMaxSize, IsArray, IsInt, IsISO8601, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { CLOCK_TIME, Nullable } from '../common/day';

/** Every field is optional: send only what changed. null clears the four "about me" and goal fields. */
export class UpdateProfileDto {
  @IsOptional() @Nullable() @IsInt() @Min(80) @Max(250)
  heightCm?: number | null;

  @IsOptional() @Nullable() @IsInt() @Min(1900) @Max(2100)
  birthYear?: number | null;

  @IsOptional() @IsNumber() @Min(1.2) @Max(2.2)
  activityFactor?: number;

  @IsOptional() @Nullable() @IsISO8601({ strict: true })
  startDate?: string | null;

  @IsOptional() @Nullable() @IsNumber({ maxDecimalPlaces: 2 }) @Min(20) @Max(400)
  startWeightKg?: number | null;

  @IsOptional() @Nullable() @IsISO8601({ strict: true })
  goalDate?: string | null;

  @IsOptional() @Nullable() @IsNumber({ maxDecimalPlaces: 2 }) @Min(20) @Max(400)
  goalWeightKg?: number | null;

  @IsOptional() @IsInt() @Min(600) @Max(6000)
  calorieTarget?: number;

  @IsOptional() @IsInt() @Min(0) @Max(400)
  proteinTarget?: number;

  @IsOptional() @IsInt() @Min(1) @Max(40)
  waterGlasses?: number;

  @IsOptional() @IsInt() @Min(0) @Max(100000)
  stepTarget?: number;

  @IsOptional() @IsNumber() @Min(3) @Max(14)
  sleepHours?: number;

  @IsOptional() @Matches(CLOCK_TIME)
  bedTime?: string;

  @IsOptional() @Matches(CLOCK_TIME)
  wakeTime?: string;

  @IsOptional() @IsInt() @Min(15) @Max(1440)
  screenLimitMin?: number;

  @IsOptional() @IsInt() @Min(0) @Max(1000)
  readingDailyPages?: number;

  @IsOptional() @IsInt() @Min(1) @Max(500)
  readingYearGoal?: number;

  @IsOptional() @IsInt() @Min(1) @Max(7)
  gymSessionsPerWeek?: number;

  @IsOptional() @IsInt() @Min(0) @Max(180)
  cardioMinutes?: number;

  @IsOptional() @IsInt() @Min(15) @Max(60)
  cycleLength?: number;

  @IsOptional() @IsInt() @Min(1) @Max(12)
  periodLength?: number;

  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(40, { each: true })
  activityTypes?: string[];
}
