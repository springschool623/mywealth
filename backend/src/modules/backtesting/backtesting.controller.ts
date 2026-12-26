import {
  RunBacktestRequestSchema,
  type BacktestHealthDto,
  type BacktestResultDto,
  type RunBacktestRequest,
} from '@mywealth/shared';
import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { createFeatureFlagGuard } from '../../common/guards/feature-flag.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BacktestingService } from './backtesting.service';

@Controller('backtesting')
@UseGuards(createFeatureFlagGuard('FEATURE_BACKTESTING_ENABLED', 'Backtesting'), JwtAuthGuard)
export class BacktestingController {
  constructor(private readonly backtestingService: BacktestingService) {}

  @Get('health')
  async health(): Promise<BacktestHealthDto> {
    return this.backtestingService.checkHealth();
  }

  @Get('runs')
  async getRuns(@CurrentUser() user: AuthenticatedUser): Promise<BacktestResultDto[]> {
    return this.backtestingService.getRuns(user.id);
  }

  @Post('run')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  async run(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(RunBacktestRequestSchema)) body: RunBacktestRequest,
    @Req() req: Request,
  ): Promise<BacktestResultDto> {
    return this.backtestingService.run(user.id, body, req.ip);
  }
}
