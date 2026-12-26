import { describe, expect, it } from 'vitest';
import {
  BACKTESTING_HYPOTHETICAL_DISCLAIMER,
  RunBacktestRequestSchema,
} from '../schemas/backtesting';

describe('backtesting schemas', () => {
  it('applies safe defaults and enforces fastWindow < slowWindow for SMA_CROSSOVER', () => {
    const parsed = RunBacktestRequestSchema.parse({ symbol: 'FPT' });
    expect(parsed.strategyType).toBe('SMA_CROSSOVER');
    expect(parsed.days).toBe(60);
    expect(parsed.initialCapital).toBe('100000000');
    expect(parsed.fastWindow).toBe(5);
    expect(parsed.slowWindow).toBe(15);
    expect(BACKTESTING_HYPOTHETICAL_DISCLAIMER).toContain('HYPOTHETICAL');

    expect(() =>
      RunBacktestRequestSchema.parse({
        symbol: 'FPT',
        strategyType: 'SMA_CROSSOVER',
        fastWindow: 15,
        slowWindow: 10,
      }),
    ).toThrow();
  });

  it('rejects excessive fee or slippage', () => {
    expect(() => RunBacktestRequestSchema.parse({ symbol: 'FPT', feePct: '6' })).toThrow();
    expect(() => RunBacktestRequestSchema.parse({ symbol: 'FPT', slippagePct: '6' })).toThrow();
  });
});
