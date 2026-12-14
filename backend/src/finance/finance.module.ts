import { Module } from '@nestjs/common';
import { FinanceExportService } from './export.service';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';

@Module({
  controllers: [FinanceController],
  providers: [FinanceService, FinanceExportService],
  exports: [FinanceService],
})
export class FinanceModule {}
