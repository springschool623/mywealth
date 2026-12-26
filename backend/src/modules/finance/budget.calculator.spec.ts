import { calculateBudgetProgress, getMonthDateBounds } from './budget.calculator';

describe('Budget Calculator', () => {
  it('calculates normal, exact 100%, exceeded, and zero spent states accurately', () => {
    const normal = calculateBudgetProgress('5000000', '2000000');
    expect(normal.remainingAmount.toFixed()).toBe('3000000');
    expect(normal.usagePct).toBe('40.00');
    expect(normal.isExceeded).toBe(false);

    const exact = calculateBudgetProgress('1000', '1000');
    expect(exact.remainingAmount.toFixed()).toBe('0');
    expect(exact.usagePct).toBe('100.00');
    expect(exact.isExceeded).toBe(false);

    const exceeded = calculateBudgetProgress('3000000', '4511000');
    expect(exceeded.remainingAmount.toFixed()).toBe('-1511000');
    expect(exceeded.usagePct).toBe('150.37');
    expect(exceeded.isExceeded).toBe(true);

    const zeroSpent = calculateBudgetProgress('1000000', '0');
    expect(zeroSpent.usagePct).toBe('0.00');
    expect(zeroSpent.isExceeded).toBe(false);
  });

  it('handles zero limit safely without division by zero', () => {
    const res = calculateBudgetProgress('0', '500');
    expect(res.usagePct).toBe('0.00');
    expect(res.isExceeded).toBe(true);
  });

  it('computes UTC month date bounds accurately across year boundaries', () => {
    const dec = getMonthDateBounds('2026-12');
    expect(dec.monthStart.toISOString().slice(0, 10)).toBe('2026-12-01');
    expect(dec.nextMonthStart.toISOString().slice(0, 10)).toBe('2027-01-01');
  });
});
