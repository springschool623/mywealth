import { describe, expect, it } from 'vitest';
import {
  GetMarketCandlesQuerySchema,
  GetMarketTrendsQuerySchema,
  MARKET_EDUCATIONAL_DISCLAIMER,
  MarketCategorySchema,
  SyncMarketRequestSchema,
} from '../schemas/market';

describe('market schemas', () => {
  it('validates supported market categories', () => {
    expect(MarketCategorySchema.parse('VN')).toBe('VN');
    expect(MarketCategorySchema.parse('US')).toBe('US');
    expect(MarketCategorySchema.parse('CRYPTO')).toBe('CRYPTO');
    expect(MarketCategorySchema.parse('COMMODITY')).toBe('COMMODITY');
    expect(() => MarketCategorySchema.parse('FOREX')).toThrow();
  });

  it('parses market trends query with optional filters', () => {
    expect(GetMarketTrendsQuerySchema.parse({})).toEqual({});
    expect(
      GetMarketTrendsQuerySchema.parse({ market: 'VN', search: '  FPT  ' }),
    ).toEqual({ market: 'VN', search: 'FPT' });
    expect(() => GetMarketTrendsQuerySchema.parse({ search: 'A'.repeat(31) })).toThrow();
  });

  it('defaults candles days to 30 and enforces [5, 180] bounds', () => {
    expect(GetMarketCandlesQuerySchema.parse({})).toEqual({ days: 30 });
    expect(GetMarketCandlesQuerySchema.parse({ days: '60' })).toEqual({ days: 60 });
    expect(() => GetMarketCandlesQuerySchema.parse({ days: 4 })).toThrow();
    expect(() => GetMarketCandlesQuerySchema.parse({ days: 181 })).toThrow();
  });

  it('validates sync request symbols list and disclaimer text', () => {
    expect(SyncMarketRequestSchema.parse({})).toEqual({});
    expect(SyncMarketRequestSchema.parse({ symbols: ['FPT', 'VNINDEX'] })).toEqual({
      symbols: ['FPT', 'VNINDEX'],
    });
    expect(() =>
      SyncMarketRequestSchema.parse({ symbols: Array.from({ length: 21 }, (_, i) => `S${i}`) }),
    ).toThrow();
    expect(MARKET_EDUCATIONAL_DISCLAIMER).toContain('không phải khuyến nghị mua/bán');
  });
});
