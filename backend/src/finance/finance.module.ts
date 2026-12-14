import { Module } from '@nestjs/common';
import { FinanceExportService } from './export.service';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { MoneyToolsController } from './money-tools.controller';
import { MoneyToolsService } from './money-tools.service';

@Module({
  controllers: [FinanceController, MoneyToolsController],
  providers: [FinanceService, FinanceExportService, MoneyToolsService],
  exports: [FinanceService],
})
export class FinanceModule {}
