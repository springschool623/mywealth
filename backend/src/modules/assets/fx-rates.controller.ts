import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  CreateFxRateRequestSchema,
  type CreateFxRateRequest,
  type FxRateDto,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FxRatesService } from './fx-rates.service';

@Controller('fx-rates')
@UseGuards(JwtAuthGuard)
export class FxRatesController {
  constructor(private readonly fxRatesService: FxRatesService) {}

  @Get()
  async findAll(@CurrentUser() user: AuthenticatedUser): Promise<FxRateDto[]> {
    return this.fxRatesService.findAll(user.id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateFxRateRequestSchema)) body: CreateFxRateRequest,
  ): Promise<FxRateDto> {
    return this.fxRatesService.create(user.id, body);
  }
}
