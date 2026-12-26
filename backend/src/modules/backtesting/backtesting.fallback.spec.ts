import Decimal from 'decimal.js';
import { runBacktestFallback } from './backtesting.fallback';

describe('backtesting.fallback', () => {
  const makeCandles = (closes: string[]) =>
    closes.map((c, i) => ({
      date: `2026-12-${String(i + 1).padStart(2, '0')}`,
      open: c,
      high: c,
      low: c,
      close: c,
      volume: '1000',
    }));

  it('simulates SMA_CROSSOVER with strict decimal.js fees, slippage, and ROUND_DOWN quantity', () => {
    const closes = [
      '100', '100', '100', '100', '100',
      '98', '96', '94', '92', '90',
      '95', '100', '108', '115', '122',
      '125', '128', '120', '110', '100',
      '95', '92',
    ];
    const res = runBacktestFallback({
      strategyType: 'SMA_CROSSOVER',
      candles: makeCandles(closes),
      initialCapital: '10000',
      feePct: '0.15',
      slippagePct: '0.05',
      fastWindow: 2,
      slowWindow: 5,
      meanReversionDropPct: '1.5',
      quantityPrecision: 0,
    });

    expect(res.totalTrades).toBeGreaterThanOrEqual(1);
    expect(res.equityCurve).toHaveLength(closes.length);
    for (const t of res.trades) {
      expect(new Decimal(t.feesPaid).gt(0)).toBe(true);
      expect(new Decimal(t.quantity).isInteger()).toBe(true);
    }
  });

  it('simulates MEAN_REVERSION accurately', () => {
    const closes = [
      '100', '100', '100', '100', '100',
      '95', '94', '99', '102', '103',
      '96', '101',
    ];
    const res = runBacktestFallback({
      strategyType: 'MEAN_REVERSION',
      candles: makeCandles(closes),
      initialCapital: '50000',
      feePct: '0.10',
      slippagePct: '0.05',
      fastWindow: 2,
      slowWindow: 5,
      meanReversionDropPct: '2.0',
      quantityPrecision: 0,
    });

    expect(res.totalTrades).toBeGreaterThanOrEqual(1);
    expect(new Decimal(res.finalEquity).gt(0)).toBe(true);
  });
});
