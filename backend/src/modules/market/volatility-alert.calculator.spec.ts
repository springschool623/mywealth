import type { MarketTrendItemDto } from '@mywealth/shared';
import { detectVolatilityAlerts } from './volatility-alert.calculator';

describe('volatility-alert.calculator', () => {
  const base: Omit<MarketTrendItemDto, 'symbol' | 'displayName' | 'changePct'> = {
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

  it('detects and sorts symbols meeting or exceeding absolute threshold using decimal.js', () => {
    const alerts = detectVolatilityAlerts(
      [
        { ...base, symbol: 'FPT', displayName: 'FPT', changePct: '3.0000' },
        { ...base, symbol: 'VNM', displayName: 'Vinamilk', changePct: '1.2500' },
        { ...base, symbol: 'BTC-USD', displayName: 'Bitcoin', changePct: '-5.4000' },
        { ...base, symbol: 'HPG', displayName: 'Hoa Phat', changePct: '-2.9999' },
      ],
      '3.0',
    );

    expect(alerts).toHaveLength(2);
    expect(alerts[0]!.symbol).toBe('BTC-USD');
    expect(alerts[0]!.direction).toBe('DOWN');
    expect(alerts[1]!.symbol).toBe('FPT');
    expect(alerts[1]!.direction).toBe('UP');
    expect(alerts[0]!.message).toContain('tham khảo');
  });
});
