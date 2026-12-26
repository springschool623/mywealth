import type {
  CapitalBucket,
  FinanceTransactionDto,
  FinancialAccountDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';

export interface MonthlyCashFlowPoint {
  month: string;
  incomeStr: string;
  expenseStr: string;
  netStr: string;
  savingsRatePct: string | null;
  // Final-render numeric props solely for Recharts axis/bar rendering
  incomeChart: number;
  expenseChart: number;
}

export interface CategoryExpensePoint {
  name: string;
  amountStr: string;
  sharePct: string;
  amountChart: number;
}

export interface BucketAllocationPoint {
  bucket: CapitalBucket;
  label: string;
  ruleNote: string;
  amountStr: string;
  sharePct: string;
  amountChart: number;
}

const BUCKET_INFO: Record<CapitalBucket, { label: string; ruleNote: string }> = {
  EMERGENCY_SPENDING: {
    label: 'Quỹ khẩn cấp & Chi tiêu',
    ruleNote: 'Bất khả xâm phạm đối với Trading',
  },
  LONG_TERM_INVESTMENT: {
    label: 'Đầu tư dài hạn',
    ruleNote: 'Tách biệt với vốn trading ngắn hạn',
  },
  TRADING: {
    label: 'Vốn học Trading',
    ruleNote: 'Chỉ chịu rủi ro theo Risk Rules',
  },
};

function decimalToStr(d: Decimal): string {
  return d.isZero() ? '0' : d.toFixed();
}

/**
 * Pure decimal.js monthly cash flow aggregation per GF-01.
 * Excludes TRANSFER_IN / TRANSFER_OUT principal; includes TRANSFER_OUT & EXPENSE feeAmount in expense.
 */
export function buildMonthlyCashFlowSeries(
  transactions: readonly FinanceTransactionDto[],
  currencyCode: string,
): MonthlyCashFlowPoint[] {
  const ccy = currencyCode.trim().toUpperCase();
  const map = new Map<string, { income: Decimal; expense: Decimal }>();

  for (const txn of transactions) {
    if (txn.currencyCode.trim().toUpperCase() !== ccy) {
      continue;
    }
    const month = txn.transactionDate.slice(0, 7);
    const entry = map.get(month) ?? { income: new Decimal(0), expense: new Decimal(0) };
    const amount = new Decimal(txn.amount);
    const fee = new Decimal(txn.feeAmount || '0');

    if (txn.type === 'INCOME') {
      entry.income = entry.income.plus(amount);
    } else if (txn.type === 'EXPENSE') {
      entry.expense = entry.expense.plus(amount).plus(fee);
    } else if (txn.type === 'TRANSFER_OUT' && fee.gt(0)) {
      entry.expense = entry.expense.plus(fee);
    }

    map.set(month, entry);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, { income, expense }]) => {
      const net = income.minus(expense);
      const savingsRatePct = income.gt(0)
        ? net.div(income).times(100).toFixed(2, Decimal.ROUND_HALF_UP)
        : null;

      return {
        month,
        incomeStr: decimalToStr(income),
        expenseStr: decimalToStr(expense),
        netStr: decimalToStr(net),
        savingsRatePct,
        incomeChart: income.toNumber(),
        expenseChart: expense.toNumber(),
      };
    });
}

/**
 * Pure decimal.js expense breakdown by category for a given currency and month (optional).
 */
export function buildCategoryExpenseBreakdown(
  transactions: readonly FinanceTransactionDto[],
  currencyCode: string,
  month?: string,
): CategoryExpensePoint[] {
  const ccy = currencyCode.trim().toUpperCase();
  const map = new Map<string, Decimal>();
  let total = new Decimal(0);

  for (const txn of transactions) {
    if (txn.type !== 'EXPENSE') {
      continue;
    }
    if (txn.currencyCode.trim().toUpperCase() !== ccy) {
      continue;
    }
    if (month && !txn.transactionDate.startsWith(month)) {
      continue;
    }

    const name = txn.categoryName ?? 'Chưa phân loại';
    const cost = new Decimal(txn.amount).plus(new Decimal(txn.feeAmount || '0'));
    map.set(name, (map.get(name) ?? new Decimal(0)).plus(cost));
    total = total.plus(cost);
  }

  return Array.from(map.entries())
    .sort(([, a], [, b]) => b.comparedTo(a))
    .map(([name, amount]) => ({
      name,
      amountStr: decimalToStr(amount),
      sharePct: total.gt(0)
        ? amount.div(total).times(100).toFixed(2, Decimal.ROUND_HALF_UP)
        : '0.00',
      amountChart: amount.toNumber(),
    }));
}

/**
 * Pure decimal.js 3-bucket cash allocation strictly filtered by a single currency.
 */
export function buildBucketAllocationSeries(
  accounts: readonly FinancialAccountDto[],
  currencyCode: string,
): BucketAllocationPoint[] {
  const ccy = currencyCode.trim().toUpperCase();
  const totals: Record<CapitalBucket, Decimal> = {
    EMERGENCY_SPENDING: new Decimal(0),
    LONG_TERM_INVESTMENT: new Decimal(0),
    TRADING: new Decimal(0),
  };

  let grandTotal = new Decimal(0);

  for (const acc of accounts) {
    if (!acc.isActive) continue;
    if (acc.currencyCode.trim().toUpperCase() !== ccy) continue;
    const bal = new Decimal(acc.currentBalance);
    totals[acc.capitalBucket] = totals[acc.capitalBucket].plus(bal);
    grandTotal = grandTotal.plus(bal);
  }

  const order: CapitalBucket[] = ['EMERGENCY_SPENDING', 'LONG_TERM_INVESTMENT', 'TRADING'];

  return order.map((bucket) => {
    const amount = totals[bucket];
    return {
      bucket,
      label: BUCKET_INFO[bucket].label,
      ruleNote: BUCKET_INFO[bucket].ruleNote,
      amountStr: decimalToStr(amount),
      sharePct: grandTotal.gt(0)
        ? amount.div(grandTotal).times(100).toFixed(2, Decimal.ROUND_HALF_UP)
        : '0.00',
      amountChart: amount.toNumber(),
    };
  });
}
