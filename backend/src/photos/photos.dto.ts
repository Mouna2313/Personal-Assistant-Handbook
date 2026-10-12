import { IsIn, IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';

export const PHOTO_KINDS = ['skin', 'body'] as const;

/** The picture itself is uploaded first to /api/files; this files it under a day. */
export class AddPhotoDto {
  @IsString() @MaxLength(40)
  fileId: string;

  @IsISO8601({ strict: true })
  date: string;

  @IsOptional() @IsIn(PHOTO_KINDS)
  kind?: string;
}

export class PhotoQueryDto {
  @IsOptional() @IsIn(PHOTO_KINDS)
  kind?: string;
}
