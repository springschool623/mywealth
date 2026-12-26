import {
  GetMarketCandlesQuerySchema,
  GetMarketTrendsQuerySchema,
  SyncMarketRequestSchema,
  type GetMarketCandlesQuery,
  type GetMarketTrendsQuery,
  type MarketCandlesResponseDto,
  type MarketDailyDigestDto,
  type MarketSyncResponseDto,
  type MarketTrendsResponseDto,
  type SyncMarketRequest,
} from '@mywealth/shared';
import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { MarketService } from './market.service';

@Controller('market')
@UseGuards(JwtAuthGuard)
export class MarketController {
  constructor(private readonly marketService: MarketService) {}

  @Get('trends')
  async getTrends(
    @Query(new ZodValidationPipe(GetMarketTrendsQuerySchema)) query: GetMarketTrendsQuery,
  ): Promise<MarketTrendsResponseDto> {
    return this.marketService.getTrends(query);
  }

  @Get('instruments/:symbol/candles')
  async getCandles(
    @Param('symbol') symbol: string,
    @Query(new ZodValidationPipe(GetMarketCandlesQuerySchema)) query: GetMarketCandlesQuery,
  ): Promise<MarketCandlesResponseDto> {
    return this.marketService.getCandles(symbol, query.days);
  }

  @Get('daily-digest')
  async getDailyDigest(): Promise<MarketDailyDigestDto> {
    return this.marketService.getDailyDigest();
  }

  @Post('sync')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async syncMarket(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(SyncMarketRequestSchema)) body: SyncMarketRequest,
    @Req() req: Request,
  ): Promise<MarketSyncResponseDto> {
    return this.marketService.syncMarket(user.id, body, req.ip);
  }
}
