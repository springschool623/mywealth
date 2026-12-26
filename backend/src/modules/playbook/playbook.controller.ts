import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CreatePlaybookNoteRequestSchema,
  UpdatePlaybookNoteRequestSchema,
  type CreatePlaybookNoteRequest,
  type PlaybookNoteDto,
  type UpdatePlaybookNoteRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PlaybookService } from './playbook.service';

@Controller('playbook/notes')
@UseGuards(JwtAuthGuard)
export class PlaybookController {
  constructor(private readonly playbookService: PlaybookService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('noteType') noteType?: string,
  ): Promise<PlaybookNoteDto[]> {
    return this.playbookService.list(user.id, noteType);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreatePlaybookNoteRequestSchema)) body: CreatePlaybookNoteRequest,
  ): Promise<PlaybookNoteDto> {
    return this.playbookService.create(user.id, body);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(UpdatePlaybookNoteRequestSchema)) body: UpdatePlaybookNoteRequest,
  ): Promise<PlaybookNoteDto> {
    return this.playbookService.update(user.id, id, body);
  }
}
