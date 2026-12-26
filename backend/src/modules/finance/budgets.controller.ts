import { Body, Controller, Get, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import {
  GetBudgetsQuerySchema,
  UpsertBudgetRequestSchema,
  type BudgetItemDto,
  type GetBudgetsQuery,
  type UpsertBudgetRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BudgetsService } from './budgets.service';

@Controller('budgets')
@UseGuards(JwtAuthGuard)
export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  @Get()
  async getByMonth(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(GetBudgetsQuerySchema)) query: GetBudgetsQuery,
  ): Promise<BudgetItemDto[]> {
    return this.budgetsService.getByMonth(user.id, query.month);
  }

  @Put()
  async upsert(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpsertBudgetRequestSchema))
    body: UpsertBudgetRequest,
    @Req() request: Request,
  ): Promise<BudgetItemDto> {
    return this.budgetsService.upsert(user.id, body, request.ip);
  }
}
