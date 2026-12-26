import type { FinanceTransactionDto, FinancialAccountDto } from '@mywealth/shared';
import { describe, expect, it } from 'vitest';
import {
  buildBucketAllocationSeries,
  buildCategoryExpenseBreakdown,
  buildMonthlyCashFlowSeries,
} from './report-aggregations';

function makeTxn(overrides: Partial<FinanceTransactionDto>): FinanceTransactionDto {
  return {
    id: 'txn-1',
    accountId: 'acc-1',
    accountName: 'VCB',
    categoryId: null,
    categoryName: null,
    type: 'EXPENSE',
    direction: null,
    amount: '0',
    feeAmount: '0',
    currencyCode: 'VND',
    fxRateSnapshot: null,
    fxRateDate: null,
    transactionDate: '2026-12-10',
    note: null,
    transferGroupId: null,
    source: 'MANUAL',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

function makeAccount(overrides: Partial<FinancialAccountDto>): FinancialAccountDto {
  return {
    id: 'acc-1',
    name: 'VCB',
    accountType: 'BANK',
    capitalBucket: 'EMERGENCY_SPENDING',
    currencyCode: 'VND',
    openingBalance: '0',
    openingBalanceDate: '2026-12-01',
    currentBalance: '0',
    institutionName: null,
    isActive: true,
    source: 'CALCULATED',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Report Aggregations (GF-01 & Currency Isolation)', () => {
  it('computes monthly cash flow per GF-01 (excludes transfer principal, includes fee)', () => {
    const txns = [
      makeTxn({ id: '1', type: 'INCOME', amount: '15000000', transactionDate: '2026-12-05' }),
      makeTxn({
        id: '2',
        type: 'EXPENSE',
        amount: '4500000',
        categoryName: 'Ăn uống',
        transactionDate: '2026-12-10',
      }),
      makeTxn({
        id: '3',
        type: 'TRANSFER_OUT',
        amount: '3000000',
        feeAmount: '11000',
        transactionDate: '2026-12-15',
      }),
      makeTxn({
        id: '4',
        type: 'TRANSFER_IN',
        amount: '3000000',
        transactionDate: '2026-12-15',
      }),
    ];

    const series = buildMonthlyCashFlowSeries(txns, 'VND');
    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({
      month: '2026-12',
      incomeStr: '15000000',
      expenseStr: '4511000',
      netStr: '10489000',
      savingsRatePct: '69.93',
    });
  });

  it('computes category expense breakdown and handles uncategorized rows', () => {
    const txns = [
      makeTxn({ id: '1', type: 'EXPENSE', amount: '3000000', categoryName: 'Ăn uống' }),
      makeTxn({ id: '2', type: 'EXPENSE', amount: '1000000', categoryName: null }),
      makeTxn({
        id: '3',
        type: 'EXPENSE',
        amount: '999999',
        categoryName: 'Khác tháng',
        transactionDate: '2026-11-20',
      }),
    ];

    const breakdown = buildCategoryExpenseBreakdown(txns, 'VND', '2026-12');
    expect(breakdown).toHaveLength(2);
    expect(breakdown[0]).toMatchObject({
      name: 'Ăn uống',
      amountStr: '3000000',
      sharePct: '75.00',
    });
    expect(breakdown[1]).toMatchObject({
      name: 'Chưa phân loại',
      amountStr: '1000000',
      sharePct: '25.00',
    });
  });

  it('aggregates 3 capital buckets strictly per currency and handles zero total safely', () => {
    const accounts = [
      makeAccount({ id: '1', capitalBucket: 'EMERGENCY_SPENDING', currencyCode: 'VND', currentBalance: '17439000' }),
      makeAccount({ id: '2', capitalBucket: 'TRADING', currencyCode: 'VND', currentBalance: '5000000' }),
      makeAccount({ id: '3', capitalBucket: 'LONG_TERM_INVESTMENT', currencyCode: 'USD', currentBalance: '1000' }),
      makeAccount({ id: '4', capitalBucket: 'TRADING', currencyCode: 'VND', currentBalance: '999999', isActive: false }),
    ];

    const vnd = buildBucketAllocationSeries(accounts, 'VND');
    expect(vnd[0]).toMatchObject({ amountStr: '17439000', sharePct: '77.72' });
    expect(vnd[1]).toMatchObject({ amountStr: '0', sharePct: '0.00' });
    expect(vnd[2]).toMatchObject({ amountStr: '5000000', sharePct: '22.28' });

    const eur = buildBucketAllocationSeries(accounts, 'EUR');
    expect(eur.every((item) => item.amountStr === '0' && item.sharePct === '0.00')).toBe(true);
  });
});
