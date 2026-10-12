import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.module';

@Injectable()
export class DocsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, collection: string) {
    const rows = await this.prisma.document.findMany({
      where: { userId, collection },
      orderBy: { docId: 'asc' },
      select: { docId: true, data: true, updatedAt: true },
    });
    return rows.map((r) => ({ id: r.docId, data: r.data, updatedAt: r.updatedAt }));
  }

  async set(userId: string, collection: string, docId: string, data: Record<string, unknown>) {
    const json = data as Prisma.InputJsonObject;
    const row = await this.prisma.document.upsert({
      where: { userId_collection_docId: { userId, collection, docId } },
      update: { data: json },
      create: { userId, collection, docId, data: json },
      select: { docId: true, updatedAt: true },
    });
    return { id: row.docId, updatedAt: row.updatedAt };
  }

  async remove(userId: string, collection: string, docId: string) {
    await this.prisma.document.deleteMany({ where: { userId, collection, docId } });
  }
}
