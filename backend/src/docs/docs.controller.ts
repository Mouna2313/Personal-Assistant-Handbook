import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Put, UseGuards } from '@nestjs/common';
import { IsObject } from 'class-validator';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { DocsService } from './docs.service';

const COLLECTIONS = new Set(['config', 'days', 'books', 'photos']);
const DOC_ID = /^[A-Za-z0-9_\-.~:@+|]{1,200}$/;

class SetDocDto {
  @IsObject()
  data: Record<string, unknown>;
}

function check(collection: string, docId?: string) {
  if (!COLLECTIONS.has(collection)) throw new BadRequestException('Unknown collection');
  if (docId !== undefined && !DOC_ID.test(docId)) throw new BadRequestException('Invalid record id');
}

/** Each user's records, grouped into collections. Every route only ever touches the signed-in user's own data. */
@Controller('docs')
@UseGuards(AuthGuard)
export class DocsController {
  constructor(private readonly docs: DocsService) {}

  @Get(':collection')
  list(@UserId() userId: string, @Param('collection') collection: string) {
    check(collection);
    return this.docs.list(userId, collection);
  }

  @Put(':collection/:docId')
  set(
    @UserId() userId: string,
    @Param('collection') collection: string,
    @Param('docId') docId: string,
    @Body() body: SetDocDto,
  ) {
    check(collection, docId);
    return this.docs.set(userId, collection, docId, body.data);
  }

  @Delete(':collection/:docId')
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param('collection') collection: string, @Param('docId') docId: string) {
    check(collection, docId);
    await this.docs.remove(userId, collection, docId);
  }
}
