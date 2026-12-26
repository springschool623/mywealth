import { calculateNetWorthSummary } from './net-worth.calculator';

describe('Net Worth SSOT Calculator (Golden Fixture GF-02)', () => {
  it('passes Golden Fixture GF-02 exactly', () => {
    const res = calculateNetWorthSummary({
      cashEmergency: '30000000',
      cashLongTerm: '50000000',
      cashTrading: '10000000',
      manualAssetsTotal: '20000000',
      portfolioTotal: '0',
      liabilitiesTotal: '5000000',
      avgMonthlyExpense: '10000000',
      monthlyIncome: '15000000',
      monthlyExpense: '4511000',
    });

    expect(res.cashTotal.toFixed()).toBe('90000000');
    expect(res.manualAssetsTotal.toFixed()).toBe('20000000');
    expect(res.portfolioTotal.toFixed()).toBe('0');
    expect(res.totalAssets.toFixed()).toBe('110000000');
    expect(res.totalLiabilities.toFixed()).toBe('5000000');
    expect(res.netWorth.toFixed()).toBe('105000000');
    expect(res.emergencyFundMonths).toBe('3.00');
    expect(res.capitalBuckets.TRADING.sharePct).toBe('9.09');
    expect(res.savingsRatePct).toBe('69.93');
  });

  it('handles zero expenses and zero assets safely without division by zero', () => {
    const res = calculateNetWorthSummary({
      cashEmergency: '0',
      cashLongTerm: '0',
      cashTrading: '0',
      manualAssetsTotal: '0',
      portfolioTotal: '0',
      liabilitiesTotal: '0',
      avgMonthlyExpense: '0',
      monthlyIncome: '0',
      monthlyExpense: '0',
    });

    expect(res.netWorth.toFixed()).toBe('0');
    expect(res.emergencyFundMonths).toBeNull();
    expect(res.savingsRatePct).toBeNull();
    expect(res.capitalBuckets.EMERGENCY_SPENDING.sharePct).toBe('0.00');
  });
});
