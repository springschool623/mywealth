import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { BudgetItemDto, UpsertBudgetRequest } from '@mywealth/shared';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { decimalToApiString } from './account-balance.calculator';
import { calculateBudgetProgress, getMonthDateBounds } from './budget.calculator';

function collectDescendantIds(
  rootId: string,
  childrenMap: ReadonlyMap<string, string[]>,
): Set<string> {
  const result = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    const kids = childrenMap.get(current) ?? [];
    for (const kid of kids) {
      if (!result.has(kid)) {
        result.add(kid);
        queue.push(kid);
      }
    }
  }
  return result;
}

@Injectable()
export class BudgetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getByMonth(userId: string, month: string): Promise<BudgetItemDto[]> {
    const { periodMonthDate, monthStart, nextMonthStart } = getMonthDateBounds(month);

    const [budgets, categories, expenses] = await Promise.all([
      this.prisma.budget.findMany({
        where: { userId, periodMonth: periodMonthDate },
        include: { category: { select: { id: true, name: true } } },
        orderBy: { category: { name: 'asc' } },
      }),
      this.prisma.transactionCategory.findMany({
        where: { userId },
        select: { id: true, parentId: true },
      }),
      this.prisma.financeTransaction.findMany({
        where: {
          userId,
          deletedAt: null,
          type: 'EXPENSE',
          categoryId: { not: null },
          transactionDate: {
            gte: monthStart,
            lt: nextMonthStart,
          },
        },
        select: {
          categoryId: true,
          currencyCode: true,
          amount: true,
          feeAmount: true,
        },
      }),
    ]);

    const childrenMap = new Map<string, string[]>();
    for (const cat of categories) {
      if (cat.parentId) {
        const list = childrenMap.get(cat.parentId) ?? [];
        list.push(cat.id);
        childrenMap.set(cat.parentId, list);
      }
    }

    return budgets.map((b) => {
      const targetIds = collectDescendantIds(b.categoryId, childrenMap);
      const budgetCurrency = b.currencyCode.trim();
      let spent = new Decimal(0);

      for (const txn of expenses) {
        if (!txn.categoryId || !targetIds.has(txn.categoryId)) {
          continue;
        }
        if (txn.currencyCode.trim() !== budgetCurrency) {
          continue;
        }
        spent = spent
          .plus(new Decimal(txn.amount.toString()))
          .plus(new Decimal(txn.feeAmount.toString()));
      }

      const progress = calculateBudgetProgress(b.limitAmount.toString(), spent);

      return {
        id: b.id,
        categoryId: b.categoryId,
        categoryName: b.category.name,
        month,
        currencyCode: budgetCurrency,
        limitAmount: decimalToApiString(b.limitAmount),
        spentAmount: decimalToApiString(spent),
        remainingAmount: decimalToApiString(progress.remainingAmount),
        usagePct: progress.usagePct,
        isExceeded: progress.isExceeded,
        source: 'CALCULATED',
        updatedAt: b.updatedAt.toISOString(),
      };
    });
  }

  async upsert(
    userId: string,
    dto: UpsertBudgetRequest,
    ipAddress?: string,
  ): Promise<BudgetItemDto> {
    const { periodMonthDate } = getMonthDateBounds(dto.month);

    await this.prisma.$transaction(async (tx) => {
      const category = await tx.transactionCategory.findFirst({
        where: { id: dto.categoryId, userId },
      });

      if (!category) {
        throw new NotFoundException({
          code: 'CATEGORY_NOT_FOUND',
          message: 'Không tìm thấy danh mục',
        });
      }

      if (category.kind !== 'EXPENSE') {
        throw new BadRequestException({
          code: 'BUDGET_REQUIRES_EXPENSE_CATEGORY',
          message: 'Ngân sách chỉ áp dụng cho danh mục Chi tiêu (EXPENSE)',
        });
      }

      const existing = await tx.budget.findUnique({
        where: {
          userId_categoryId_periodMonth: {
            userId,
            categoryId: dto.categoryId,
            periodMonth: periodMonthDate,
          },
        },
      });

      const limitRounded = new Decimal(dto.limitAmount).toFixed(8, Decimal.ROUND_HALF_UP);

      const saved = await tx.budget.upsert({
        where: {
          userId_categoryId_periodMonth: {
            userId,
            categoryId: dto.categoryId,
            periodMonth: periodMonthDate,
          },
        },
        create: {
          userId,
          categoryId: dto.categoryId,
          periodMonth: periodMonthDate,
          limitAmount: limitRounded,
          currencyCode: dto.currencyCode,
        },
        update: {
          limitAmount: limitRounded,
          currencyCode: dto.currencyCode,
        },
      });

      await this.audit.record(
        {
          userId,
          entityType: 'BUDGET',
          entityId: saved.id,
          action: 'BUDGET_UPSERTED',
          beforeState: existing
            ? {
                limitAmount: decimalToApiString(existing.limitAmount),
                currencyCode: existing.currencyCode.trim(),
                month: dto.month,
              }
            : null,
          afterState: {
            categoryId: dto.categoryId,
            limitAmount: decimalToApiString(saved.limitAmount),
            currencyCode: saved.currencyCode.trim(),
            month: dto.month,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );
    });

    const items = await this.getByMonth(userId, dto.month);
    const matched = items.find((i) => i.categoryId === dto.categoryId);
    if (!matched) {
      throw new NotFoundException({
        code: 'BUDGET_NOT_FOUND',
        message: 'Không tìm thấy ngân sách vừa lưu',
      });
    }
    return matched;
  }
}
