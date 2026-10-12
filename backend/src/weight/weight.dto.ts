import { IsNumber, Max, Min } from 'class-validator';

export class SetWeightDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(20)
  @Max(400)
  kg: number;
}

/** What the API returns for one weigh-in. */
export interface WeightEntryView {
  date: string;
  kg: number;
}
