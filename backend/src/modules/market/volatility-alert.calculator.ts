import type { MarketTrendItemDto, VolatilityAlertItemDto } from '@mywealth/shared';
import Decimal from 'decimal.js';

/**
 * Pure statistical volatility detector using decimal.js.
 * Flags instruments whose absolute latest daily % move >= thresholdPct.
 * Strictly informational — contains NO buy/sell recommendation.
 */
export function detectVolatilityAlerts(
  items: MarketTrendItemDto[],
  thresholdPct: string,
): VolatilityAlertItemDto[] {
  const threshold = new Decimal(thresholdPct);
  const alerts: VolatilityAlertItemDto[] = [];

  for (const item of items) {
    const chg = new Decimal(item.changePct);
    if (chg.abs().gte(threshold)) {
      const direction: 'UP' | 'DOWN' = chg.gte(0) ? 'UP' : 'DOWN';
      const signed = `${chg.gte(0) ? '+' : ''}${chg.toFixed(2, Decimal.ROUND_HALF_UP)}%`;
      alerts.push({
        symbol: item.symbol,
        displayName: item.displayName,
        changePct: chg.toFixed(4, Decimal.ROUND_HALF_UP),
        thresholdPct: threshold.toFixed(4, Decimal.ROUND_HALF_UP),
        direction,
        latestClose: item.latestClose,
        currencyCode: item.currencyCode,
        source: item.source,
        message: `${item.symbol} biến động ${signed} (vượt ngưỡng tham khảo ${threshold.toFixed(2, Decimal.ROUND_HALF_UP)}%) — thông tin thống kê tham khảo.`,
      });
    }
  }

  return alerts.sort((a, b) => new Decimal(b.changePct).abs().cmp(new Decimal(a.changePct).abs()));
}
