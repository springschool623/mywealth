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
  UpdateRiskRuleRequestSchema,
  UpsertRiskProfileRequestSchema,
  type RiskAlertDto,
  type RiskProfileDto,
  type RiskRuleDto,
  type UpdateRiskRuleRequest,
  type UpsertRiskProfileRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RiskService } from './risk.service';

@Controller('risk')
@UseGuards(JwtAuthGuard)
export class RiskController {
  constructor(private readonly riskService: RiskService) {}

  @Get('profile')
  async getProfile(@CurrentUser() user: AuthenticatedUser): Promise<RiskProfileDto> {
    return this.riskService.getProfile(user.id);
  }

  @Put('profile')
  async upsertProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpsertRiskProfileRequestSchema)) body: UpsertRiskProfileRequest,
    @Req() request: Request,
  ): Promise<RiskProfileDto> {
    return this.riskService.upsertProfile(user.id, body, request.ip);
  }

  @Get('rules')
  async getRules(@CurrentUser() user: AuthenticatedUser): Promise<RiskRuleDto[]> {
    return this.riskService.getRules(user.id);
  }

  @Put('rules/:id')
  async updateRule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(UpdateRiskRuleRequestSchema)) body: UpdateRiskRuleRequest,
    @Req() request: Request,
  ): Promise<RiskRuleDto> {
    return this.riskService.updateRule(user.id, id, body, request.ip);
  }

  @Get('alerts')
  async getAlerts(
    @CurrentUser() user: AuthenticatedUser,
    @Query('acknowledged') ack?: string,
  ): Promise<RiskAlertDto[]> {
    const parsed = ack === 'true' ? true : ack === 'false' ? false : undefined;
    return this.riskService.getAlerts(user.id, parsed);
  }

  @Post('alerts/:id/acknowledge')
  @HttpCode(HttpStatus.OK)
  async acknowledge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<RiskAlertDto> {
    return this.riskService.acknowledgeAlert(user.id, id);
  }
}
