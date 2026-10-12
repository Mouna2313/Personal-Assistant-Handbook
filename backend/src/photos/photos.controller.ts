import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { AddPhotoDto, PhotoQueryDto } from './photos.dto';
import { PhotosService } from './photos.service';

/** Dated progress photos. */
@Controller('photos')
@UseGuards(AuthGuard)
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Get()
  list(@UserId() userId: string, @Query() query: PhotoQueryDto) {
    return this.photos.list(userId, query.kind);
  }

  @Post()
  add(@UserId() userId: string, @Body() body: AddPhotoDto) {
    return this.photos.add(userId, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param('id') id: string) {
    await this.photos.remove(userId, id);
  }
}
