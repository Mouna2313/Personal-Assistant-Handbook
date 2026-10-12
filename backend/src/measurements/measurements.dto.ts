import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsString, MaxLength } from 'class-validator';

export class SetMeasureTypesDto {
  /** The full list of body parts, in display order. Names missing from it are removed with their history. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  names: string[];
}

export class SetMeasurementsDto {
  /** Measure type id to centimetres. null removes that day's value. */
  @IsObject()
  values: Record<string, number | null>;
}
