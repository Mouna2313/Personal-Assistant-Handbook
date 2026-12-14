import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { Today } from '../common/day';
import {
  DebtEntryDto,
  OrderDto,
  SaveAccountDto,
  SaveAccountTypeDto,
  SaveBudgetDto,
  SaveCategoryDto,
  SaveDebtDto,
  SaveTransactionDto,
  SetClosedDto,
  SummaryQueryDto,
  TransactionQueryDto,
  UpdateFinanceSettingsDto,
} from './finance.dto';
import { FinanceExportService } from './export.service';
import { FinanceService } from './finance.service';

/** Money: accounts, categories, budgets and transactions, all set up by the person. */
@Controller('finance')
@UseGuards(AuthGuard)
export class FinanceController {
  constructor(
    private readonly finance: FinanceService,
    private readonly exporter: FinanceExportService,
  ) {}

  @Get('setup')
  setup(@UserId() userId: string) {
    return this.finance.setup(userId);
  }

  @Patch('settings')
  updateSettings(@UserId() userId: string, @Body() body: UpdateFinanceSettingsDto) {
    return this.finance.updateSettings(userId, body);
  }

  /* ---- account types ---- */

  @Post('account-types')
  addType(@UserId() userId: string, @Body() body: SaveAccountTypeDto) {
    return this.finance.addType(userId, body);
  }

  @Patch('account-types/:id')
  updateType(@UserId() userId: string, @Param('id') id: string, @Body() body: SaveAccountTypeDto) {
    return this.finance.updateType(userId, id, body);
  }

  @Delete('account-types/:id')
  @HttpCode(204)
  async removeType(@UserId() userId: string, @Param('id') id: string) {
    await this.finance.removeType(userId, id);
  }

  /* ---- accounts ---- */

  @Post('accounts')
  addAccount(@UserId() userId: string, @Body() body: SaveAccountDto) {
    return this.finance.addAccount(userId, body);
  }

  // Declared before the ":id" routes, so "order" is not read as an account id.
  @Put('accounts/order')
  @HttpCode(204)
  async reorderAccounts(@UserId() userId: string, @Body() body: OrderDto) {
    await this.finance.reorderAccounts(userId, body.ids);
  }

  @Patch('accounts/:id')
  updateAccount(@UserId() userId: string, @Param('id') id: string, @Body() body: SaveAccountDto) {
    return this.finance.updateAccount(userId, id, body);
  }

  @Delete('accounts/:id')
  @HttpCode(204)
  async removeAccount(@UserId() userId: string, @Param('id') id: string, @Today() today: Date) {
    await this.finance.removeAccount(userId, id, today);
  }

  @Post('accounts/:id/restore')
  restoreAccount(@UserId() userId: string, @Param('id') id: string) {
    return this.finance.restoreAccount(userId, id);
  }

  /* ---- categories ---- */

  @Post('categories')
  addCategory(@UserId() userId: string, @Body() body: SaveCategoryDto) {
    return this.finance.addCategory(userId, body);
  }

  @Put('categories/order')
  @HttpCode(204)
  async reorderCategories(@UserId() userId: string, @Body() body: OrderDto) {
    await this.finance.reorderCategories(userId, body.ids);
  }

  @Patch('categories/:id')
  updateCategory(@UserId() userId: string, @Param('id') id: string, @Body() body: SaveCategoryDto) {
    return this.finance.updateCategory(userId, id, body);
  }

  @Delete('categories/:id')
  @HttpCode(204)
  async removeCategory(@UserId() userId: string, @Param('id') id: string, @Today() today: Date) {
    await this.finance.removeCategory(userId, id, today);
  }

  @Post('categories/:id/restore')
  restoreCategory(@UserId() userId: string, @Param('id') id: string) {
    return this.finance.restoreCategory(userId, id);
  }

  /* ---- budgets: categoryId is "overall" for the limit on all spending ---- */

  @Put('budgets/:categoryId')
  setBudget(@UserId() userId: string, @Param('categoryId') categoryId: string, @Body() body: SaveBudgetDto) {
    return this.finance.setBudget(userId, categoryId, body.amount);
  }

  @Delete('budgets/:categoryId')
  @HttpCode(204)
  async removeBudget(@UserId() userId: string, @Param('categoryId') categoryId: string) {
    await this.finance.removeBudget(userId, categoryId);
  }

  /* ---- transactions ---- */

  @Get('transactions')
  transactions(@UserId() userId: string, @Query() query: TransactionQueryDto) {
    return this.finance.transactions(userId, query);
  }

  /** Recently deleted transactions, so they can be restored. */
  @Get('transactions/deleted')
  deleted(@UserId() userId: string) {
    return this.finance.transactions(userId, {}, true);
  }

  @Post('transactions')
  addTransaction(@UserId() userId: string, @Body() body: SaveTransactionDto) {
    return this.finance.addTransaction(userId, body);
  }

  @Patch('transactions/:id')
  updateTransaction(@UserId() userId: string, @Param('id') id: string, @Body() body: SaveTransactionDto) {
    return this.finance.updateTransaction(userId, id, body);
  }

  @Delete('transactions/:id')
  @HttpCode(204)
  async removeTransaction(@UserId() userId: string, @Param('id') id: string) {
    await this.finance.removeTransaction(userId, id);
  }

  @Post('transactions/:id/restore')
  restoreTransaction(@UserId() userId: string, @Param('id') id: string) {
    return this.finance.restoreTransaction(userId, id);
  }

  /** Every change made to one transaction, oldest first. */
  @Get('transactions/:id/history')
  history(@UserId() userId: string, @Param('id') id: string) {
    return this.finance.history(userId, id);
  }

  /* ---- debts: loans, EMIs and money lent ---- */

  @Get('debts')
  debts(@UserId() userId: string) {
    return this.finance.debts(userId);
  }

  @Post('debts')
  addDebt(@UserId() userId: string, @Body() body: SaveDebtDto) {
    return this.finance.addDebt(userId, body);
  }

  @Patch('debts/:id')
  updateDebt(@UserId() userId: string, @Param('id') id: string, @Body() body: SaveDebtDto) {
    return this.finance.updateDebt(userId, id, body);
  }

  @Put('debts/:id/closed')
  setDebtClosed(@UserId() userId: string, @Param('id') id: string, @Body() body: SetClosedDto, @Today() today: Date) {
    return this.finance.setDebtClosed(userId, id, body.closed, today);
  }

  @Delete('debts/:id')
  @HttpCode(204)
  async removeDebt(@UserId() userId: string, @Param('id') id: string) {
    await this.finance.removeDebt(userId, id);
  }

  @Get('debts/:id/entries')
  debtEntries(@UserId() userId: string, @Param('id') id: string) {
    return this.finance.debtEntries(userId, id);
  }

  @Post('debts/:id/entries')
  addDebtEntry(@UserId() userId: string, @Param('id') id: string, @Body() body: DebtEntryDto) {
    return this.finance.addDebtEntry(userId, id, body);
  }

  /** An Excel workbook (summary, transactions, months, categories, accounts, debts) for some dates and the same filters as the transaction list. */
  @Get('export')
  async export(@UserId() userId: string, @Query() query: TransactionQueryDto, @Res() res: Response) {
    const file = await this.exporter.workbook(userId, query);
    const from = query.from ?? 'start';
    const to = query.to ?? 'today';
    res.set({
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="daybook-money-${from}-to-${to}.xlsx"`,
      'cache-control': 'no-store',
    });
    res.end(file);
  }

  @Get('summary')
  summary(@UserId() userId: string, @Query() query: SummaryQueryDto) {
    return this.finance.summary(userId, query);
  }
}
