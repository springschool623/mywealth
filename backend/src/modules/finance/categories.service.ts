import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CategoryDto, CategoryKind, CreateCategoryRequest } from '@mywealth/shared';
import type { TransactionCategory } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const DEFAULT_SYSTEM_CATEGORIES: readonly { name: string; kind: CategoryKind }[] = [
  { name: 'Lương', kind: 'INCOME' },
  { name: 'Thưởng', kind: 'INCOME' },
  { name: 'Thu nhập khác', kind: 'INCOME' },
  { name: 'Ăn uống', kind: 'EXPENSE' },
  { name: 'Nhà ở & Hóa đơn', kind: 'EXPENSE' },
  { name: 'Di chuyển', kind: 'EXPENSE' },
  { name: 'Sức khỏe', kind: 'EXPENSE' },
  { name: 'Học tập', kind: 'EXPENSE' },
  { name: 'Giải trí', kind: 'EXPENSE' },
  { name: 'Phí giao dịch', kind: 'EXPENSE' },
];

function buildCategoryTree(rows: readonly TransactionCategory[]): CategoryDto[] {
  const byId = new Map<string, CategoryDto>();
  const roots: CategoryDto[] = [];

  for (const row of rows) {
    byId.set(row.id, {
      id: row.id,
      parentId: row.parentId,
      name: row.name,
      kind: row.kind as CategoryKind,
      icon: row.icon,
      color: row.color,
      isSystem: row.isSystem,
      createdAt: row.createdAt.toISOString(),
      children: [],
    });
  }

  for (const row of rows) {
    const node = byId.get(row.id);
    if (!node) continue;
    if (row.parentId && byId.has(row.parentId)) {
      byId.get(row.parentId)?.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllTree(userId: string): Promise<CategoryDto[]> {
    let rows = await this.prisma.transactionCategory.findMany({
      where: { userId },
      orderBy: [{ kind: 'asc' }, { isSystem: 'desc' }, { name: 'asc' }],
    });

    if (rows.length === 0) {
      await this.prisma.transactionCategory.createMany({
        data: DEFAULT_SYSTEM_CATEGORIES.map((item) => ({
          userId,
          name: item.name,
          kind: item.kind,
          isSystem: true,
        })),
      });

      rows = await this.prisma.transactionCategory.findMany({
        where: { userId },
        orderBy: [{ kind: 'asc' }, { isSystem: 'desc' }, { name: 'asc' }],
      });
    }

    return buildCategoryTree(rows);
  }

  async create(userId: string, dto: CreateCategoryRequest): Promise<CategoryDto> {
    if (dto.parentId) {
      const parent = await this.prisma.transactionCategory.findFirst({
        where: { id: dto.parentId, userId },
      });

      if (!parent) {
        throw new NotFoundException({
          code: 'PARENT_CATEGORY_NOT_FOUND',
          message: 'Không tìm thấy danh mục cha',
        });
      }

      if (parent.kind !== dto.kind) {
        throw new BadRequestException({
          code: 'CATEGORY_KIND_MISMATCH',
          message: 'Danh mục con phải cùng loại (INCOME/EXPENSE) với danh mục cha',
        });
      }
    }

    const created = await this.prisma.transactionCategory.create({
      data: {
        userId,
        parentId: dto.parentId ?? null,
        name: dto.name,
        kind: dto.kind,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
        isSystem: false,
      },
    });

    return {
      id: created.id,
      parentId: created.parentId,
      name: created.name,
      kind: created.kind as CategoryKind,
      icon: created.icon,
      color: created.color,
      isSystem: created.isSystem,
      createdAt: created.createdAt.toISOString(),
      children: [],
    };
  }
}
