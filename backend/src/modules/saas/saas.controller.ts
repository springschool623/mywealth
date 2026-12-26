import {
  SwitchSaasPlanRequestSchema,
  type SaasStatusResponseDto,
  type SwitchSaasPlanRequest,
  type UserSubscriptionDto,
} from '@mywealth/shared';
import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { createFeatureFlagGuard } from '../../common/guards/feature-flag.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SaasService } from './saas.service';

@Controller('saas')
@UseGuards(createFeatureFlagGuard('FEATURE_SAAS_ENABLED', 'Gói SaaS & Pháp lý'), JwtAuthGuard)
export class SaasController {
  constructor(private readonly saasService: SaasService) {}

  @Get('status')
  async getStatus(@CurrentUser() user: AuthenticatedUser): Promise<SaasStatusResponseDto> {
    return this.saasService.getStatus(user.id);
  }

  @Put('plan')
  async switchPlan(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(SwitchSaasPlanRequestSchema)) body: SwitchSaasPlanRequest,
    @Req() req: Request,
  ): Promise<UserSubscriptionDto> {
    return this.saasService.switchPlan(user.id, body, req.ip);
  }
}
