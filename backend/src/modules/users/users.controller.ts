import { Body, Controller, Patch, Req, UseGuards } from '@nestjs/common';
import {
  UpdateUserSettingsRequestSchema,
  type UpdateUserSettingsRequest,
  type UserSettingsDto,
} from '@mywealth/shared';
import type { Request } from 'express';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Patch('settings')
  @UseGuards(JwtAuthGuard)
  async updateSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpdateUserSettingsRequestSchema)) body: UpdateUserSettingsRequest,
    @Req() request: Request,
  ): Promise<UserSettingsDto> {
    return this.usersService.updateSettings(user.id, body, request.ip);
  }
}
