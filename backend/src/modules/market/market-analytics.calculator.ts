import type { MarketTrendItemDto, TrendDirection } from '@mywealth/shared';
import Decimal from 'decimal.js';

const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);
const TWO = new Decimal(2);
const ONE_POINT_FIVE = new Decimal('1.5');
const MINUS_ONE_POINT_FIVE = new Decimal('-1.5');

export function toDecimalFixed(value: Decimal, decimals = 8): string {
  return value.toFixed(decimals, Decimal.ROUND_HALF_UP);
}

/**
 * Simple Moving Average over the most recent `period` closing prices.
 * `closes` is ordered oldest -> newest.
 */
export function calculateSma(closes: string[], period: number): string | null {
  if (period <= 0 || closes.length < period) {
    return null;
  }
  const slice = closes.slice(closes.length - period);
  const sum = slice.reduce((acc, c) => acc.plus(new Decimal(c)), ZERO);
  return sum.div(new Decimal(period)).toFixed(4, Decimal.ROUND_HALF_UP);
}

/**
 * Change amount and percent change from previousClose to latestClose.
 */
export function calculateChangeStats(
  latestClose: string,
  previousClose: string,
): { changeAmount: string; changePct: string } {
  const latest = new Decimal(latestClose);
  const prev = new Decimal(previousClose);
  const diff = latest.minus(prev);
  const pct = prev.eq(ZERO) ? ZERO : diff.div(prev).mul(HUNDRED);
  return {
    changeAmount: diff.toFixed(4, Decimal.ROUND_HALF_UP),
    changePct: pct.toFixed(4, Decimal.ROUND_HALF_UP),
  };
}

/**
 * Population standard deviation of daily percentage returns (in %).
 * `closes` is ordered oldest -> newest.
 */
export function calculateVolatilityPct(closes: string[]): string {
  if (closes.length < 3) {
    return '0.0000';
  }
  const returns: Decimal[] = [];
  for (let i = 1; i < closes.length; i += 1) {
    const prev = new Decimal(closes[i - 1]!);
    const curr = new Decimal(closes[i]!);
    if (prev.eq(ZERO)) continue;
    returns.push(curr.minus(prev).div(prev).mul(HUNDRED));
  }
  if (returns.length === 0) {
    return '0.0000';
  }
  const n = new Decimal(returns.length);
  const mean = returns.reduce((acc, r) => acc.plus(r), ZERO).div(n);
  const variance = returns
    .reduce((acc, r) => acc.plus(r.minus(mean).pow(TWO)), ZERO)
    .div(n);
  return variance.sqrt().toFixed(4, Decimal.ROUND_HALF_UP);
}

/**
 * Educational rule-based trend classification using SMA5 vs SMA20 and close price.
 */
export function classifyTrendDirection(
  latestClose: string,
  sma5: string | null,
  sma20: string | null,
): TrendDirection {
  const close = new Decimal(latestClose);
  if (sma5 !== null && sma20 !== null) {
    const s5 = new Decimal(sma5);
    const s20 = new Decimal(sma20);
    if (close.gt(s5) && s5.gt(s20)) {
      return 'UP';
    }
    if (close.lt(s5) && s5.lt(s20)) {
      return 'DOWN';
    }
    const diffPct = s20.eq(ZERO) ? ZERO : s5.minus(s20).div(s20).mul(HUNDRED);
    if (diffPct.gt(ONE_POINT_FIVE)) return 'UP';
    if (diffPct.lt(MINUS_ONE_POINT_FIVE)) return 'DOWN';
    return 'SIDEWAYS';
  }
  if (sma5 !== null) {
    const s5 = new Decimal(sma5);
    const diffPct = s5.eq(ZERO) ? ZERO : close.minus(s5).div(s5).mul(HUNDRED);
    if (diffPct.gt(ONE_POINT_FIVE)) return 'UP';
    if (diffPct.lt(MINUS_ONE_POINT_FIVE)) return 'DOWN';
  }
  return 'SIDEWAYS';
}

export interface DailyDigestMetrics {
  marketBreadth: {
    up: number;
    down: number;
    flat: number;
    total: number;
  };
  avgChangePct: string;
  topGainer: { symbol: string; changePct: string } | null;
  topLoser: { symbol: string; changePct: string } | null;
  summaryText: string;
  highlights: string[];
}

/**
 * Aggregates objective daily market breadth & movement summary (strictly informational, no advice).
 */
export function buildDailyDigestMetrics(items: MarketTrendItemDto[]): DailyDigestMetrics {
  let up = 0;
  let down = 0;
  let flat = 0;
  let sumChangePct = ZERO;
  let topGainer: { symbol: string; changePct: Decimal } | null = null;
  let topLoser: { symbol: string; changePct: Decimal } | null = null;

  for (const item of items) {
    const pct = new Decimal(item.changePct);
    sumChangePct = sumChangePct.plus(pct);

    if (pct.gt(ZERO)) {
      up += 1;
    } else if (pct.lt(ZERO)) {
      down += 1;
    } else {
      flat += 1;
    }

    if (!topGainer || pct.gt(topGainer.changePct)) {
      topGainer = { symbol: item.symbol, changePct: pct };
    }
    if (!topLoser || pct.lt(topLoser.changePct)) {
      topLoser = { symbol: item.symbol, changePct: pct };
    }
  }

  const total = items.length;
  const avgChangePct =
    total === 0 ? '0.0000' : sumChangePct.div(new Decimal(total)).toFixed(4, Decimal.ROUND_HALF_UP);

  const highlights: string[] = [
    `Độ rộng theo dõi: ${up} mã tăng, ${down} mã giảm, ${flat} mã đứng giá (tổng ${total} mã).`,
    `Biến động bình quân phiên gần nhất: ${new Decimal(avgChangePct).gte(ZERO) ? '+' : ''}${new Decimal(avgChangePct).toFixed(2, Decimal.ROUND_HALF_UP)}%.`,
  ];

  const gainerResult = topGainer
    ? {
        symbol: topGainer.symbol,
        changePct: topGainer.changePct.toFixed(4, Decimal.ROUND_HALF_UP),
      }
    : null;
  const loserResult = topLoser
    ? {
        symbol: topLoser.symbol,
        changePct: topLoser.changePct.toFixed(4, Decimal.ROUND_HALF_UP),
      }
    : null;

  if (gainerResult) {
    const g = new Decimal(gainerResult.changePct);
    highlights.push(
      `Biến động tăng mạnh nhất: ${gainerResult.symbol} (${g.gte(ZERO) ? '+' : ''}${g.toFixed(2, Decimal.ROUND_HALF_UP)}%).`,
    );
  }
  if (loserResult && (!gainerResult || loserResult.symbol !== gainerResult.symbol)) {
    const l = new Decimal(loserResult.changePct);
    highlights.push(
      `Biến động giảm mạnh nhất: ${loserResult.symbol} (${l.gte(ZERO) ? '+' : ''}${l.toFixed(2, Decimal.ROUND_HALF_UP)}%).`,
    );
  }

  const summaryText =
    total === 0
      ? 'Chưa có dữ liệu nến thị trường để tổng hợp. Vui lòng nhấn Đồng bộ dữ liệu.'
      : `Phiên gần nhất ghi nhận ${up}/${total} mã tăng, ${down}/${total} mã giảm và ${flat}/${total} mã đi ngang với mức thay đổi trung bình ${new Decimal(avgChangePct).gte(ZERO) ? '+' : ''}${new Decimal(avgChangePct).toFixed(2, Decimal.ROUND_HALF_UP)}%. Số liệu chỉ mang tính thống kê tham khảo học tập.`;

  return {
    marketBreadth: { up, down, flat, total },
    avgChangePct,
    topGainer: gainerResult,
    topLoser: loserResult,
    summaryText,
    highlights,
  };
}
