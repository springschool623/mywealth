import Decimal from 'decimal.js';

export interface BudgetProgressResult {
  remainingAmount: Decimal;
  usagePct: string;
  isExceeded: boolean;
}

/**
 * Pure decimal.js monthly budget progress calculator.
 * Never divides by zero and never rounds intermediate values.
 */
export function calculateBudgetProgress(
  limitAmount: string | Decimal,
  spentAmount: string | Decimal,
): BudgetProgressResult {
  const limit = limitAmount instanceof Decimal ? limitAmount : new Decimal(limitAmount.toString());
  const spent = spentAmount instanceof Decimal ? spentAmount : new Decimal(spentAmount.toString());
  const remainingAmount = limit.minus(spent);
  const usagePct = limit.gt(0)
    ? spent.div(limit).times(100).toFixed(2, Decimal.ROUND_HALF_UP)
    : '0.00';

  return {
    remainingAmount,
    usagePct,
    isExceeded: spent.gt(limit),
  };
}

export function getMonthDateBounds(month: string): {
  periodMonthDate: Date;
  monthStart: Date;
  nextMonthStart: Date;
} {
  const [yearStr, monthStr] = month.split('-');
  const year = parseInt(yearStr ?? '1970', 10);
  const monthIdx = parseInt(monthStr ?? '1', 10) - 1;
  const monthStart = new Date(Date.UTC(year, monthIdx, 1));
  const nextMonthStart = new Date(Date.UTC(year, monthIdx + 1, 1));
  return {
    periodMonthDate: monthStart,
    monthStart,
    nextMonthStart,
  };
}
