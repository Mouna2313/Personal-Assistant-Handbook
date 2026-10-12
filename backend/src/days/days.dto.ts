import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { CLOCK_TIME, Nullable } from '../common/day';

export const FLOWS = ['spot', 'light', 'medium', 'heavy'] as const;
export const MOODS = ['happy', 'calm', 'motivated', 'tired', 'sad', 'anxious', 'stressed', 'angry'] as const;

/** Send only the fields that changed. null clears a field. */
export class UpdateDayDto {
  @IsOptional() @Nullable() @IsInt() @Min(0) @Max(60)
  water?: number | null;

  @IsOptional() @Nullable() @IsInt() @Min(0) @Max(200000)
  steps?: number | null;

  @IsOptional() @Nullable() @IsInt() @Min(0) @Max(1440)
  screenMin?: number | null;

  @IsOptional() @Nullable() @Matches(CLOCK_TIME)
  bedTime?: string | null;

  @IsOptional() @Nullable() @Matches(CLOCK_TIME)
  wakeTime?: string | null;

  @IsOptional() @Nullable() @IsInt() @Min(1) @Max(5)
  sleepQuality?: number | null;

  @IsOptional() @Nullable() @IsString() @MaxLength(8000)
  journal?: string | null;

  @IsOptional() @Nullable() @IsIn(MOODS)
  mood?: string | null;

  @IsOptional() @Nullable() @IsInt() @Min(1) @Max(5)
  stress?: number | null;

  @IsOptional() @Nullable() @IsInt() @Min(1) @Max(5)
  energy?: number | null;

  @IsOptional() @Nullable() @IsInt() @Min(1) @Max(5)
  soreness?: number | null;

  @IsOptional() @Nullable() @IsInt() @Min(1) @Max(5)
  skinFeel?: number | null;

  @IsOptional() @IsBoolean()
  readToday?: boolean;

  @IsOptional() @IsInt() @Min(0) @Max(5000)
  readPages?: number;

  @IsOptional() @Nullable() @IsIn(FLOWS)
  flow?: string | null;

  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(40, { each: true })
  symptoms?: string[];

  @IsOptional() @Nullable() @IsString() @MaxLength(1000)
  cycleNote?: string | null;

  @IsOptional() @Nullable() @Matches(CLOCK_TIME)
  gymStart?: string | null;

  @IsOptional() @Nullable() @Matches(CLOCK_TIME)
  gymEnd?: string | null;

  @IsOptional() @IsBoolean()
  cardioDone?: boolean;

  @IsOptional() @Nullable() @IsInt() @Min(0) @Max(600)
  cardioMin?: number | null;

  @IsOptional() @IsBoolean()
  gymExtra?: boolean;
}
