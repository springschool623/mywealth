import {
  TriggerMarketSyncRequestSchema,
  UpdateMarketSyncConfigRequestSchema,
  type MarketSyncConfigDto,
  type MarketSyncRunDto,
  type MarketSyncStatusResponseDto,
  type TriggerMarketSyncRequest,
  type UpdateMarketSyncConfigRequest,
} from '@mywealth/shared';
import { Body, Controller, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { MarketSyncService } from './market-sync.service';

@Controller('market-sync')
@UseGuards(JwtAuthGuard)
export class MarketSyncController {
  constructor(private readonly marketSyncService: MarketSyncService) {}

  @Get('status')
  async getStatus(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MarketSyncStatusResponseDto> {
    return this.marketSyncService.getStatus(user.id);
  }

  @Put('config')
  async updateConfig(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpdateMarketSyncConfigRequestSchema))
    body: UpdateMarketSyncConfigRequest,
    @Req() req: Request,
  ): Promise<MarketSyncConfigDto> {
    return this.marketSyncService.updateConfig(user.id, body, req.ip);
  }

  @Post('run')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async runNow(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(TriggerMarketSyncRequestSchema))
    body: TriggerMarketSyncRequest,
    @Req() req: Request,
  ): Promise<MarketSyncRunDto> {
    return this.marketSyncService.runNow(user.id, body, req.ip, 'MANUAL');
  }
}
