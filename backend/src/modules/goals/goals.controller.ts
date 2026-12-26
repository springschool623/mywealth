import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import {
  CreateGoalContributionRequestSchema,
  CreateGoalRequestSchema,
  SimulateGoalRequestSchema,
  type CreateGoalContributionRequest,
  type CreateGoalRequest,
  type SimulateGoalRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GoalsService } from './goals.service';

@Controller('goals')
@UseGuards(JwtAuthGuard)
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.goalsService.list(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateGoalRequestSchema)) body: CreateGoalRequest,
  ) {
    return this.goalsService.create(user.id, body);
  }

  @Post(':id/contributions')
  addContribution(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(CreateGoalContributionRequestSchema))
    body: CreateGoalContributionRequest,
  ) {
    return this.goalsService.addContribution(user.id, id, body);
  }

  @Post(':id/simulate')
  @HttpCode(HttpStatus.OK)
  simulate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(SimulateGoalRequestSchema)) body: SimulateGoalRequest,
  ) {
    return this.goalsService.simulate(user.id, id, body);
  }
}
