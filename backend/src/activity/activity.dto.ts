import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Nullable } from '../common/day';

export class SavePlanDayDto {
  @IsString() @MaxLength(60)
  title: string;

  /** In the order they are done. An empty list makes it a rest day. */
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(80, { each: true })
  exercises: string[];
}

export class ExerciseEntryDto {
  @IsString() @MinLength(1) @MaxLength(80)
  name: string;

  @IsBoolean()
  done: boolean;

  @IsOptional() @Nullable() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1000)
  kg?: number | null;
}

export class SetExercisesDto {
  @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => ExerciseEntryDto)
  entries: ExerciseEntryDto[];
}

export class AddActivityDto {
  @IsISO8601({ strict: true })
  date: string;

  @IsString() @MinLength(1) @MaxLength(40)
  name: string;

  @IsInt() @Min(1) @Max(600)
  minutes: number;
}
