import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RiskModule } from '../risk/risk.module';
import { TradingController } from './trading.controller';
import { TradingService } from './trading.service';

@Module({
  imports: [AuthModule, RiskModule],
  controllers: [TradingController],
  providers: [TradingService],
  exports: [TradingService],
})
export class TradingModule {}
