import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Nullable } from '../common/day';

export const ROUTINE_SLOTS = ['am', 'mid', 'pm', 'any'] as const;
export const CATEGORIES = ['Skin', 'Hair', 'Teeth', 'Body', 'Nails', 'Other'] as const;

export class SaveRoutineDto {
  @IsString() @MinLength(1) @MaxLength(80)
  name: string;

  @IsIn(CATEGORIES)
  category: string;

  @IsString() @MaxLength(20)
  icon: string;

  @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsIn(ROUTINE_SLOTS, { each: true })
  slots: string[];

  /** 0 (Sunday) to 6. Empty means every day. */
  @IsArray() @ArrayMaxSize(7) @ArrayUnique() @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true })
  weekdays: number[];

  /** Due every N days, in place of weekdays. null turns it off. */
  @IsOptional() @Nullable() @IsInt() @Min(2) @Max(60)
  everyDays?: number | null;
}

export class OrderRoutinesDto {
  @IsArray() @ArrayMaxSize(200) @IsString({ each: true })
  ids: string[];
}

export class SetCheckDto {
  @IsBoolean()
  done: boolean;
}
