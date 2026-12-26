import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ImportPreviewRequestSchema, type ImportPreviewRequest } from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ImportsService } from './imports.service';

@Controller('imports')
@UseGuards(JwtAuthGuard)
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.importsService.listBatches(user.id);
  }

  @Post('preview')
  preview(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ImportPreviewRequestSchema)) body: ImportPreviewRequest,
  ) {
    return this.importsService.preview(user.id, body);
  }

  @Post(':batchId/commit')
  @HttpCode(HttpStatus.OK)
  commit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
    @Req() request: Request,
  ) {
    return this.importsService.commit(user.id, batchId, request.ip);
  }

  @Post(':batchId/rollback')
  @HttpCode(HttpStatus.OK)
  rollback(
    @CurrentUser() user: AuthenticatedUser,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
    @Req() request: Request,
  ) {
    return this.importsService.rollback(user.id, batchId, request.ip);
  }
}
