import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { BalanceCheckDto, ImportDto, PayBillDto, SaveBillDto, TransactionQueryDto } from './finance.dto';
import { MoneyToolsService } from './money-tools.service';

/** The largest spreadsheet that can be uploaded for importing. */
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** Money's helpers: repeating bills and EMIs, balance checks, remembered payees and importing. */
@Controller('finance')
@UseGuards(AuthGuard)
export class MoneyToolsController {
  constructor(private readonly tools: MoneyToolsService) {}

  /** Every bill, with whether it was paid between `from` and `to` (such as the current month). */
  @Get('bills')
  bills(@UserId() userId: string, @Query() query: TransactionQueryDto) {
    return this.tools.bills(userId, query.from, query.to);
  }

  @Post('bills')
  addBill(@UserId() userId: string, @Body() body: SaveBillDto) {
    return this.tools.addBill(userId, body);
  }

  @Patch('bills/:id')
  updateBill(@UserId() userId: string, @Param('id') id: string, @Body() body: SaveBillDto) {
    return this.tools.updateBill(userId, id, body);
  }

  @Delete('bills/:id')
  removeBill(@UserId() userId: string, @Param('id') id: string) {
    return this.tools.removeBill(userId, id);
  }

  @Post('bills/:id/pay')
  payBill(@UserId() userId: string, @Param('id') id: string, @Body() body: PayBillDto) {
    return this.tools.payBill(userId, id, body);
  }

  @Post('accounts/:id/check')
  checkBalance(@UserId() userId: string, @Param('id') id: string, @Body() body: BalanceCheckDto) {
    return this.tools.checkBalance(userId, id, body);
  }

  @Get('payees')
  payees(@UserId() userId: string) {
    return this.tools.payees(userId);
  }

  @Post('import/read')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_IMPORT_BYTES, files: 1 } }))
  readSpreadsheet(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file was sent');
    return this.tools.readSpreadsheet(file);
  }

  @Post('import')
  importRows(@UserId() userId: string, @Body() body: ImportDto) {
    return this.tools.importRows(userId, body);
  }
}
