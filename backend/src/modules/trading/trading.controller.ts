import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CloseTradeRequestSchema,
  CreateMistakeTagRequestSchema,
  CreateStrategyRequestSchema,
  CreateTradeRequestSchema,
  ListTradesQuerySchema,
  PositionSizeCalculateRequestSchema,
  TradingAnalyticsQuerySchema,
  UpsertTradeReviewRequestSchema,
  type CloseTradeRequest,
  type CreateMistakeTagRequest,
  type CreateStrategyRequest,
  type CreateTradeRequest,
  type ListTradesQuery,
  type MistakeTagDto,
  type PositionSizeCalculateRequest,
  type PositionSizeCalculateResultDto,
  type TradeDto,
  type TradingAnalyticsDto,
  type TradingAnalyticsQuery,
  type TradingStrategyDto,
  type UpsertTradeReviewRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { calculatePositionSize } from './position-size.calculator';
import { TradingService } from './trading.service';

@Controller('trading')
@UseGuards(JwtAuthGuard)
export class TradingController {
  constructor(private readonly tradingService: TradingService) {}

  @Post('position-size/calculate')
  @HttpCode(HttpStatus.OK)
  calculateSize(
    @Body(new ZodValidationPipe(PositionSizeCalculateRequestSchema))
    body: PositionSizeCalculateRequest,
  ): PositionSizeCalculateResultDto {
    return calculatePositionSize(body);
  }

  @Get('strategies')
  async listStrategies(@CurrentUser() user: AuthenticatedUser): Promise<TradingStrategyDto[]> {
    return this.tradingService.listStrategies(user.id);
  }

  @Post('strategies')
  async createStrategy(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateStrategyRequestSchema)) body: CreateStrategyRequest,
  ): Promise<TradingStrategyDto> {
    return this.tradingService.createStrategy(user.id, body);
  }

  @Get('mistake-tags')
  async listMistakeTags(@CurrentUser() user: AuthenticatedUser): Promise<MistakeTagDto[]> {
    return this.tradingService.listMistakeTags(user.id);
  }

  @Post('mistake-tags')
  async createMistakeTag(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateMistakeTagRequestSchema)) body: CreateMistakeTagRequest,
  ): Promise<MistakeTagDto> {
    return this.tradingService.createMistakeTag(user.id, body);
  }

  @Get('trades')
  async listTrades(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(ListTradesQuerySchema)) query: ListTradesQuery,
  ): Promise<TradeDto[]> {
    return this.tradingService.listTrades(user.id, query.mode, query.status);
  }

  @Post('trades')
  async createTrade(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateTradeRequestSchema)) body: CreateTradeRequest,
    @Req() request: Request,
  ): Promise<TradeDto> {
    return this.tradingService.createTrade(user.id, body, request.ip);
  }

  @Post('trades/:id/close')
  @HttpCode(HttpStatus.OK)
  async closeTrade(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(CloseTradeRequestSchema)) body: CloseTradeRequest,
    @Req() request: Request,
  ): Promise<TradeDto> {
    return this.tradingService.closeTrade(user.id, id, body, request.ip);
  }

  @Put('trades/:id/review')
  async upsertReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(UpsertTradeReviewRequestSchema)) body: UpsertTradeReviewRequest,
  ): Promise<TradeDto> {
    return this.tradingService.upsertReview(user.id, id, body);
  }

  @Get('analytics')
  async analytics(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(TradingAnalyticsQuerySchema)) query: TradingAnalyticsQuery,
  ): Promise<TradingAnalyticsDto> {
    return this.tradingService.getAnalytics(user.id, query);
  }
}
