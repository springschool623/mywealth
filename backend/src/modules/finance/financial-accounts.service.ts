import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  AccountType,
  CapitalBucket,
  CreateFinancialAccountRequest,
  FinancialAccountDto,
  ReconcileFinancialAccountRequest,
  ReconcileFinancialAccountResultDto,
  UpdateFinancialAccountRequest,
} from '@mywealth/shared';
import type { FinancialAccount, FinanceTransaction } from '@prisma/client';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  calculateAccountBalance,
  calculateReconcileDifference,
  decimalToApiString,
} from './account-balance.calculator';

type AccountWithTransactions = FinancialAccount & {
  transactions: Pick<
    FinanceTransaction,
    'type' | 'direction' | 'amount' | 'feeAmount' | 'transactionDate' | 'deletedAt'
  >[];
};

function mapAccountToDto(account: AccountWithTransactions): FinancialAccountDto {
  const openingDateIso = account.openingBalanceDate.toISOString().slice(0, 10);
  const currentBalance = calculateAccountBalance(
    account.openingBalance.toString(),
    openingDateIso,
    account.transactions.map((t) => ({
      type: t.type,
      direction: t.direction,
      amount: t.amount.toString(),
      feeAmount: t.feeAmount.toString(),
      transactionDate: t.transactionDate,
      deletedAt: t.deletedAt,
    })),
  );

  return {
    id: account.id,
    name: account.name,
    accountType: account.accountType as AccountType,
    capitalBucket: account.capitalBucket as CapitalBucket,
    currencyCode: account.currencyCode.trim(),
    openingBalance: decimalToApiString(account.openingBalance),
    openingBalanceDate: openingDateIso,
    currentBalance: decimalToApiString(currentBalance),
    institutionName: account.institutionName,
    isActive: account.isActive,
    source: 'CALCULATED',
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
  };
}

@Injectable()
export class FinancialAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(userId: string): Promise<FinancialAccountDto[]> {
    const accounts = await this.prisma.financialAccount.findMany({
      where: {
        userId,
        deletedAt: null,
      },
      include: {
        transactions: {
          where: { deletedAt: null },
          select: {
            type: true,
            direction: true,
            amount: true,
            feeAmount: true,
            transactionDate: true,
            deletedAt: true,
          },
        },
      },
      orderBy: [{ capitalBucket: 'asc' }, { createdAt: 'asc' }],
    });

    return accounts.map(mapAccountToDto);
  }

  async create(
    userId: string,
    dto: CreateFinancialAccountRequest,
    ipAddress?: string,
  ): Promise<FinancialAccountDto> {
    const openingBalanceRounded = new Decimal(dto.openingBalance).toFixed(
      8,
      Decimal.ROUND_HALF_UP,
    );
    const openingBalanceDate = new Date(`${dto.openingBalanceDate}T00:00:00.000Z`);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.financialAccount.create({
        data: {
          userId,
          name: dto.name,
          accountType: dto.accountType,
          capitalBucket: dto.capitalBucket,
          currencyCode: dto.currencyCode,
          openingBalance: openingBalanceRounded,
          openingBalanceDate,
          institutionName: dto.institutionName ?? null,
        },
        include: {
          transactions: {
            where: { deletedAt: null },
            select: {
              type: true,
              direction: true,
              amount: true,
              feeAmount: true,
              transactionDate: true,
              deletedAt: true,
            },
          },
        },
      });

      const result = mapAccountToDto(created);

      await this.audit.record(
        {
          userId,
          entityType: 'FINANCIAL_ACCOUNT',
          entityId: created.id,
          action: 'FINANCIAL_ACCOUNT_CREATED',
          afterState: {
            name: result.name,
            accountType: result.accountType,
            capitalBucket: result.capitalBucket,
            currencyCode: result.currencyCode,
            openingBalance: result.openingBalance,
            openingBalanceDate: result.openingBalanceDate,
            institutionName: result.institutionName,
            isActive: result.isActive,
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
    dto: UpdateFinancialAccountRequest,
    ipAddress?: string,
  ): Promise<FinancialAccountDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.financialAccount.findFirst({
        where: { id, userId, deletedAt: null },
      });

      if (!existing) {
        throw new NotFoundException({
          code: 'FINANCIAL_ACCOUNT_NOT_FOUND',
          message: 'Không tìm thấy tài khoản tài chính',
        });
      }

      const beforeState = {
        name: existing.name,
        accountType: existing.accountType,
        capitalBucket: existing.capitalBucket,
        institutionName: existing.institutionName,
        isActive: existing.isActive,
      };

      const updated = await tx.financialAccount.update({
        where: { id: existing.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.accountType !== undefined ? { accountType: dto.accountType } : {}),
          ...(dto.capitalBucket !== undefined ? { capitalBucket: dto.capitalBucket } : {}),
          ...(dto.institutionName !== undefined
            ? { institutionName: dto.institutionName }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
        include: {
          transactions: {
            where: { deletedAt: null },
            select: {
              type: true,
              direction: true,
              amount: true,
              feeAmount: true,
              transactionDate: true,
              deletedAt: true,
            },
          },
        },
      });

      const afterState = {
        name: updated.name,
        accountType: updated.accountType,
        capitalBucket: updated.capitalBucket,
        institutionName: updated.institutionName,
        isActive: updated.isActive,
      };

      await this.audit.record(
        {
          userId,
          entityType: 'FINANCIAL_ACCOUNT',
          entityId: updated.id,
          action: 'FINANCIAL_ACCOUNT_UPDATED',
          beforeState,
          afterState,
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return mapAccountToDto(updated);
    });
  }

  async reconcile(
    userId: string,
    id: string,
    dto: ReconcileFinancialAccountRequest,
    ipAddress?: string,
  ): Promise<ReconcileFinancialAccountResultDto> {
    return this.prisma.$transaction(async (tx) => {
      const account = await tx.financialAccount.findFirst({
        where: { id, userId, deletedAt: null },
        include: {
          transactions: {
            where: { deletedAt: null },
            select: {
              type: true,
              direction: true,
              amount: true,
              feeAmount: true,
              transactionDate: true,
              deletedAt: true,
            },
          },
        },
      });

      if (!account) {
        throw new NotFoundException({
          code: 'FINANCIAL_ACCOUNT_NOT_FOUND',
          message: 'Không tìm thấy tài khoản tài chính',
        });
      }

      const openingDateIso = account.openingBalanceDate.toISOString().slice(0, 10);
      const currentBalance = calculateAccountBalance(
        account.openingBalance.toString(),
        openingDateIso,
        account.transactions.map((t) => ({
          type: t.type,
          direction: t.direction,
          amount: t.amount.toString(),
          feeAmount: t.feeAmount.toString(),
          transactionDate: t.transactionDate,
          deletedAt: t.deletedAt,
        })),
      );

      const diff = calculateReconcileDifference(currentBalance, dto.actualBalance);

      if (diff.isZero()) {
        return {
          account: mapAccountToDto(account),
          adjustmentTransactionId: null,
          difference: '0',
        };
      }

      const direction = diff.gt(0) ? 'IN' : 'OUT';
      const asOfDateIso = dto.asOfDate ?? new Date().toISOString().slice(0, 10);
      const effectiveDateIso = asOfDateIso < openingDateIso ? openingDateIso : asOfDateIso;
      const txnDate = new Date(`${effectiveDateIso}T00:00:00.000Z`);
      const amountAbsRounded = diff.abs().toFixed(8, Decimal.ROUND_HALF_UP);

      const adjustment = await tx.financeTransaction.create({
        data: {
          userId,
          accountId: account.id,
          type: 'ADJUSTMENT',
          direction,
          amount: amountAbsRounded,
          feeAmount: '0',
          currencyCode: account.currencyCode.trim(),
          transactionDate: txnDate,
          source: 'MANUAL',
          note: dto.note ?? 'Đối soát số dư thực tế',
        },
      });

      await this.audit.record(
        {
          userId,
          entityType: 'FINANCIAL_ACCOUNT',
          entityId: account.id,
          action: 'FINANCIAL_ACCOUNT_RECONCILED',
          beforeState: {
            currentBalance: decimalToApiString(currentBalance),
          },
          afterState: {
            actualBalance: decimalToApiString(new Decimal(dto.actualBalance)),
            difference: decimalToApiString(diff),
            adjustmentTransactionId: adjustment.id,
            asOfDate: effectiveDateIso,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      const updatedDto = mapAccountToDto({
        ...account,
        transactions: [
          ...account.transactions,
          {
            type: adjustment.type,
            direction: adjustment.direction,
            amount: adjustment.amount,
            feeAmount: adjustment.feeAmount,
            transactionDate: adjustment.transactionDate,
            deletedAt: adjustment.deletedAt,
          },
        ],
      });

      return {
        account: updatedDto,
        adjustmentTransactionId: adjustment.id,
        difference: decimalToApiString(diff),
      };
    });
  }
}
