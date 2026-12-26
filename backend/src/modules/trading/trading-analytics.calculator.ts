import type { EquityPointDto, MistakeTagStatDto, TradingAnalyticsDto, TradeMode } from '@mywealth/shared';
import Decimal from 'decimal.js';

export interface ClosedTradeAnalyticsInput {
  id: string;
  symbol: string;
  closedAt: Date | string;
  netPnl: string | Decimal;
  rMultiple?: string | Decimal | null;
  followedPlan?: boolean | null;
  mistakeTags?: { id: string; name: string }[];
}

export function calculateTradePnl(params: {
  direction: string;
  entryPrice: string | Decimal;
  exitPrice: string | Decimal;
  quantity: string | Decimal;
  fees: string | Decimal;
  stopLoss?: string | Decimal | null;
}): {
  plannedRiskAmount: Decimal | null;
  netPnl: Decimal;
  rMultiple: Decimal | null;
} {
  const entry = new Decimal(params.entryPrice.toString());
  const exit = new Decimal(params.exitPrice.toString());
  const qty = new Decimal(params.quantity.toString());
  const fees = new Decimal(params.fees.toString());

  const grossPnl =
    params.direction === 'LONG' ? exit.minus(entry).times(qty) : entry.minus(exit).times(qty);
  const netPnl = grossPnl.minus(fees);

  const plannedRiskAmount = params.stopLoss
    ? entry.minus(new Decimal(params.stopLoss.toString())).abs().times(qty)
    : null;

  const rMultiple =
    plannedRiskAmount && plannedRiskAmount.gt(0) ? netPnl.div(plannedRiskAmount) : null;

  return { plannedRiskAmount, netPnl, rMultiple };
}

/**
 * Pure decimal.js Trading Analytics calculator per docs/01-CALCULATION-SPEC.md §4 (GF-04).
 */
export function calculateTradingAnalytics(
  mode: TradeMode,
  initialCapitalInput: string | Decimal,
  closedTrades: readonly ClosedTradeAnalyticsInput[],
): TradingAnalyticsDto {
  const initialCapital = new Decimal(initialCapitalInput.toString());
  const sorted = [...closedTrades].sort((a, b) => {
    const da = typeof a.closedAt === 'string' ? a.closedAt : a.closedAt.toISOString();
    const db = typeof b.closedAt === 'string' ? b.closedAt : b.closedAt.toISOString();
    return da.localeCompare(db);
  });

  let winningTrades = 0;
  let losingTrades = 0;
  let breakevenTrades = 0;
  let grossProfit = new Decimal(0);
  let grossLossAbs = new Decimal(0);
  let totalNetPnl = new Decimal(0);

  let equity = initialCapital;
  let runningPeak = initialCapital;
  let maxDrawdownAbs = new Decimal(0);
  let maxDrawdownPct = new Decimal(0);

  const equityCurve: EquityPointDto[] = [];
  const tagMap = new Map<
    string,
    { name: string; count: number; pnlSum: Decimal; rSum: Decimal; rCount: number }
  >();

  let followedCount = 0;
  let followedNetPnl = new Decimal(0);
  let brokenCount = 0;
  let brokenNetPnl = new Decimal(0);

  sorted.forEach((t, idx) => {
    const pnl = new Decimal(t.netPnl.toString());
    totalNetPnl = totalNetPnl.plus(pnl);

    if (pnl.gt(0)) {
      winningTrades += 1;
      grossProfit = grossProfit.plus(pnl);
    } else if (pnl.lt(0)) {
      losingTrades += 1;
      grossLossAbs = grossLossAbs.plus(pnl.abs());
    } else {
      breakevenTrades += 1;
    }

    equity = equity.plus(pnl);
    if (equity.gt(runningPeak)) {
      runningPeak = equity;
    }
    const ddAbs = runningPeak.minus(equity);
    const ddPct = runningPeak.gt(0) ? ddAbs.div(runningPeak).times(100) : new Decimal(0);

    if (ddAbs.gt(maxDrawdownAbs)) {
      maxDrawdownAbs = ddAbs;
    }
    if (ddPct.gt(maxDrawdownPct)) {
      maxDrawdownPct = ddPct;
    }

    equityCurve.push({
      index: idx + 1,
      tradeId: t.id,
      symbol: t.symbol,
      closedAt: typeof t.closedAt === 'string' ? t.closedAt : t.closedAt.toISOString(),
      netPnl: pnl.isZero() ? '0' : pnl.toFixed(),
      equity: equity.isZero() ? '0' : equity.toFixed(),
      drawdownAbs: ddAbs.toFixed(2, Decimal.ROUND_HALF_UP),
      drawdownPct: ddPct.toFixed(2, Decimal.ROUND_HALF_UP),
    });

    if (t.followedPlan === true) {
      followedCount += 1;
      followedNetPnl = followedNetPnl.plus(pnl);
    } else if (t.followedPlan === false) {
      brokenCount += 1;
      brokenNetPnl = brokenNetPnl.plus(pnl);
    }

    if (t.mistakeTags) {
      const rVal = t.rMultiple !== null && t.rMultiple !== undefined ? new Decimal(t.rMultiple.toString()) : null;
      for (const tag of t.mistakeTags) {
        const entry = tagMap.get(tag.id) ?? {
          name: tag.name,
          count: 0,
          pnlSum: new Decimal(0),
          rSum: new Decimal(0),
          rCount: 0,
        };
        entry.count += 1;
        entry.pnlSum = entry.pnlSum.plus(pnl);
        if (rVal !== null) {
          entry.rSum = entry.rSum.plus(rVal);
          entry.rCount += 1;
        }
        tagMap.set(tag.id, entry);
      }
    }
  });

  const totalTrades = sorted.length;
  const winRatePct =
    totalTrades > 0
      ? new Decimal(winningTrades).div(totalTrades).times(100).toFixed(2, Decimal.ROUND_HALF_UP)
      : '0.00';

  const avgWin =
    winningTrades > 0
      ? grossProfit.div(winningTrades).toFixed(2, Decimal.ROUND_HALF_UP)
      : '0.00';
  const avgLoss =
    losingTrades > 0
      ? grossLossAbs.div(losingTrades).toFixed(2, Decimal.ROUND_HALF_UP)
      : '0.00';
  const profitFactor = grossLossAbs.gt(0)
    ? grossProfit.div(grossLossAbs).toFixed(2, Decimal.ROUND_HALF_UP)
    : null;
  const expectancy =
    totalTrades > 0
      ? totalNetPnl.div(totalTrades).toFixed(2, Decimal.ROUND_HALF_UP)
      : '0.00';

  const mistakeTagStats: MistakeTagStatDto[] = Array.from(tagMap.entries())
    .map(([tagId, v]) => ({
      tagId,
      name: v.name,
      tradeCount: v.count,
      netPnlSum: v.pnlSum.isZero() ? '0' : v.pnlSum.toFixed(),
      avgRMultiple: v.rCount > 0 ? v.rSum.div(v.rCount).toFixed(2, Decimal.ROUND_HALF_UP) : null,
    }))
    .sort((a, b) => new Decimal(a.netPnlSum).comparedTo(new Decimal(b.netPnlSum)));

  return {
    mode,
    initialCapital: initialCapital.isZero() ? '0' : initialCapital.toFixed(),
    totalTrades,
    winningTrades,
    losingTrades,
    breakevenTrades,
    winRatePct,
    totalNetPnl: totalNetPnl.isZero() ? '0' : totalNetPnl.toFixed(),
    grossProfit: grossProfit.isZero() ? '0' : grossProfit.toFixed(),
    grossLossAbs: grossLossAbs.isZero() ? '0' : grossLossAbs.toFixed(),
    avgWin,
    avgLoss,
    profitFactor,
    expectancy,
    maxDrawdownAbs: maxDrawdownAbs.toFixed(2, Decimal.ROUND_HALF_UP),
    maxDrawdownPct: maxDrawdownPct.toFixed(2, Decimal.ROUND_HALF_UP),
    equityCurve,
    mistakeTagStats,
    followedPlanStats: {
      followedCount,
      followedNetPnl: followedNetPnl.isZero() ? '0' : followedNetPnl.toFixed(),
      brokenCount,
      brokenNetPnl: brokenNetPnl.isZero() ? '0' : brokenNetPnl.toFixed(),
    },
  };
}
