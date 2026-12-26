import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CreateTransactionRequestSchema,
  ListTransactionsQuerySchema,
  UpdateTransactionRequestSchema,
  type CreateTransactionRequest,
  type DeleteTransactionResultDto,
  type FinanceTransactionDto,
  type ListTransactionsQuery,
  type PaginatedTransactionsDto,
  type UpdateTransactionRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TransactionsService } from './transactions.service';

@Controller('transactions')
@UseGuards(JwtAuthGuard)
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(ListTransactionsQuerySchema)) query: ListTransactionsQuery,
  ): Promise<PaginatedTransactionsDto> {
    return this.transactionsService.list(user.id, query);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateTransactionRequestSchema))
    body: CreateTransactionRequest,
    @Req() request: Request,
  ): Promise<FinanceTransactionDto> {
    return this.transactionsService.create(user.id, body, request.ip);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(UpdateTransactionRequestSchema))
    body: UpdateTransactionRequest,
    @Req() request: Request,
  ): Promise<FinanceTransactionDto> {
    return this.transactionsService.update(user.id, id, body, request.ip);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<DeleteTransactionResultDto> {
    return this.transactionsService.softDelete(user.id, id, request.ip);
  }
}
