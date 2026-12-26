import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AdjustmentDirection,
  CreateTransactionRequest,
  CreateTransferRequest,
  DataSource,
  DeleteTransactionResultDto,
  FinanceTransactionDto,
  FinanceTransactionType,
  ListTransactionsQuery,
  PaginatedTransactionsDto,
  TransferResultDto,
  UpdateTransactionRequest,
} from '@mywealth/shared';
import type { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { decimalToApiString } from './account-balance.calculator';

interface TxnWithRelations {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: string;
  direction: string | null;
  amount: { toString(): string };
  feeAmount: { toString(): string };
  currencyCode: string;
  fxRateSnapshot: { toString(): string } | null;
  fxRateDate: Date | null;
  transactionDate: Date;
  note: string | null;
  transferGroupId: string | null;
  source: string;
  createdAt: Date;
  updatedAt: Date;
  account: { name: string };
  category: { name: string } | null;
}

function mapTransactionToDto(txn: TxnWithRelations): FinanceTransactionDto {
  return {
    id: txn.id,
    accountId: txn.accountId,
    accountName: txn.account.name,
    categoryId: txn.categoryId,
    categoryName: txn.category?.name ?? null,
    type: txn.type as FinanceTransactionType,
    direction: (txn.direction as AdjustmentDirection | null) ?? null,
    amount: decimalToApiString(txn.amount),
    feeAmount: decimalToApiString(txn.feeAmount),
    currencyCode: txn.currencyCode.trim(),
    fxRateSnapshot: txn.fxRateSnapshot ? decimalToApiString(txn.fxRateSnapshot) : null,
    fxRateDate: txn.fxRateDate ? txn.fxRateDate.toISOString().slice(0, 10) : null,
    transactionDate: txn.transactionDate.toISOString().slice(0, 10),
    note: txn.note,
    transferGroupId: txn.transferGroupId,
    source: txn.source as DataSource,
    createdAt: txn.createdAt.toISOString(),
    updatedAt: txn.updatedAt.toISOString(),
  };
}

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string, query: ListTransactionsQuery): Promise<PaginatedTransactionsDto> {
    const where: Prisma.FinanceTransactionWhereInput = {
      userId,
      deletedAt: null,
      ...(query.accountId ? { accountId: query.accountId } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.type ? { type: query.type } : {}),
    };

    if (query.from || query.to) {
      where.transactionDate = {
        ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
        ...(query.to ? { lte: new Date(`${query.to}T00:00:00.000Z`) } : {}),
      };
    }

    const skip = (query.page - 1) * query.limit;

    const [rows, total, allMatching] = await Promise.all([
      this.prisma.financeTransaction.findMany({
        where,
        include: {
          account: { select: { name: true } },
          category: { select: { name: true } },
        },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.financeTransaction.count({ where }),
      this.prisma.financeTransaction.findMany({
        where,
        select: {
          type: true,
          amount: true,
          feeAmount: true,
          currencyCode: true,
        },
      }),
    ]);

    const incomeMap = new Map<string, Decimal>();
    const expenseMap = new Map<string, Decimal>();

    for (const item of allMatching) {
      const ccy = item.currencyCode.trim();
      const amount = new Decimal(item.amount.toString());
      const fee = new Decimal(item.feeAmount.toString());

      if (item.type === 'INCOME') {
        incomeMap.set(ccy, (incomeMap.get(ccy) ?? new Decimal(0)).plus(amount));
      } else if (item.type === 'EXPENSE') {
        expenseMap.set(ccy, (expenseMap.get(ccy) ?? new Decimal(0)).plus(amount).plus(fee));
      } else if (item.type === 'TRANSFER_OUT' && fee.gt(0)) {
        expenseMap.set(ccy, (expenseMap.get(ccy) ?? new Decimal(0)).plus(fee));
      }
    }

    const incomeByCurrency: Record<string, string> = {};
    for (const [k, v] of incomeMap.entries()) {
      incomeByCurrency[k] = decimalToApiString(v);
    }

    const expenseByCurrency: Record<string, string> = {};
    for (const [k, v] of expenseMap.entries()) {
      expenseByCurrency[k] = decimalToApiString(v);
    }

    return {
      items: rows.map(mapTransactionToDto),
      total,
      page: query.page,
      limit: query.limit,
      summary: {
        incomeByCurrency,
        expenseByCurrency,
      },
    };
  }

  async create(
    userId: string,
    dto: CreateTransactionRequest,
    ipAddress?: string,
  ): Promise<FinanceTransactionDto> {
    return this.prisma.$transaction(async (tx) => {
      const account = await tx.financialAccount.findFirst({
        where: { id: dto.accountId, userId, deletedAt: null },
      });
      if (!account) {
        throw new NotFoundException({
          code: 'FINANCIAL_ACCOUNT_NOT_FOUND',
          message: 'Không tìm thấy tài khoản tài chính',
        });
      }

      if (dto.categoryId) {
        const category = await tx.transactionCategory.findFirst({
          where: { id: dto.categoryId, userId },
        });
        if (!category) {
          throw new NotFoundException({
            code: 'CATEGORY_NOT_FOUND',
            message: 'Không tìm thấy danh mục giao dịch',
          });
        }
        if (category.kind !== dto.type) {
          throw new BadRequestException({
            code: 'CATEGORY_KIND_MISMATCH',
            message: 'Danh mục phải cùng loại (INCOME/EXPENSE) với giao dịch',
          });
        }
      }

      const amountRounded = new Decimal(dto.amount).toFixed(8, Decimal.ROUND_HALF_UP);
      const feeRounded = new Decimal(dto.feeAmount).toFixed(8, Decimal.ROUND_HALF_UP);
      const txnDate = new Date(`${dto.transactionDate}T00:00:00.000Z`);

      const created = await tx.financeTransaction.create({
        data: {
          userId,
          accountId: account.id,
          categoryId: dto.categoryId ?? null,
          type: dto.type,
          amount: amountRounded,
          feeAmount: feeRounded,
          currencyCode: account.currencyCode.trim(),
          transactionDate: txnDate,
          note: dto.note ?? null,
          source: 'MANUAL',
        },
        include: {
          account: { select: { name: true } },
          category: { select: { name: true } },
        },
      });

      const result = mapTransactionToDto(created);

      await this.audit.record(
        {
          userId,
          entityType: 'FINANCE_TRANSACTION',
          entityId: created.id,
          action: 'FINANCE_TRANSACTION_CREATED',
          afterState: {
            accountId: result.accountId,
            categoryId: result.categoryId,
            type: result.type,
            amount: result.amount,
            feeAmount: result.feeAmount,
            currencyCode: result.currencyCode,
            transactionDate: result.transactionDate,
            note: result.note,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return result;
    });
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateTransactionRequest,
    ipAddress?: string,
  ): Promise<FinanceTransactionDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.financeTransaction.findFirst({
        where: { id, userId, deletedAt: null },
        include: {
          account: { select: { name: true } },
          category: { select: { name: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException({
          code: 'TRANSACTION_NOT_FOUND',
          message: 'Không tìm thấy giao dịch',
        });
      }

      if (existing.type !== 'INCOME' && existing.type !== 'EXPENSE') {
        throw new BadRequestException({
          code: 'CANNOT_EDIT_SYSTEM_TRANSACTION',
          message:
            'Không thể sửa trực tiếp giao dịch chuyển khoản nội bộ hoặc đối soát. Hãy xóa và tạo lại nếu cần.',
        });
      }

      const nextType = dto.type ?? existing.type;
      let nextCurrencyCode = existing.currencyCode.trim();

      if (dto.accountId && dto.accountId !== existing.accountId) {
        const account = await tx.financialAccount.findFirst({
          where: { id: dto.accountId, userId, deletedAt: null },
        });
        if (!account) {
          throw new NotFoundException({
            code: 'FINANCIAL_ACCOUNT_NOT_FOUND',
            message: 'Không tìm thấy tài khoản tài chính',
          });
        }
        nextCurrencyCode = account.currencyCode.trim();
      }

      const nextCategoryId =
        dto.categoryId !== undefined ? dto.categoryId : existing.categoryId;
      if (nextCategoryId) {
        const category = await tx.transactionCategory.findFirst({
          where: { id: nextCategoryId, userId },
        });
        if (!category) {
          throw new NotFoundException({
            code: 'CATEGORY_NOT_FOUND',
            message: 'Không tìm thấy danh mục giao dịch',
          });
        }
        if (category.kind !== nextType) {
          throw new BadRequestException({
            code: 'CATEGORY_KIND_MISMATCH',
            message: 'Danh mục phải cùng loại (INCOME/EXPENSE) với giao dịch',
          });
        }
      }

      const beforeState = {
        accountId: existing.accountId,
        categoryId: existing.categoryId,
        type: existing.type,
        amount: decimalToApiString(existing.amount),
        feeAmount: decimalToApiString(existing.feeAmount),
        currencyCode: existing.currencyCode.trim(),
        transactionDate: existing.transactionDate.toISOString().slice(0, 10),
        note: existing.note,
      };

      const updated = await tx.financeTransaction.update({
        where: { id: existing.id },
        data: {
          ...(dto.accountId !== undefined ? { accountId: dto.accountId } : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.amount !== undefined
            ? { amount: new Decimal(dto.amount).toFixed(8, Decimal.ROUND_HALF_UP) }
            : {}),
          ...(dto.feeAmount !== undefined
            ? { feeAmount: new Decimal(dto.feeAmount).toFixed(8, Decimal.ROUND_HALF_UP) }
            : {}),
          ...(dto.transactionDate !== undefined
            ? { transactionDate: new Date(`${dto.transactionDate}T00:00:00.000Z`) }
            : {}),
          ...(dto.note !== undefined ? { note: dto.note } : {}),
          currencyCode: nextCurrencyCode,
        },
        include: {
          account: { select: { name: true } },
          category: { select: { name: true } },
        },
      });

      const result = mapTransactionToDto(updated);

      await this.audit.record(
        {
          userId,
          entityType: 'FINANCE_TRANSACTION',
          entityId: updated.id,
          action: 'FINANCE_TRANSACTION_UPDATED',
          beforeState,
          afterState: {
            accountId: result.accountId,
            categoryId: result.categoryId,
            type: result.type,
            amount: result.amount,
            feeAmount: result.feeAmount,
            currencyCode: result.currencyCode,
            transactionDate: result.transactionDate,
            note: result.note,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return result;
    });
  }

  async softDelete(
    userId: string,
    id: string,
    ipAddress?: string,
  ): Promise<DeleteTransactionResultDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.financeTransaction.findFirst({
        where: { id, userId, deletedAt: null },
      });

      if (!existing) {
        throw new NotFoundException({
          code: 'TRANSACTION_NOT_FOUND',
          message: 'Không tìm thấy giao dịch',
        });
      }

      const now = new Date();
      let deletedCount = 1;

      if (existing.transferGroupId) {
        const res = await tx.financeTransaction.updateMany({
          where: {
            userId,
            transferGroupId: existing.transferGroupId,
            deletedAt: null,
          },
          data: { deletedAt: now },
        });
        deletedCount = res.count;
      } else {
        await tx.financeTransaction.update({
          where: { id: existing.id },
          data: { deletedAt: now },
        });
      }

      await this.audit.record(
        {
          userId,
          entityType: 'FINANCE_TRANSACTION',
          entityId: existing.id,
          action: 'FINANCE_TRANSACTION_DELETED',
          beforeState: {
            type: existing.type,
            amount: decimalToApiString(existing.amount),
            feeAmount: decimalToApiString(existing.feeAmount),
            currencyCode: existing.currencyCode.trim(),
            transferGroupId: existing.transferGroupId,
            deletedCount,
          },
          afterState: {
            deletedAt: now.toISOString(),
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return {
        deletedCount,
        transferGroupId: existing.transferGroupId,
      };
    });
  }

  async createTransfer(
    userId: string,
    dto: CreateTransferRequest,
    ipAddress?: string,
  ): Promise<TransferResultDto> {
    return this.prisma.$transaction(async (tx) => {
      const [fromAccount, toAccount] = await Promise.all([
        tx.financialAccount.findFirst({
          where: { id: dto.fromAccountId, userId, deletedAt: null },
        }),
        tx.financialAccount.findFirst({
          where: { id: dto.toAccountId, userId, deletedAt: null },
        }),
      ]);

      if (!fromAccount || !toAccount) {
        throw new NotFoundException({
          code: 'FINANCIAL_ACCOUNT_NOT_FOUND',
          message: 'Không tìm thấy tài khoản nguồn hoặc tài khoản đích',
        });
      }

      const fromCurrency = fromAccount.currencyCode.trim();
      const toCurrency = toAccount.currencyCode.trim();
      const outAmount = new Decimal(dto.amount);
      const feeAmount = new Decimal(dto.feeAmount);
      const txnDate = new Date(`${dto.transactionDate}T00:00:00.000Z`);

      let inAmount: Decimal;
      let fxRateSnapshot: string | null = null;
      let fxRateDate: Date | null = null;

      if (fromCurrency === toCurrency) {
        inAmount = outAmount;
      } else if (dto.receivedAmount) {
        inAmount = new Decimal(dto.receivedAmount);
        fxRateSnapshot = dto.fxRateSnapshot
          ? new Decimal(dto.fxRateSnapshot).toFixed(8, Decimal.ROUND_HALF_UP)
          : inAmount.div(outAmount).toFixed(8, Decimal.ROUND_HALF_UP);
        fxRateDate = txnDate;
      } else if (dto.fxRateSnapshot) {
        const rate = new Decimal(dto.fxRateSnapshot);
        inAmount = outAmount.times(rate);
        fxRateSnapshot = rate.toFixed(8, Decimal.ROUND_HALF_UP);
        fxRateDate = txnDate;
      } else {
        throw new BadRequestException({
          code: 'MISSING_FX_RATE',
          message:
            'Chuyển khoản khác tiền tệ bắt buộc cung cấp số tiền thực nhận (receivedAmount) hoặc tỷ giá (fxRateSnapshot)',
        });
      }

      const transferGroupId = randomUUID();

      const outTransaction = await tx.financeTransaction.create({
        data: {
          userId,
          accountId: fromAccount.id,
          type: 'TRANSFER_OUT',
          amount: outAmount.toFixed(8, Decimal.ROUND_HALF_UP),
          feeAmount: feeAmount.toFixed(8, Decimal.ROUND_HALF_UP),
          currencyCode: fromCurrency,
          fxRateSnapshot,
          fxRateDate,
          transactionDate: txnDate,
          note: dto.note ?? null,
          transferGroupId,
          source: 'MANUAL',
        },
        include: {
          account: { select: { name: true } },
          category: { select: { name: true } },
        },
      });

      const inTransaction = await tx.financeTransaction.create({
        data: {
          userId,
          accountId: toAccount.id,
          type: 'TRANSFER_IN',
          amount: inAmount.toFixed(8, Decimal.ROUND_HALF_UP),
          feeAmount: '0',
          currencyCode: toCurrency,
          fxRateSnapshot,
          fxRateDate,
          transactionDate: txnDate,
          note: dto.note ?? null,
          transferGroupId,
          source: 'MANUAL',
        },
        include: {
          account: { select: { name: true } },
          category: { select: { name: true } },
        },
      });

      await this.audit.record(
        {
          userId,
          entityType: 'FINANCE_TRANSACTION',
          entityId: transferGroupId,
          action: 'TRANSFER_CREATED',
          afterState: {
            transferGroupId,
            fromAccountId: fromAccount.id,
            toAccountId: toAccount.id,
            outAmount: decimalToApiString(outAmount),
            feeAmount: decimalToApiString(feeAmount),
            fromCurrency,
            inAmount: decimalToApiString(inAmount),
            toCurrency,
            fxRateSnapshot,
            transactionDate: dto.transactionDate,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return {
        transferGroupId,
        outTransaction: mapTransactionToDto(outTransaction),
        inTransaction: mapTransactionToDto(inTransaction),
      };
    });
  }
}
