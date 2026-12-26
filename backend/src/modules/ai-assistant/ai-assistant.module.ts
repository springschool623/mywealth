import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { RiskModule } from '../risk/risk.module';
import { TradingModule } from '../trading/trading.module';
import { AiAssistantController } from './ai-assistant.controller';
import {
  AI_ASSISTANT_PROVIDER,
  LocalRuleAiAssistantProvider,
} from './ai-assistant.provider';
import { AiAssistantService } from './ai-assistant.service';

@Module({
  imports: [AuthModule, DashboardModule, RiskModule, TradingModule],
  controllers: [AiAssistantController],
  providers: [
    AiAssistantService,
    {
      provide: AI_ASSISTANT_PROVIDER,
      useClass: LocalRuleAiAssistantProvider,
    },
  ],
  exports: [AiAssistantService],
})
export class AiAssistantModule {}
