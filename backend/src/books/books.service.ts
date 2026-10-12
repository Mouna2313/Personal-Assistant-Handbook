import { Injectable, NotFoundException } from '@nestjs/common';
import { Book, BookNote } from '@prisma/client';
import { dayStringOrNull, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { AddNoteDto, CreateBookDto, UpdateBookDto } from './books.dto';

const noteView = (n: BookNote) => ({ id: n.id, type: n.type, text: n.text, page: n.page, createdAt: n.createdAt.toISOString() });

const view = (b: Book & { notes: BookNote[] }) => ({
  id: b.id,
  title: b.title,
  author: b.author,
  pages: b.pages,
  page: b.page,
  genre: b.genre,
  format: b.format,
  shelf: b.shelf,
  startedOn: dayStringOrNull(b.startedOn),
  finishedOn: dayStringOrNull(b.finishedOn),
  rating: b.rating,
  review: b.review,
  coverUrl: b.coverFileId ? `/api/files/${b.coverFileId}` : null,
  notes: b.notes.map(noteView),
});

const today = () => parseDay(new Date().toISOString().slice(0, 10));
const day = (value: string | null | undefined) => (value === undefined ? undefined : value === null ? null : parseDay(value));
const withNotes = { notes: { orderBy: { createdAt: 'desc' as const } } };

@Injectable()
export class BooksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    return (await this.prisma.book.findMany({ where: { userId }, include: withNotes, orderBy: { updatedAt: 'desc' } })).map(view);
  }

  private async own(userId: string, id: string) {
    const book = await this.prisma.book.findFirst({ where: { id, userId } });
    if (!book) throw new NotFoundException('That book does not exist');
    return book;
  }

  private async cover(userId: string, fileId: string | null | undefined) {
    if (!fileId) return fileId;
    const file = await this.prisma.storedFile.findFirst({ where: { id: fileId, userId }, select: { id: true } });
    if (!file) throw new NotFoundException('That cover picture does not exist');
    return file.id;
  }

  private async data(userId: string, dto: UpdateBookDto) {
    return {
      title: dto.title?.trim(),
      author: dto.author?.trim(),
      pages: dto.pages,
      page: dto.page,
      genre: dto.genre,
      format: dto.format,
      shelf: dto.shelf,
      startedOn: day(dto.startedOn),
      finishedOn: day(dto.finishedOn),
      rating: dto.rating,
      review: dto.review,
      coverFileId: await this.cover(userId, dto.coverFileId),
    };
  }

  async create(userId: string, dto: CreateBookDto) {
    const data = await this.data(userId, dto);
    const shelf = dto.shelf ?? 'want';
    if (shelf === 'reading' && data.startedOn === undefined) data.startedOn = today();
    if (shelf === 'done' && data.finishedOn === undefined) data.finishedOn = today();
    return view(await this.prisma.book.create({ data: { ...data, title: dto.title.trim(), userId }, include: withNotes }));
  }

  /** Moving a book to "reading" or "done" fills in the start or finish date when none is given. */
  async update(userId: string, id: string, dto: UpdateBookDto) {
    const existing = await this.own(userId, id);
    const data = await this.data(userId, dto);
    if (dto.shelf === 'reading' && !existing.startedOn && data.startedOn === undefined) data.startedOn = today();
    if (dto.shelf === 'done' && existing.shelf !== 'done') {
      if (data.finishedOn === undefined) data.finishedOn = today();
      if (!existing.startedOn && data.startedOn === undefined) data.startedOn = data.finishedOn ?? today();
      const pages = data.pages ?? existing.pages;
      if (pages && data.page === undefined) data.page = pages;
    }
    const book = await this.prisma.book.update({ where: { id }, data, include: withNotes });
    // A replaced cover is no longer needed by anything.
    if (existing.coverFileId && existing.coverFileId !== book.coverFileId) {
      await this.prisma.storedFile.deleteMany({ where: { id: existing.coverFileId, userId } });
    }
    return view(book);
  }

  async remove(userId: string, id: string) {
    const book = await this.prisma.book.findFirst({ where: { id, userId } });
    if (!book) return;
    await this.prisma.book.delete({ where: { id } });
    if (book.coverFileId) await this.prisma.storedFile.deleteMany({ where: { id: book.coverFileId, userId } });
  }

  async addNote(userId: string, bookId: string, dto: AddNoteDto) {
    await this.own(userId, bookId);
    return noteView(await this.prisma.bookNote.create({ data: { bookId, type: dto.type, text: dto.text.trim(), page: dto.page ?? null } }));
  }

  async removeNote(userId: string, bookId: string, noteId: string) {
    await this.prisma.bookNote.deleteMany({ where: { id: noteId, bookId, book: { userId } } });
  }
}
