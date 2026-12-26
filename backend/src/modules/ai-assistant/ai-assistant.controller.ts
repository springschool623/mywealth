import {
  AiAskRequestSchema,
  AiInsightsQuerySchema,
  UpdateAiConsentRequestSchema,
  type AiAskRequest,
  type AiAskResponseDto,
  type AiConsentDto,
  type AiInsightsQuery,
  type AiInsightsResponseDto,
  type UpdateAiConsentRequest,
} from '@mywealth/shared';
import { Body, Controller, Get, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AiAssistantService } from './ai-assistant.service';

@Controller('ai-assistant')
@UseGuards(JwtAuthGuard)
export class AiAssistantController {
  constructor(private readonly aiAssistantService: AiAssistantService) {}

  @Get('consent')
  async getConsent(@CurrentUser() user: AuthenticatedUser): Promise<AiConsentDto> {
    return this.aiAssistantService.getConsent(user.id);
  }

  @Put('consent')
  async updateConsent(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpdateAiConsentRequestSchema)) body: UpdateAiConsentRequest,
    @Req() req: Request,
  ): Promise<AiConsentDto> {
    return this.aiAssistantService.updateConsent(user.id, body, req.ip);
  }

  @Get('insights')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async getInsights(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(AiInsightsQuerySchema)) query: AiInsightsQuery,
  ): Promise<AiInsightsResponseDto> {
    return this.aiAssistantService.getInsights(user.id, query);
  }

  @Post('ask')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async ask(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(AiAskRequestSchema)) body: AiAskRequest,
  ): Promise<AiAskResponseDto> {
    return this.aiAssistantService.ask(user.id, body);
  }
}
