import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import {
  CreateTransferRequestSchema,
  type CreateTransferRequest,
  type TransferResultDto,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TransactionsService } from './transactions.service';

@Controller('transfers')
@UseGuards(JwtAuthGuard)
export class TransfersController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateTransferRequestSchema))
    body: CreateTransferRequest,
    @Req() request: Request,
  ): Promise<TransferResultDto> {
    return this.transactionsService.createTransfer(user.id, body, request.ip);
  }
}
