import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { FilesService } from './files.service';

const MAX_BYTES = 8 * 1024 * 1024;

/** Photos (skin photos, book covers). A file can only be read or deleted by the user who uploaded it. */
@Controller('files')
@UseGuards(AuthGuard)
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } }))
  upload(@UserId() userId: string, @UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file was sent');
    return this.files.save(userId, file.buffer);
  }

  @Get(':id')
  async read(@UserId() userId: string, @Param('id') id: string, @Res() res: Response) {
    const { bytes, contentType } = await this.files.read(userId, id);
    res.set({ 'content-type': contentType, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' });
    res.end(bytes);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param('id') id: string) {
    await this.files.remove(userId, id);
  }
}
