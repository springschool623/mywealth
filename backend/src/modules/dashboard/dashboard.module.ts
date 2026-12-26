import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { AuthModule } from '../auth/auth.module';
import { FinanceModule } from '../finance/finance.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { ExportsController } from './exports.controller';

@Module({
  imports: [AuthModule, FinanceModule, AssetsModule],
  controllers: [DashboardController, ExportsController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
