import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  CreateCategoryRequestSchema,
  type CategoryDto,
  type CreateCategoryRequest,
} from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CategoriesService } from './categories.service';

@Controller('categories')
@UseGuards(JwtAuthGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  async findAll(@CurrentUser() user: AuthenticatedUser): Promise<CategoryDto[]> {
    return this.categoriesService.findAllTree(user.id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateCategoryRequestSchema))
    body: CreateCategoryRequest,
  ): Promise<CategoryDto> {
    return this.categoriesService.create(user.id, body);
  }
}
