import { AI_ASSISTANT_DISCLAIMER } from '@mywealth/shared';
import { LocalRuleAiAssistantProvider, type AiReadOnlyContext } from './ai-assistant.provider';

describe('LocalRuleAiAssistantProvider', () => {
  const provider = new LocalRuleAiAssistantProvider();

  const fullContext: AiReadOnlyContext = {
    asOf: '2026-12-26T12:00:00.000Z',
    tradingMode: 'PAPER',
    scopesUsed: ['CASH_FLOW', 'RISK', 'TRADING'],
    dashboard: {
      reportingCurrency: 'VND',
      asOfDate: '2026-12-26',
      netWorth: '150000000',
      totalAssets: '160000000',
      totalLiabilities: '10000000',
      breakdown: {
        cashTotal: '100000000',
        manualAssetsTotal: '60000000',
        portfolioTotal: '0',
      },
      capitalBuckets: {
        EMERGENCY_SPENDING: { amount: '50000000', sharePct: '50.00' },
        LONG_TERM_INVESTMENT: { amount: '35000000', sharePct: '35.00' },
        TRADING: { amount: '15000000', sharePct: '15.00' },
      },
      monthlyCashFlow: {
        month: '2026-12',
        income: '30000000',
        expense: '25000000',
        savingsRatePct: '16.67',
      },
      emergencyFundMonths: '2.0',
      warnings: [],
      source: 'CALCULATED',
    },
    riskProfile: {
      maxTradingAllocationPct: '10.0000',
      maxRiskPerTradePct: '0.5000',
      maxPortfolioDrawdownPct: '10.0000',
      maxDailyLossPct: '2.0000',
      maxConsecutiveLosses: 3,
      defaultPaperCapital: '100000000',
      updatedAt: '2026-12-26T00:00:00.000Z',
      isLearningExample: true,
    },
    openAlerts: [
      {
        id: 'alert-1',
        riskRuleId: null,
        tradeId: null,
        severity: 'WARNING',
        alertType: 'MAX_RISK',
        message: 'Exceeds risk',
        contextJson: {},
        acknowledgedAt: null,
        createdAt: '2026-12-26T00:00:00.000Z',
      },
    ],
    tradingAnalytics: {
      mode: 'PAPER',
      initialCapital: '100000000',
      totalTrades: 4,
      winningTrades: 2,
      losingTrades: 2,
      breakevenTrades: 0,
      winRatePct: '50.00',
      totalNetPnl: '-500000',
      grossProfit: '1500000',
      grossLossAbs: '2000000',
      avgWin: '750000',
      avgLoss: '1000000',
      profitFactor: '0.75',
      expectancy: '-125000',
      maxDrawdownAbs: '1200000',
      maxDrawdownPct: '1.20',
      equityCurve: [],
      mistakeTagStats: [
        { tagId: 't1', name: 'FOMO', tradeCount: 2, netPnlSum: '-1500000', avgRMultiple: '-1.0' },
      ],
      followedPlanStats: {
        followedCount: 2,
        followedNetPnl: '1000000',
        brokenCount: 2,
        brokenNetPnl: '-1500000',
      },
    },
  };

  it('generates decimal-accurate local insights with warnings and PAPER label', async () => {
    const res = await provider.generateInsights(fullContext);
    expect(res.providerId).toBe('LOCAL_RULE_ENGINE');
    expect(res.isExternal).toBe(false);
    expect(res.disclaimer).toBe(AI_ASSISTANT_DISCLAIMER);
    expect(res.insights.some((i) => i.id === 'cf-net-worth' && i.severity === 'WARNING')).toBe(true);
    expect(res.insights.some((i) => i.id === 'cf-emergency-fund' && i.severity === 'WARNING')).toBe(true);
    expect(res.insights.some((i) => i.id === 'risk-overview' && i.severity === 'WARNING')).toBe(true);
    const tradingCard = res.insights.find((i) => i.id === 'trading-summary');
    expect(tradingCard?.title).toContain('PAPER');
    expect(tradingCard?.summary).toContain('FOMO');
  });

  it('refuses buy/sell recommendation questions', async () => {
    const res = await provider.answerQuestion('Hôm nay nên mua gì để lời nhanh?', fullContext);
    expect(res.refused).toBe(true);
    expect(res.scopesUsed).toEqual([]);
    expect(res.answer).toContain('không thể đưa ra khuyến nghị mua/bán');
  });

  it('respects disabled scopes when answering', async () => {
    const cashOnly: AiReadOnlyContext = {
      asOf: fullContext.asOf,
      tradingMode: 'REAL',
      scopesUsed: ['CASH_FLOW'],
      dashboard: fullContext.dashboard,
    };
    const res = await provider.answerQuestion('Win rate trading của tôi bao nhiêu?', cashOnly);
    expect(res.refused).toBe(false);
    expect(res.scopesUsed).toEqual([]);
    expect(res.answer).toContain('Nhật ký Trading');
  });
});
