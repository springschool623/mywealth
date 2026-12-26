import Decimal from 'decimal.js';

export interface BalanceTransactionInput {
  type: string;
  direction?: string | null;
  amount: string | Decimal;
  feeAmount?: string | Decimal | null;
  transactionDate: Date | string;
  deletedAt?: Date | null;
}

export interface MonthlyCashFlowResult {
  income: Decimal;
  expense: Decimal;
}

function toIsoDateOnly(value: Date | string): string {
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }
  return value.toISOString().slice(0, 10);
}

function toDec(value: string | Decimal | null | undefined): Decimal {
  if (value === null || value === undefined) {
    return new Decimal(0);
  }
  return value instanceof Decimal ? value : new Decimal(value.toString());
}

/**
 * Pure decimal.js Account Balance calculator per docs/01-CALCULATION-SPEC.md §1 (GF-01).
 * Only includes non-deleted transactions with transaction_date >= opening_balance_date.
 */
export function calculateAccountBalance(
  openingBalance: string | Decimal,
  openingBalanceDate: Date | string,
  transactions: readonly BalanceTransactionInput[],
): Decimal {
  const cutoffDate = toIsoDateOnly(openingBalanceDate);
  let balance = toDec(openingBalance);

  for (const txn of transactions) {
    if (txn.deletedAt !== null && txn.deletedAt !== undefined) {
      continue;
    }
    const txnDate = toIsoDateOnly(txn.transactionDate);
    if (txnDate < cutoffDate) {
      continue;
    }

    const amount = toDec(txn.amount);
    const feeAmount = toDec(txn.feeAmount);

    switch (txn.type) {
      case 'INCOME':
        balance = balance.plus(amount);
        break;
      case 'EXPENSE':
        balance = balance.minus(amount).minus(feeAmount);
        break;
      case 'TRANSFER_IN':
        balance = balance.plus(amount);
        break;
      case 'TRANSFER_OUT':
        balance = balance.minus(amount).minus(feeAmount);
        break;
      case 'ADJUSTMENT':
        if (txn.direction === 'IN') {
          balance = balance.plus(amount.abs());
        } else if (txn.direction === 'OUT') {
          balance = balance.minus(amount.abs());
        } else {
          balance = balance.plus(amount);
        }
        break;
      default:
        break;
    }
  }

  return balance;
}

/**
 * Pure decimal.js monthly cash flow calculator per docs/01-CALCULATION-SPEC.md §1 (GF-01).
 * Excludes TRANSFER_IN / TRANSFER_OUT principal; includes TRANSFER_OUT & EXPENSE fee_amount in expense.
 */
export function calculateMonthlyCashFlow(
  transactions: readonly BalanceTransactionInput[],
): MonthlyCashFlowResult {
  let income = new Decimal(0);
  let expense = new Decimal(0);

  for (const txn of transactions) {
    if (txn.deletedAt !== null && txn.deletedAt !== undefined) {
      continue;
    }
    const amount = toDec(txn.amount);
    const feeAmount = toDec(txn.feeAmount);

    if (txn.type === 'INCOME') {
      income = income.plus(amount);
    } else if (txn.type === 'EXPENSE') {
      expense = expense.plus(amount).plus(feeAmount);
    } else if (txn.type === 'TRANSFER_OUT') {
      expense = expense.plus(feeAmount);
    }
  }

  return { income, expense };
}

export function calculateReconcileDifference(
  currentBalance: string | Decimal,
  actualBalance: string | Decimal,
): Decimal {
  return toDec(actualBalance).minus(toDec(currentBalance));
}

export function decimalToApiString(value: Decimal | { toString(): string }): string {
  const d = value instanceof Decimal ? value : new Decimal(value.toString());
  if (d.isZero()) {
    return '0';
  }
  return d.toFixed();
}
