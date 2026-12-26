import { calculateTradingAnalytics } from './trading-analytics.calculator';

describe('Trading Analytics Calculator (Golden Fixture GF-04)', () => {
  it('passes Golden Fixture GF-04 exactly (mode=PAPER, capital=10000)', () => {
    const res = calculateTradingAnalytics('PAPER', '10000', [
      { id: 't1', symbol: 'VCB', closedAt: '2026-12-01T10:00:00Z', netPnl: '300', rMultiple: '3.00' },
      { id: 't2', symbol: 'FPT', closedAt: '2026-12-02T10:00:00Z', netPnl: '-100', rMultiple: '-1.00', mistakeTags: [{ id: 'm1', name: 'FOMO' }] },
      { id: 't3', symbol: 'SSI', closedAt: '2026-12-03T10:00:00Z', netPnl: '-100', rMultiple: '-1.00', mistakeTags: [{ id: 'm1', name: 'FOMO' }] },
      { id: 't4', symbol: 'HPG', closedAt: '2026-12-04T10:00:00Z', netPnl: '200', rMultiple: '2.00', followedPlan: true },
      { id: 't5', symbol: 'VNM', closedAt: '2026-12-05T10:00:00Z', netPnl: '-50', rMultiple: '-0.50', followedPlan: false },
    ]);

    expect(res.totalTrades).toBe(5);
    expect(res.winningTrades).toBe(2);
    expect(res.losingTrades).toBe(3);
    expect(res.winRatePct).toBe('40.00');
    expect(res.totalNetPnl).toBe('250');
    expect(res.grossProfit).toBe('500');
    expect(res.grossLossAbs).toBe('250');
    expect(res.avgWin).toBe('250.00');
    expect(res.avgLoss).toBe('83.33');
    expect(res.profitFactor).toBe('2.00');
    expect(res.expectancy).toBe('50.00');
    expect(res.maxDrawdownAbs).toBe('200.00');
    expect(res.maxDrawdownPct).toBe('1.94');
    expect(res.mistakeTagStats[0]).toMatchObject({ name: 'FOMO', tradeCount: 2, netPnlSum: '-200' });
    expect(res.followedPlanStats).toEqual({
      followedCount: 1,
      followedNetPnl: '200',
      brokenCount: 1,
      brokenNetPnl: '-50',
    });
  });

  it('returns null profitFactor when there are no losing trades', () => {
    const res = calculateTradingAnalytics('REAL', '5000', [
      { id: 't1', symbol: 'ACB', closedAt: '2026-12-01T10:00:00Z', netPnl: '150' },
    ]);
    expect(res.profitFactor).toBeNull();
    expect(res.winRatePct).toBe('100.00');
  });
});
