import { z } from 'zod';
import {
  AdjustmentDirectionSchema,
  DataSourceSchema,
  FinanceTransactionTypeSchema,
  type AdjustmentDirection,
  type DataSource,
  type FinanceTransactionType,
} from '../enums/index';
import {
  CurrencyCodeSchema,
  IsoDateSchema,
  NonNegativeDecimalStringSchema,
  PositiveDecimalStringSchema,
} from './decimal';

export const PeriodMonthSchema = z
  .string({ required_error: 'Tháng là bắt buộc' })
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'Tháng phải có định dạng YYYY-MM (ví dụ: 2026-12)',
  });
export type PeriodMonth = z.infer<typeof PeriodMonthSchema>;

export const ManualTransactionTypeSchema = z.enum(['INCOME', 'EXPENSE']);
export type ManualTransactionType = z.infer<typeof ManualTransactionTypeSchema>;

export const CreateTransactionRequestSchema = z.object({
  accountId: z.string().uuid('accountId phải là UUID hợp lệ'),
  categoryId: z.string().uuid('categoryId phải là UUID hợp lệ').nullable().optional(),
  type: ManualTransactionTypeSchema,
  amount: PositiveDecimalStringSchema,
  feeAmount: NonNegativeDecimalStringSchema.default('0'),
  transactionDate: IsoDateSchema,
  note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự').nullable().optional(),
});
export type CreateTransactionRequest = z.infer<typeof CreateTransactionRequestSchema>;

export const UpdateTransactionRequestSchema = z
  .object({
    accountId: z.string().uuid('accountId phải là UUID hợp lệ').optional(),
    categoryId: z.string().uuid('categoryId phải là UUID hợp lệ').nullable().optional(),
    type: ManualTransactionTypeSchema.optional(),
    amount: PositiveDecimalStringSchema.optional(),
    feeAmount: NonNegativeDecimalStringSchema.optional(),
    transactionDate: IsoDateSchema.optional(),
    note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự').nullable().optional(),
  })
  .refine(
    (data) =>
      data.accountId !== undefined ||
      data.categoryId !== undefined ||
      data.type !== undefined ||
      data.amount !== undefined ||
      data.feeAmount !== undefined ||
      data.transactionDate !== undefined ||
      data.note !== undefined,
    {
      message: 'Phải cung cấp ít nhất một trường cần cập nhật',
    },
  );
export type UpdateTransactionRequest = z.infer<typeof UpdateTransactionRequestSchema>;

function parsePositiveIntQuery(value: string | undefined, fallback: number, max: number): number {
  if (!value) {
    return fallback;
  }
  if (!/^\d+$/.test(value.trim())) {
    return fallback;
  }
  const parsed = parseInt(value.trim(), 10);
  if (parsed < 1) {
    return fallback;
  }
  return parsed > max ? max : parsed;
}

export const ListTransactionsQuerySchema = z.object({
  accountId: z.string().uuid('accountId phải là UUID hợp lệ').optional(),
  categoryId: z.string().uuid('categoryId phải là UUID hợp lệ').optional(),
  type: FinanceTransactionTypeSchema.optional(),
  from: IsoDateSchema.optional(),
  to: IsoDateSchema.optional(),
  page: z
    .string()
    .optional()
    .transform((v) => parsePositiveIntQuery(v, 1, 10000)),
  limit: z
    .string()
    .optional()
    .transform((v) => parsePositiveIntQuery(v, 25, 100)),
});
export type ListTransactionsQuery = z.infer<typeof ListTransactionsQuerySchema>;

export const CreateTransferRequestSchema = z
  .object({
    fromAccountId: z.string().uuid('fromAccountId phải là UUID hợp lệ'),
    toAccountId: z.string().uuid('toAccountId phải là UUID hợp lệ'),
    amount: PositiveDecimalStringSchema,
    feeAmount: NonNegativeDecimalStringSchema.default('0'),
    receivedAmount: PositiveDecimalStringSchema.optional(),
    fxRateSnapshot: PositiveDecimalStringSchema.optional(),
    transactionDate: IsoDateSchema,
    note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự').nullable().optional(),
  })
  .refine((data) => data.fromAccountId !== data.toAccountId, {
    message: 'Tài khoản nguồn và tài khoản đích phải khác nhau',
    path: ['toAccountId'],
  });
export type CreateTransferRequest = z.infer<typeof CreateTransferRequestSchema>;

export const GetBudgetsQuerySchema = z.object({
  month: PeriodMonthSchema,
});
export type GetBudgetsQuery = z.infer<typeof GetBudgetsQuerySchema>;

export const UpsertBudgetRequestSchema = z.object({
  categoryId: z.string().uuid('categoryId phải là UUID hợp lệ'),
  month: PeriodMonthSchema,
  limitAmount: PositiveDecimalStringSchema,
  currencyCode: CurrencyCodeSchema,
});
export type UpsertBudgetRequest = z.infer<typeof UpsertBudgetRequestSchema>;

export interface FinanceTransactionDto {
  id: string;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  categoryName: string | null;
  type: FinanceTransactionType;
  direction: AdjustmentDirection | null;
  amount: string;
  feeAmount: string;
  currencyCode: string;
  fxRateSnapshot: string | null;
  fxRateDate: string | null;
  transactionDate: string;
  note: string | null;
  transferGroupId: string | null;
  source: DataSource;
  createdAt: string;
  updatedAt: string;
}

export interface CurrencyFlowSummary {
  currencyCode: string;
  income: string;
  expense: string;
}

export interface PaginatedTransactionsDto {
  items: FinanceTransactionDto[];
  total: number;
  page: number;
  limit: number;
  summary: {
    incomeByCurrency: Record<string, string>;
    expenseByCurrency: Record<string, string>;
  };
}

export interface TransferResultDto {
  transferGroupId: string;
  outTransaction: FinanceTransactionDto;
  inTransaction: FinanceTransactionDto;
}

export interface DeleteTransactionResultDto {
  deletedCount: number;
  transferGroupId: string | null;
}

export interface BudgetItemDto {
  id: string;
  categoryId: string;
  categoryName: string;
  month: string;
  currencyCode: string;
  limitAmount: string;
  spentAmount: string;
  remainingAmount: string;
  usagePct: string;
  isExceeded: boolean;
  source: 'CALCULATED';
  updatedAt: string;
}

export { AdjustmentDirectionSchema, DataSourceSchema };
