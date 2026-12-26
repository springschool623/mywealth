import { BadRequestException } from '@nestjs/common';
import type {
  PositionSizeCalculateRequest,
  PositionSizeCalculateResultDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';

function floorToStep(raw: Decimal, step: Decimal): Decimal {
  if (raw.lte(0) || step.lte(0)) {
    return new Decimal(0);
  }
  return raw.div(step).toDecimalPlaces(0, Decimal.ROUND_DOWN).times(step);
}

/**
 * Pure decimal.js Position Size Calculator per docs/01-CALCULATION-SPEC.md §3 (GF-03A & GF-03B).
 * ALWAYS rounds maxQuantity DOWN so risk never exceeds the configured limit.
 */
export function calculatePositionSize(
  input: PositionSizeCalculateRequest,
): PositionSizeCalculateResultDto {
  const tradingCapital = new Decimal(input.tradingCapital);
  const riskPct = new Decimal(input.riskPct);
  const entryPrice = new Decimal(input.entryPrice);
  const stopLoss = new Decimal(input.stopLoss);
  const takeProfit = input.takeProfit ? new Decimal(input.takeProfit) : null;

  if (input.direction === 'LONG' && !stopLoss.lt(entryPrice)) {
    throw new BadRequestException({
      code: 'INVALID_STOP_LOSS',
      message: 'Với lệnh LONG, Stop Loss bắt buộc phải nhỏ hơn Entry Price',
    });
  }
  if (input.direction === 'SHORT' && !stopLoss.gt(entryPrice)) {
    throw new BadRequestException({
      code: 'INVALID_STOP_LOSS',
      message: 'Với lệnh SHORT, Stop Loss bắt buộc phải lớn hơn Entry Price',
    });
  }
  if (takeProfit) {
    if (input.direction === 'LONG' && !takeProfit.gt(entryPrice)) {
      throw new BadRequestException({
        code: 'INVALID_TAKE_PROFIT',
        message: 'Với lệnh LONG, Take Profit bắt buộc phải lớn hơn Entry Price',
      });
    }
    if (input.direction === 'SHORT' && !takeProfit.lt(entryPrice)) {
      throw new BadRequestException({
        code: 'INVALID_TAKE_PROFIT',
        message: 'Với lệnh SHORT, Take Profit bắt buộc phải nhỏ hơn Entry Price',
      });
    }
  }

  const step = input.lotSize
    ? new Decimal(input.lotSize)
    : new Decimal(10).pow(-(input.quantityPrecision ?? 0));

  const riskAmount = tradingCapital.times(riskPct.div(100));
  const stopDistance = entryPrice.minus(stopLoss).abs();
  const rawMaxQuantity = riskAmount.div(stopDistance);
  const maxQuantity = floorToStep(rawMaxQuantity, step);

  const actualRisk = maxQuantity.times(stopDistance);
  const actualRiskPct = tradingCapital.gt(0)
    ? actualRisk.div(tradingCapital).times(100).toFixed(2, Decimal.ROUND_HALF_UP)
    : '0.00';

  const positionValue = maxQuantity.times(entryPrice);
  const exceedsCapital = positionValue.gt(tradingCapital);
  const maxQuantityByCapital = floorToStep(tradingCapital.div(entryPrice), step);

  const riskRewardRatio = takeProfit
    ? takeProfit.minus(entryPrice).abs().div(stopDistance).toFixed(2, Decimal.ROUND_HALF_UP)
    : null;

  const warnings: string[] = [];
  if (exceedsCapital) {
    warnings.push('EXCEEDS_TRADING_CAPITAL');
  }
  if (maxQuantity.isZero()) {
    warnings.push('POSITION_SIZE_ZERO_FOR_STEP');
  }

  return {
    riskAmount: riskAmount.isZero() ? '0' : riskAmount.toFixed(),
    stopDistance: stopDistance.isZero() ? '0' : stopDistance.toFixed(),
    maxQuantity: maxQuantity.isZero() ? '0' : maxQuantity.toFixed(),
    actualRisk: actualRisk.isZero() ? '0' : actualRisk.toFixed(),
    actualRiskPct,
    positionValue: positionValue.isZero() ? '0' : positionValue.toFixed(),
    exceedsCapital,
    maxQuantityByCapital: maxQuantityByCapital.isZero() ? '0' : maxQuantityByCapital.toFixed(),
    riskRewardRatio,
    warnings,
  };
}
