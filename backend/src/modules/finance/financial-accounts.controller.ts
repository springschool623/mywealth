import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CreateFinancialAccountRequestSchema,
  ReconcileFinancialAccountRequestSchema,
  UpdateFinancialAccountRequestSchema,
  type CreateFinancialAccountRequest,
  type FinancialAccountDto,
  type ReconcileFinancialAccountRequest,
  type ReconcileFinancialAccountResultDto,
  type UpdateFinancialAccountRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FinancialAccountsService } from './financial-accounts.service';

@Controller('financial-accounts')
@UseGuards(JwtAuthGuard)
export class FinancialAccountsController {
  constructor(private readonly accountsService: FinancialAccountsService) {}

  @Get()
  async findAll(@CurrentUser() user: AuthenticatedUser): Promise<FinancialAccountDto[]> {
    return this.accountsService.findAll(user.id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateFinancialAccountRequestSchema))
    body: CreateFinancialAccountRequest,
    @Req() request: Request,
  ): Promise<FinancialAccountDto> {
    return this.accountsService.create(user.id, body, request.ip);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(UpdateFinancialAccountRequestSchema))
    body: UpdateFinancialAccountRequest,
    @Req() request: Request,
  ): Promise<FinancialAccountDto> {
    return this.accountsService.update(user.id, id, body, request.ip);
  }

  @Post(':id/reconcile')
  @HttpCode(HttpStatus.OK)
  async reconcile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(ReconcileFinancialAccountRequestSchema))
    body: ReconcileFinancialAccountRequest,
    @Req() request: Request,
  ): Promise<ReconcileFinancialAccountResultDto> {
    return this.accountsService.reconcile(user.id, id, body, request.ip);
  }
}
