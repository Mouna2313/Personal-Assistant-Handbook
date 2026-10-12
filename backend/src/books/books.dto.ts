import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Nullable } from '../common/day';

export const SHELVES = ['want', 'reading', 'done', 'paused'] as const;
export const NOTE_TYPES = ['quote', 'note', 'word'] as const;

export class CreateBookDto {
  @IsString() @MinLength(1) @MaxLength(200)
  title: string;

  @IsOptional() @IsString() @MaxLength(120)
  author?: string;

  @IsOptional() @IsInt() @Min(0) @Max(20000)
  pages?: number;

  @IsOptional() @IsInt() @Min(0) @Max(20000)
  page?: number;

  @IsOptional() @IsString() @MaxLength(40)
  genre?: string;

  @IsOptional() @IsString() @MaxLength(40)
  format?: string;

  @IsOptional() @IsIn(SHELVES)
  shelf?: string;

  @IsOptional() @Nullable() @IsISO8601({ strict: true })
  startedOn?: string | null;

  @IsOptional() @Nullable() @IsISO8601({ strict: true })
  finishedOn?: string | null;

  @IsOptional() @Nullable() @IsInt() @Min(1) @Max(5)
  rating?: number | null;

  @IsOptional() @IsString() @MaxLength(4000)
  review?: string;

  /** A picture already uploaded to /api/files. null removes the cover. */
  @IsOptional() @Nullable() @IsString() @MaxLength(40)
  coverFileId?: string | null;
}

export class UpdateBookDto extends CreateBookDto {
  @IsOptional()
  declare title: string;
}

export class AddNoteDto {
  @IsIn(NOTE_TYPES)
  type: string;

  @IsString() @MinLength(1) @MaxLength(2000)
  text: string;

  @IsOptional() @Nullable() @IsInt() @Min(0) @Max(20000)
  page?: number | null;
}
