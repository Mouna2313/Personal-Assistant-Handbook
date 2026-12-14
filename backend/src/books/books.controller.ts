import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { Today } from '../common/day';
import { AddNoteDto, CreateBookDto, UpdateBookDto } from './books.dto';
import { BooksService } from './books.service';

/** The bookshelf, with the quotes, notes and words saved from each book. */
@Controller('books')
@UseGuards(AuthGuard)
export class BooksController {
  constructor(private readonly books: BooksService) {}

  @Get()
  list(@UserId() userId: string) {
    return this.books.list(userId);
  }

  @Post()
  create(@UserId() userId: string, @Body() body: CreateBookDto, @Today() today: Date) {
    return this.books.create(userId, body, today);
  }

  @Patch(':id')
  update(@UserId() userId: string, @Param('id') id: string, @Body() body: UpdateBookDto, @Today() today: Date) {
    return this.books.update(userId, id, body, today);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param('id') id: string) {
    await this.books.remove(userId, id);
  }

  @Post(':id/notes')
  addNote(@UserId() userId: string, @Param('id') id: string, @Body() body: AddNoteDto) {
    return this.books.addNote(userId, id, body);
  }

  @Delete(':id/notes/:noteId')
  @HttpCode(204)
  async removeNote(@UserId() userId: string, @Param('id') id: string, @Param('noteId') noteId: string) {
    await this.books.removeNote(userId, id, noteId);
  }
}
