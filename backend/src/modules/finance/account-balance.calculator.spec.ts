import {
  calculateAccountBalance,
  calculateMonthlyCashFlow,
  calculateReconcileDifference,
  decimalToApiString,
} from './account-balance.calculator';

describe('Account Balance Calculator (GF-01 & Edge Cases)', () => {
  it('passes Golden Fixture GF-01: Account Balance & Two-leg Transfer', () => {
    const openingDate = '2026-12-01';

    const accountATxns = [
      {
        type: 'INCOME',
        amount: '15000000',
        feeAmount: '0',
        transactionDate: '2026-12-05',
      },
      {
        type: 'EXPENSE',
        amount: '4500000',
        feeAmount: '0',
        transactionDate: '2026-12-10',
      },
      {
        type: 'TRANSFER_OUT',
        amount: '3000000',
        feeAmount: '11000',
        transactionDate: '2026-12-15',
      },
      {
        type: 'ADJUSTMENT',
        direction: 'OUT',
        amount: '50000',
        feeAmount: '0',
        transactionDate: '2026-12-20',
      },
    ];

    const accountBTxns = [
      {
        type: 'TRANSFER_IN',
        amount: '3000000',
        feeAmount: '0',
        transactionDate: '2026-12-15',
      },
    ];

    const balanceA = calculateAccountBalance('10000000', openingDate, accountATxns);
    const balanceB = calculateAccountBalance('2000000', openingDate, accountBTxns);
    const totalCash = balanceA.plus(balanceB);
    const cashFlow = calculateMonthlyCashFlow([...accountATxns, ...accountBTxns]);

    expect(decimalToApiString(balanceA)).toBe('17439000');
    expect(decimalToApiString(balanceB)).toBe('5000000');
    expect(decimalToApiString(totalCash)).toBe('22439000');
    expect(decimalToApiString(cashFlow.income)).toBe('15000000');
    expect(decimalToApiString(cashFlow.expense)).toBe('4511000');
  });

  it('ignores soft-deleted transactions and transactions before opening_balance_date', () => {
    const balance = calculateAccountBalance('1000000', '2026-12-10', [
      {
        type: 'INCOME',
        amount: '500000',
        transactionDate: '2026-12-09',
      },
      {
        type: 'EXPENSE',
        amount: '200000',
        transactionDate: '2026-12-12',
        deletedAt: new Date('2026-12-13T00:00:00.000Z'),
      },
      {
        type: 'INCOME',
        amount: '100000',
        transactionDate: '2026-12-10',
      },
    ]);

    expect(decimalToApiString(balance)).toBe('1100000');
  });

  it('handles ADJUSTMENT with IN, OUT, and signed amount without direction', () => {
    const balance = calculateAccountBalance('1000', '2026-12-01', [
      { type: 'ADJUSTMENT', direction: 'IN', amount: '250.5', transactionDate: '2026-12-02' },
      { type: 'ADJUSTMENT', direction: 'OUT', amount: '100.25', transactionDate: '2026-12-03' },
      { type: 'ADJUSTMENT', amount: '-50.25', transactionDate: '2026-12-04' },
    ]);

    expect(decimalToApiString(balance)).toBe('1100');
  });

  it('preserves exact decimal.js precision (0.1 + 0.2 === 0.3) and calculates reconcile diff', () => {
    const balance = calculateAccountBalance('0.1', '2026-12-01', [
      { type: 'INCOME', amount: '0.2', transactionDate: '2026-12-01' },
    ]);
    expect(decimalToApiString(balance)).toBe('0.3');

    const diff = calculateReconcileDifference('17489000', '17439000');
    expect(decimalToApiString(diff)).toBe('-50000');
  });
});
