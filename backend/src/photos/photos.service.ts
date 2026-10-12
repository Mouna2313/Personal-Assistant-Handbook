import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Photo } from '@prisma/client';
import { dayString, parseDay } from '../common/day';
import { PrismaService } from '../prisma.module';
import { AddPhotoDto } from './photos.dto';

const view = (p: Photo) => ({ id: p.id, date: dayString(p.date), kind: p.kind, url: `/api/files/${p.fileId}` });

@Injectable()
export class PhotosService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, kind?: string) {
    const rows = await this.prisma.photo.findMany({ where: { userId, kind }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] });
    return rows.map(view);
  }

  async add(userId: string, dto: AddPhotoDto) {
    const file = await this.prisma.storedFile.findFirst({ where: { id: dto.fileId, userId }, select: { id: true, photo: { select: { id: true } } } });
    if (!file) throw new NotFoundException('That file does not exist');
    if (file.photo) throw new ConflictException('That file is already saved as a photo');
    return view(await this.prisma.photo.create({ data: { userId, fileId: file.id, date: parseDay(dto.date), kind: dto.kind ?? 'skin' } }));
  }

  /** Removes the photo together with its picture. */
  async remove(userId: string, id: string) {
    const photo = await this.prisma.photo.findFirst({ where: { id, userId } });
    if (!photo) return;
    await this.prisma.storedFile.deleteMany({ where: { id: photo.fileId, userId } });
  }
}
