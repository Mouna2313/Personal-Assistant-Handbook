import { BadRequestException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { PrismaService } from '../prisma.module';

/** Each account may keep this much in photos, which protects a small hosted database from filling up. */
const USER_QUOTA_BYTES = 150 * 1024 * 1024;

/** Decides the type from the file's first bytes, never from what the browser claims. */
function sniffImage(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

/**
 * Photos are kept in the database, not on disk. Free hosting has no disk that survives a restart,
 * and this way one database backup holds everything.
 */
@Injectable()
export class FilesService {
  constructor(private readonly prisma: PrismaService) {}

  async save(userId: string, buffer: Buffer) {
    const contentType = sniffImage(buffer);
    if (!contentType) throw new BadRequestException('Only JPG, PNG or WebP photos can be uploaded');

    const used = await this.prisma.storedFile.aggregate({ where: { userId }, _sum: { sizeBytes: true } });
    if ((used._sum.sizeBytes ?? 0) + buffer.length > USER_QUOTA_BYTES) {
      throw new PayloadTooLargeException('Photo storage is full. Delete older photos to add new ones.');
    }

    const row = await this.prisma.storedFile.create({
      data: { userId, contentType, sizeBytes: buffer.length, bytes: new Uint8Array(buffer) },
      select: { id: true, contentType: true, sizeBytes: true },
    });
    return { ...row, url: `/api/files/${row.id}` };
  }

  async read(userId: string, id: string) {
    const row = await this.prisma.storedFile.findFirst({ where: { id, userId }, select: { bytes: true, contentType: true } });
    if (!row) throw new NotFoundException();
    return { bytes: Buffer.from(row.bytes), contentType: row.contentType };
  }

  async remove(userId: string, id: string) {
    await this.prisma.storedFile.deleteMany({ where: { id, userId } });
  }
}
