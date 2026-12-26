import type {
  BacktestEquityPointDto,
  BacktestStrategyType,
  BacktestTradeDto,
  MarketCandleDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';

const ZERO = new Decimal(0);
const ONE = new Decimal(1);
const HUNDRED = new Decimal(100);

export interface FallbackBacktestInput {
  strategyType: BacktestStrategyType;
  candles: Pick<MarketCandleDto, 'date' | 'open' | 'high' | 'low' | 'close' | 'volume'>[];
  initialCapital: string;
  feePct: string;
  slippagePct: string;
  fastWindow: number;
  slowWindow: number;
  meanReversionDropPct: string;
  quantityPrecision: number;
}

export interface FallbackBacktestOutput {
  finalEquity: string;
  totalReturnPct: string;
  maxDrawdownPct: string;
  winRatePct: string;
  profitFactor: string | null;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  trades: BacktestTradeDto[];
  equityCurve: BacktestEquityPointDto[];
}

function sma(closes: Decimal[], endIdx: number, period: number): Decimal | null {
  if (endIdx + 1 < period || period <= 0) return null;
  let sum = ZERO;
  for (let i = endIdx + 1 - period; i <= endIdx; i += 1) {
    sum = sum.plus(closes[i]!);
  }
  return sum.div(new Decimal(period));
}

function quantizeQtyDown(rawQty: Decimal, precision: number): Decimal {
  if (rawQty.lte(ZERO)) return ZERO;
  return rawQty.toDecimalPlaces(precision, Decimal.ROUND_DOWN);
}

/**
 * Pure decimal.js mirror of the Python FastAPI quantitative backtesting engine.
 * Used as a resilient fallback when BACKTESTING_SERVICE_URL is unreachable.
 */
export function runBacktestFallback(input: FallbackBacktestInput): FallbackBacktestOutput {
  const initialCapital = new Decimal(input.initialCapital);
  const feeRate = new Decimal(input.feePct).div(HUNDRED);
  const slippageRate = new Decimal(input.slippagePct).div(HUNDRED);
  const dropThreshold = new Decimal(input.meanReversionDropPct).div(HUNDRED);

  const closes = input.candles.map((c) => new Decimal(c.close));
  let cash = initialCapital;
  let qty = ZERO;
  let entryPriceEff = ZERO;
  let entryDate = '';
  let entryFee = ZERO;
  let peakEquity = initialCapital;
  let maxDrawdownPct = ZERO;
  let grossProfit = ZERO;
  let grossLossAbs = ZERO;
  let winningTrades = 0;
  let losingTrades = 0;

  const trades: BacktestTradeDto[] = [];
  const equityCurve: BacktestEquityPointDto[] = [];

  for (let i = 0; i < input.candles.length; i += 1) {
    const candle = input.candles[i]!;
    const close = closes[i]!;
    let buySignal = false;
    let sellSignal = false;

    if (input.strategyType === 'SMA_CROSSOVER' && i > 0) {
      const fastPrev = sma(closes, i - 1, input.fastWindow);
      const slowPrev = sma(closes, i - 1, input.slowWindow);
      const fastCurr = sma(closes, i, input.fastWindow);
      const slowCurr = sma(closes, i, input.slowWindow);
      if (fastPrev && slowPrev && fastCurr && slowCurr) {
        if (fastPrev.lte(slowPrev) && fastCurr.gt(slowCurr)) buySignal = true;
        else if (fastPrev.gte(slowPrev) && fastCurr.lt(slowCurr)) sellSignal = true;
      }
    } else if (input.strategyType === 'MEAN_REVERSION') {
      const ma = sma(closes, i, input.slowWindow);
      if (ma && ma.gt(ZERO)) {
        if (close.lte(ma.mul(ONE.minus(dropThreshold)))) buySignal = true;
        else if (close.gte(ma)) sellSignal = true;
      }
    }

    if (qty.eq(ZERO) && buySignal && cash.gt(ZERO)) {
      const effBuyPrice = close.mul(ONE.plus(slippageRate));
      const costPerUnit = effBuyPrice.mul(ONE.plus(feeRate));
      if (costPerUnit.gt(ZERO)) {
        const plannedQty = quantizeQtyDown(cash.div(costPerUnit), input.quantityPrecision);
        if (plannedQty.gt(ZERO)) {
          const notional = plannedQty.mul(effBuyPrice);
          const fee = notional.mul(feeRate);
          const totalCost = notional.plus(fee);
          if (totalCost.lte(cash)) {
            cash = cash.minus(totalCost);
            qty = plannedQty;
            entryPriceEff = effBuyPrice;
            entryDate = candle.date;
            entryFee = fee;
          }
        }
      }
    } else if (qty.gt(ZERO) && (sellSignal || i === input.candles.length - 1)) {
      const effSellPrice = close.mul(ONE.minus(slippageRate));
      const proceeds = qty.mul(effSellPrice);
      const exitFee = proceeds.mul(feeRate);
      const netProceeds = proceeds.minus(exitFee);
      const costBasis = qty.mul(entryPriceEff).plus(entryFee);
      const netPnl = netProceeds.minus(costBasis);
      const retPct = costBasis.gt(ZERO) ? netPnl.div(costBasis).mul(HUNDRED) : ZERO;
      cash = cash.plus(netProceeds);

      if (netPnl.gt(ZERO)) {
        winningTrades += 1;
        grossProfit = grossProfit.plus(netPnl);
      } else if (netPnl.lt(ZERO)) {
        losingTrades += 1;
        grossLossAbs = grossLossAbs.plus(netPnl.abs());
      }

      trades.push({
        entryDate,
        exitDate: candle.date,
        entryPrice: entryPriceEff.toFixed(4, Decimal.ROUND_HALF_UP),
        exitPrice: effSellPrice.toFixed(4, Decimal.ROUND_HALF_UP),
        quantity: qty.toFixed(input.quantityPrecision, Decimal.ROUND_DOWN),
        feesPaid: entryFee.plus(exitFee).toFixed(4, Decimal.ROUND_HALF_UP),
        netPnl: netPnl.toFixed(4, Decimal.ROUND_HALF_UP),
        returnPct: retPct.toFixed(4, Decimal.ROUND_HALF_UP),
      });

      qty = ZERO;
      entryPriceEff = ZERO;
      entryDate = '';
      entryFee = ZERO;
    }

    const equity = cash.plus(qty.mul(close));
    if (equity.gt(peakEquity)) peakEquity = equity;
    const ddPct = peakEquity.gt(ZERO)
      ? peakEquity.minus(equity).div(peakEquity).mul(HUNDRED)
      : ZERO;
    if (ddPct.gt(maxDrawdownPct)) maxDrawdownPct = ddPct;

    equityCurve.push({
      date: candle.date,
      equity: equity.toFixed(4, Decimal.ROUND_HALF_UP),
      drawdownPct: ddPct.toFixed(4, Decimal.ROUND_HALF_UP),
      positionOpen: qty.gt(ZERO),
    });
  }

  const finalEquity = cash.plus(qty.mul(closes[closes.length - 1]!));
  const totalReturnPct = finalEquity.minus(initialCapital).div(initialCapital).mul(HUNDRED);
  const totalTrades = trades.length;
  const winRatePct =
    totalTrades > 0 ? new Decimal(winningTrades).div(new Decimal(totalTrades)).mul(HUNDRED) : ZERO;
  const profitFactor = grossLossAbs.gt(ZERO)
    ? grossProfit.div(grossLossAbs).toFixed(4, Decimal.ROUND_HALF_UP)
    : null;

  return {
    finalEquity: finalEquity.toFixed(4, Decimal.ROUND_HALF_UP),
    totalReturnPct: totalReturnPct.toFixed(4, Decimal.ROUND_HALF_UP),
    maxDrawdownPct: maxDrawdownPct.toFixed(4, Decimal.ROUND_HALF_UP),
    winRatePct: winRatePct.toFixed(4, Decimal.ROUND_HALF_UP),
    profitFactor,
    totalTrades,
    winningTrades,
    losingTrades,
    trades,
    equityCurve,
  };
}
