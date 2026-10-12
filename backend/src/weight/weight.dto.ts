import { IsISO8601, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class SetWeightDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(20)
  @Max(400)
  kg: number;
}

export class WeightRangeDto {
  /** Inclusive, as YYYY-MM-DD. */
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;
}

/** What the API returns for one weigh-in. */
export interface WeightEntryView {
  date: string;
  kg: number;
}
