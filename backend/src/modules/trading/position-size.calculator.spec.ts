import { BadRequestException } from '@nestjs/common';
import { calculatePositionSize } from './position-size.calculator';

describe('Position Size Calculator (Golden Fixtures GF-03A & GF-03B)', () => {
  it('passes Golden Fixture GF-03A: VN Stock (lot 100, LONG)', () => {
    const res = calculatePositionSize({
      tradingCapital: '100000000',
      riskPct: '0.5',
      direction: 'LONG',
      entryPrice: '25000',
      stopLoss: '23500',
      takeProfit: '29500',
      lotSize: '100',
    });

    expect(res.riskAmount).toBe('500000');
    expect(res.stopDistance).toBe('1500');
    expect(res.maxQuantity).toBe('300');
    expect(res.actualRisk).toBe('450000');
    expect(res.actualRiskPct).toBe('0.45');
    expect(res.positionValue).toBe('7500000');
    expect(res.exceedsCapital).toBe(false);
    expect(res.riskRewardRatio).toBe('3.00');
  });

  it('passes Golden Fixture GF-03B: Crypto (decimal lot, SHORT)', () => {
    const res = calculatePositionSize({
      tradingCapital: '1000',
      riskPct: '1.0',
      direction: 'SHORT',
      entryPrice: '2000',
      stopLoss: '2050',
      takeProfit: '1850',
      lotSize: '0.001',
    });

    expect(res.riskAmount).toBe('10');
    expect(res.stopDistance).toBe('50');
    expect(res.maxQuantity).toBe('0.2');
    expect(res.actualRisk).toBe('10');
    expect(res.positionValue).toBe('400');
    expect(res.exceedsCapital).toBe(false);
    expect(res.riskRewardRatio).toBe('3.00');
  });

  it('flags EXCEEDS_TRADING_CAPITAL when position value exceeds capital', () => {
    const res = calculatePositionSize({
      tradingCapital: '10000',
      riskPct: '5',
      direction: 'LONG',
      entryPrice: '100',
      stopLoss: '99',
      lotSize: '1',
    });

    expect(res.exceedsCapital).toBe(true);
    expect(res.maxQuantityByCapital).toBe('100');
    expect(res.warnings).toContain('EXCEEDS_TRADING_CAPITAL');
  });

  it('rejects invalid Stop Loss placement', () => {
    expect(() =>
      calculatePositionSize({
        tradingCapital: '10000',
        riskPct: '1',
        direction: 'LONG',
        entryPrice: '100',
        stopLoss: '105',
      }),
    ).toThrow(BadRequestException);
  });
});
