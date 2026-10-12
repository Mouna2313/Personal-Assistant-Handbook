import { ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Nullable } from '../common/day';

export const DOSE_SLOTS = ['am', 'noon', 'eve', 'bed'] as const;
export const PLANS = ['daily', 'course', 'pack'] as const;

export class CreateMedicineDto {
  @IsString() @MinLength(1) @MaxLength(80)
  name: string;

  @IsOptional() @IsString() @MaxLength(60)
  dose?: string;

  @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsIn(DOSE_SLOTS, { each: true })
  slots: string[];

  @IsOptional() @IsIn(PLANS)
  plan?: string;

  @IsOptional() @IsISO8601({ strict: true })
  startDate?: string;

  /** Length of a "course". */
  @IsOptional() @IsInt() @Min(1) @Max(365)
  days?: number;

  /** A "pack" is taken for onDays, then left for offDays, and repeats. */
  @IsOptional() @IsInt() @Min(1) @Max(120)
  onDays?: number;

  @IsOptional() @IsInt() @Min(0) @Max(120)
  offDays?: number;

  /** Tablets left. null stops counting. */
  @IsOptional() @Nullable() @IsInt() @Min(0) @Max(5000)
  stock?: number | null;

  @IsOptional() @IsString() @MaxLength(300)
  note?: string;

  @IsOptional() @IsBoolean()
  hormonal?: boolean;

  @IsOptional() @IsBoolean()
  paused?: boolean;
}

export class UpdateMedicineDto extends CreateMedicineDto {
  @IsOptional()
  declare name: string;

  @IsOptional()
  declare slots: string[];
}

export class SetDoseDto {
  @IsBoolean()
  taken: boolean;
}
