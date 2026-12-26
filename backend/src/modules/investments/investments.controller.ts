import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import {
  BatchPriceUpdateRequestSchema,
  CreateInstrumentRequestSchema,
  CreateInvestmentTxnRequestSchema,
  CreatePortfolioRequestSchema,
  type BatchPriceUpdateRequest,
  type CreateInstrumentRequest,
  type CreateInvestmentTxnRequest,
  type CreatePortfolioRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { InvestmentsService } from './investments.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class InvestmentsController {
  constructor(private readonly service: InvestmentsService) {}

  @Get('portfolios')
  listPortfolios(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listPortfolios(user.id);
  }

  @Post('portfolios')
  createPortfolio(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreatePortfolioRequestSchema)) body: CreatePortfolioRequest,
  ) {
    return this.service.createPortfolio(user.id, body);
  }

  @Get('portfolios/:id/holdings')
  getHoldings(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getHoldings(user.id, id);
  }

  @Get('instruments')
  listInstruments(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listInstruments(user.id);
  }

  @Post('instruments')
  createInstrument(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateInstrumentRequestSchema)) body: CreateInstrumentRequest,
  ) {
    return this.service.createInstrument(user.id, body);
  }

  @Post('instruments/prices/batch')
  batchPrices(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(BatchPriceUpdateRequestSchema)) body: BatchPriceUpdateRequest,
  ) {
    return this.service.batchUpdatePrices(user.id, body);
  }

  @Get('investment-transactions')
  listTransactions(
    @CurrentUser() user: AuthenticatedUser,
    @Query('portfolioId') portfolioId?: string,
  ) {
    return this.service.listTransactions(user.id, portfolioId);
  }

  @Post('investment-transactions')
  createTransaction(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateInvestmentTxnRequestSchema)) body: CreateInvestmentTxnRequest,
    @Req() request: Request,
  ) {
    return this.service.createTransaction(user.id, body, request.ip);
  }
}
