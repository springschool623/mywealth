import Decimal from 'decimal.js';

export interface NetWorthCalculationInput {
  cashEmergency: string | Decimal;
  cashLongTerm: string | Decimal;
  cashTrading: string | Decimal;
  manualAssetsTotal: string | Decimal;
  portfolioTotal: string | Decimal;
  liabilitiesTotal: string | Decimal;
  avgMonthlyExpense: string | Decimal;
  monthlyIncome: string | Decimal;
  monthlyExpense: string | Decimal;
}

export interface NetWorthCalculationOutput {
  cashTotal: Decimal;
  manualAssetsTotal: Decimal;
  portfolioTotal: Decimal;
  totalAssets: Decimal;
  totalLiabilities: Decimal;
  netWorth: Decimal;
  capitalBuckets: {
    EMERGENCY_SPENDING: { amount: Decimal; sharePct: string };
    LONG_TERM_INVESTMENT: { amount: Decimal; sharePct: string };
    TRADING: { amount: Decimal; sharePct: string };
  };
  emergencyFundMonths: string | null;
  savingsRatePct: string | null;
}

function toDec(v: string | Decimal): Decimal {
  return v instanceof Decimal ? v : new Decimal(v.toString());
}

/**
 * Pure decimal.js Net Worth SSOT calculator per docs/01-CALCULATION-SPEC.md §2 (GF-02).
 * In Chặng 3, portfolioTotal is also added into LONG_TERM_INVESTMENT bucket display.
 */
export function calculateNetWorthSummary(
  input: NetWorthCalculationInput,
): NetWorthCalculationOutput {
  const emergency = toDec(input.cashEmergency);
  const longTermCash = toDec(input.cashLongTerm);
  const trading = toDec(input.cashTrading);
  const manualAssets = toDec(input.manualAssetsTotal);
  const portfolio = toDec(input.portfolioTotal);
  const liabilities = toDec(input.liabilitiesTotal);
  const avgExpense = toDec(input.avgMonthlyExpense);
  const monthlyIncome = toDec(input.monthlyIncome);
  const monthlyExpense = toDec(input.monthlyExpense);

  const cashTotal = emergency.plus(longTermCash).plus(trading);
  const totalAssets = cashTotal.plus(manualAssets).plus(portfolio);
  const netWorth = totalAssets.minus(liabilities);

  const longTermDisplay = longTermCash.plus(portfolio);
  const share = (amount: Decimal): string =>
    totalAssets.gt(0)
      ? amount.div(totalAssets).times(100).toFixed(2, Decimal.ROUND_HALF_UP)
      : '0.00';

  const emergencyFundMonths = avgExpense.gt(0)
    ? emergency.div(avgExpense).toFixed(2, Decimal.ROUND_HALF_UP)
    : null;

  const savingsRatePct = monthlyIncome.gt(0)
    ? monthlyIncome
        .minus(monthlyExpense)
        .div(monthlyIncome)
        .times(100)
        .toFixed(2, Decimal.ROUND_HALF_UP)
    : null;

  return {
    cashTotal,
    manualAssetsTotal: manualAssets,
    portfolioTotal: portfolio,
    totalAssets,
    totalLiabilities: liabilities,
    netWorth,
    capitalBuckets: {
      EMERGENCY_SPENDING: { amount: emergency, sharePct: share(emergency) },
      LONG_TERM_INVESTMENT: { amount: longTermDisplay, sharePct: share(longTermDisplay) },
      TRADING: { amount: trading, sharePct: share(trading) },
    },
    emergencyFundMonths,
    savingsRatePct,
  };
}
