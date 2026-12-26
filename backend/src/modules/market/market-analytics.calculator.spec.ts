import type { MarketTrendItemDto } from '@mywealth/shared';
import {
  buildDailyDigestMetrics,
  calculateChangeStats,
  calculateSma,
  calculateVolatilityPct,
  classifyTrendDirection,
} from './market-analytics.calculator';

describe('market-analytics.calculator', () => {
  it('calculates SMA using decimal.js without floating point drift', () => {
    expect(calculateSma(['10', '20', '30'], 5)).toBeNull();
    expect(calculateSma(['10.1', '10.2', '10.3', '10.4', '10.5'], 5)).toBe('10.3000');
    expect(calculateSma(['100', '110', '120', '130'], 2)).toBe('125.0000');
  });

  it('calculates change amount and percentage safely (including zero previous close)', () => {
    expect(calculateChangeStats('105', '100')).toEqual({
      changeAmount: '5.0000',
      changePct: '5.0000',
    });
    expect(calculateChangeStats('95', '100')).toEqual({
      changeAmount: '-5.0000',
      changePct: '-5.0000',
    });
    expect(calculateChangeStats('100', '0')).toEqual({
      changeAmount: '100.0000',
      changePct: '0.0000',
    });
  });

  it('calculates population volatility of daily returns', () => {
    expect(calculateVolatilityPct(['100', '100'])).toBe('0.0000');
    expect(calculateVolatilityPct(['100', '100', '100', '100'])).toBe('0.0000');
    // returns: +10%, -10% -> mean 0%, variance 100, stddev 10.0000
    expect(calculateVolatilityPct(['100', '110', '99'])).toBe('10.0000');
  });

  it('classifies trend direction objectively from close/SMA5/SMA20', () => {
    expect(classifyTrendDirection('120', '115', '105')).toBe('UP');
    expect(classifyTrendDirection('90', '95', '105')).toBe('DOWN');
    expect(classifyTrendDirection('100', '100.5', '100')).toBe('SIDEWAYS');
    expect(classifyTrendDirection('110', '100', null)).toBe('UP');
    expect(classifyTrendDirection('90', '100', null)).toBe('DOWN');
  });

  it('builds neutral daily digest metrics and highlights without investment advice', () => {
    const base: Omit<MarketTrendItemDto, 'symbol' | 'changePct'> = {
      displayName: 'Test',
      market: 'VN',
      currencyCode: 'VND',
      latestDate: '2026-12-26',
      latestClose: '100',
      previousClose: '100',
      changeAmount: '0',
      volume: '1000',
      sma5: '100',
      sma20: '100',
      volatilityPct: '1.0000',
      direction: 'SIDEWAYS',
      source: 'LOCAL_FALLBACK',
      asOf: '2026-12-26T00:00:00.000Z',
    };
    const metrics = buildDailyDigestMetrics([
      { ...base, symbol: 'FPT', changePct: '3.5000' },
      { ...base, symbol: 'VCB', changePct: '-1.5000' },
      { ...base, symbol: 'VNM', changePct: '0.0000' },
      { ...base, symbol: 'HPG', changePct: '2.0000' },
    ]);

    expect(metrics.marketBreadth).toEqual({ up: 2, down: 1, flat: 1, total: 4 });
    expect(metrics.avgChangePct).toBe('1.0000');
    expect(metrics.topGainer).toEqual({ symbol: 'FPT', changePct: '3.5000' });
    expect(metrics.topLoser).toEqual({ symbol: 'VCB', changePct: '-1.5000' });
    expect(metrics.summaryText).toContain('tham khảo học tập');
    expect(metrics.highlights.length).toBeGreaterThanOrEqual(4);
  });
});
