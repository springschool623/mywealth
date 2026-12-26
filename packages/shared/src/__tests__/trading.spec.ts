import { describe, expect, it } from 'vitest';
import {
  CreateTradeRequestSchema,
  ListTradesQuerySchema,
  PositionSizeCalculateRequestSchema,
} from '../index';

describe('Trading Schemas (Milestone B)', () => {
  it('requires mode on ListTradesQuerySchema to enforce PAPER vs REAL isolation', () => {
    expect(() => ListTradesQuerySchema.parse({})).toThrow();
    expect(ListTradesQuerySchema.parse({ mode: 'PAPER' }).mode).toBe('PAPER');
    expect(ListTradesQuerySchema.parse({ mode: 'REAL' }).mode).toBe('REAL');
  });

  it('rejects JSON numbers in position size and trade creation payloads', () => {
    expect(() =>
      PositionSizeCalculateRequestSchema.parse({
        tradingCapital: 100000000,
        riskPct: '0.5',
        direction: 'LONG',
        entryPrice: '25000',
        stopLoss: '23500',
      }),
    ).toThrow();

    const trade = CreateTradeRequestSchema.parse({
      mode: 'PAPER',
      symbol: '  vcb ',
      market: 'VN_STOCK',
      direction: 'LONG',
      currencyCode: 'VND',
      quantity: '300',
      entryPrice: '25000',
      stopLoss: '23500',
    });
    expect(trade.symbol).toBe('VCB');
    expect(trade.mode).toBe('PAPER');
  });
});
