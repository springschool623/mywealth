import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CreateLiabilityRequestSchema,
  UpdateLiabilityRequestSchema,
  type CreateLiabilityRequest,
  type LiabilityDto,
  type UpdateLiabilityRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LiabilitiesService } from './liabilities.service';

@Controller('liabilities')
@UseGuards(JwtAuthGuard)
export class LiabilitiesController {
  constructor(private readonly liabilitiesService: LiabilitiesService) {}

  @Get()
  async findAll(@CurrentUser() user: AuthenticatedUser): Promise<LiabilityDto[]> {
    return this.liabilitiesService.findAll(user.id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateLiabilityRequestSchema)) body: CreateLiabilityRequest,
    @Req() request: Request,
  ): Promise<LiabilityDto> {
    return this.liabilitiesService.create(user.id, body, request.ip);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(UpdateLiabilityRequestSchema)) body: UpdateLiabilityRequest,
    @Req() request: Request,
  ): Promise<LiabilityDto> {
    return this.liabilitiesService.update(user.id, id, body, request.ip);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<{ deleted: true; id: string }> {
    return this.liabilitiesService.softDelete(user.id, id, request.ip);
  }
}
