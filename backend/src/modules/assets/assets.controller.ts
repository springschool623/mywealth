import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CreateAssetRequestSchema,
  CreateAssetValuationRequestSchema,
  type AssetDto,
  type CreateAssetRequest,
  type CreateAssetValuationRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AssetsService } from './assets.service';

@Controller('assets')
@UseGuards(JwtAuthGuard)
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Get()
  async findAll(@CurrentUser() user: AuthenticatedUser): Promise<AssetDto[]> {
    return this.assetsService.findAll(user.id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateAssetRequestSchema)) body: CreateAssetRequest,
    @Req() request: Request,
  ): Promise<AssetDto> {
    return this.assetsService.create(user.id, body, request.ip);
  }

  @Post(':id/valuations')
  async addValuation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(CreateAssetValuationRequestSchema))
    body: CreateAssetValuationRequest,
    @Req() request: Request,
  ): Promise<AssetDto> {
    return this.assetsService.addValuation(user.id, id, body, request.ip);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<{ deleted: true; id: string }> {
    return this.assetsService.softDelete(user.id, id, request.ip);
  }
}
