import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  DashboardSummaryQuerySchema,
  NetWorthHistoryQuerySchema,
  type DashboardSummaryDto,
  type DashboardSummaryQuery,
  type NetWorthHistoryQuery,
  type NetWorthSnapshotDto,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  async summary(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(DashboardSummaryQuerySchema)) query: DashboardSummaryQuery,
  ): Promise<DashboardSummaryDto> {
    return this.dashboardService.getSummary(user.id, query.currency);
  }

  @Get('net-worth-history')
  async history(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(NetWorthHistoryQuerySchema)) query: NetWorthHistoryQuery,
  ): Promise<NetWorthSnapshotDto[]> {
    return this.dashboardService.getHistory(user.id, query.range ?? '6m', query.currency);
  }
}
