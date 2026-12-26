import { describe, expect, it } from 'vitest';
import {
  CreateTransactionRequestSchema,
  CreateTransferRequestSchema,
  ListTransactionsQuerySchema,
  PeriodMonthSchema,
  UpdateTransactionRequestSchema,
  UpsertBudgetRequestSchema,
} from '../index';

describe('Transactions, Transfers & Budgets Schemas (Slice 1.4)', () => {
  const ACC_A = '11111111-1111-4111-8111-111111111111';
  const ACC_B = '22222222-2222-4222-8222-222222222222';
  const CAT_1 = '33333333-3333-4333-8333-333333333333';

  it('accepts valid INCOME/EXPENSE transaction and rejects JSON numbers', () => {
    const parsed = CreateTransactionRequestSchema.parse({
      accountId: ACC_A,
      categoryId: CAT_1,
      type: 'EXPENSE',
      amount: '4500000',
      feeAmount: '11000',
      transactionDate: '2026-12-10',
      note: 'Sinh hoạt',
    });
    expect(parsed.amount).toBe('4500000');
    expect(parsed.feeAmount).toBe('11000');

    expect(() =>
      CreateTransactionRequestSchema.parse({
        accountId: ACC_A,
        type: 'EXPENSE',
        amount: 4500000,
        transactionDate: '2026-12-10',
      }),
    ).toThrow();

    expect(() =>
      CreateTransactionRequestSchema.parse({
        accountId: ACC_A,
        type: 'INCOME',
        amount: '100',
        feeAmount: -1,
        transactionDate: '2026-12-10',
      }),
    ).toThrow();
  });

  it('rejects empty transaction update payload', () => {
    expect(() => UpdateTransactionRequestSchema.parse({})).toThrow();
    expect(UpdateTransactionRequestSchema.parse({ note: 'Cập nhật ghi chú' })).toEqual({
      note: 'Cập nhật ghi chú',
    });
  });

  it('parses list query pagination safely and clamps limit', () => {
    expect(ListTransactionsQuerySchema.parse({ page: '2', limit: '500' })).toEqual({
      page: 2,
      limit: 100,
    });
    expect(ListTransactionsQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 25,
    });
  });

  it('rejects same-account transfer and accepts valid two-leg transfer', () => {
    expect(() =>
      CreateTransferRequestSchema.parse({
        fromAccountId: ACC_A,
        toAccountId: ACC_A,
        amount: '3000000',
        feeAmount: '11000',
        transactionDate: '2026-12-15',
      }),
    ).toThrow();

    const transfer = CreateTransferRequestSchema.parse({
      fromAccountId: ACC_A,
      toAccountId: ACC_B,
      amount: '3000000',
      feeAmount: '11000',
      transactionDate: '2026-12-15',
    });
    expect(transfer.amount).toBe('3000000');
  });

  it('validates YYYY-MM period month and budget upsert schema', () => {
    expect(PeriodMonthSchema.parse('2026-12')).toBe('2026-12');
    expect(() => PeriodMonthSchema.parse('2026-13')).toThrow();
    expect(() => PeriodMonthSchema.parse('2026-1')).toThrow();

    expect(
      UpsertBudgetRequestSchema.parse({
        categoryId: CAT_1,
        month: '2026-12',
        limitAmount: '5000000',
        currencyCode: 'VND',
      }),
    ).toEqual({
      categoryId: CAT_1,
      month: '2026-12',
      limitAmount: '5000000',
      currencyCode: 'VND',
    });
  });
});
