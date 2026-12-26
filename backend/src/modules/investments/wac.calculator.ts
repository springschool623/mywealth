import { BadRequestException } from '@nestjs/common';
import Decimal from 'decimal.js';

export interface WacTransactionInput {
  txnType: string;
  quantity: string | Decimal;
  unitPrice: string | Decimal;
  feeAmount: string | Decimal;
  totalAmount?: string | Decimal;
  txnDate: Date | string;
}

export interface WacResult {
  quantity: Decimal;
  avgCost: Decimal;
  totalCost: Decimal;
  realizedPnlCum: Decimal;
  dividendsCum: Decimal;
  marketValue: Decimal;
  unrealizedPnl: Decimal;
  totalPnlWithDividends: Decimal;
}

/**
 * Pure decimal.js Weighted Average Cost (WAC) calculator per docs/01-CALCULATION-SPEC.md §5 (GF-05).
 */
export function calculateWacHolding(
  transactions: readonly WacTransactionInput[],
  latestPriceInput: string | Decimal,
): WacResult {
  const sorted = [...transactions].sort((a, b) => {
    const da = typeof a.txnDate === 'string' ? a.txnDate : a.txnDate.toISOString();
    const db = typeof b.txnDate === 'string' ? b.txnDate : b.txnDate.toISOString();
    return da.localeCompare(db);
  });

  let quantity = new Decimal(0);
  let totalCost = new Decimal(0);
  let avgCost = new Decimal(0);
  let realizedPnlCum = new Decimal(0);
  let dividendsCum = new Decimal(0);

  for (const t of sorted) {
    const qty = new Decimal(t.quantity.toString());
    const price = new Decimal(t.unitPrice.toString());
    const fee = new Decimal(t.feeAmount.toString());

    if (t.txnType === 'BUY') {
      totalCost = totalCost.plus(qty.times(price)).plus(fee);
      quantity = quantity.plus(qty);
      avgCost = quantity.gt(0) ? totalCost.div(quantity) : new Decimal(0);
    } else if (t.txnType === 'SELL') {
      if (qty.gt(quantity)) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_HOLDINGS',
          message: 'Không thể bán vượt quá khối lượng đang nắm giữ.',
        });
      }
      const costOfSold = qty.times(avgCost);
      const proceeds = qty.times(price).minus(fee);
      realizedPnlCum = realizedPnlCum.plus(proceeds.minus(costOfSold));
      quantity = quantity.minus(qty);
      totalCost = quantity.isZero() ? new Decimal(0) : totalCost.minus(costOfSold);
      if (quantity.isZero()) {
        avgCost = new Decimal(0);
      }
    } else if (t.txnType === 'DIVIDEND') {
      const divAmount = t.totalAmount ? new Decimal(t.totalAmount.toString()) : qty.times(price);
      dividendsCum = dividendsCum.plus(divAmount);
    }
  }

  const latestPrice = new Decimal(latestPriceInput.toString());
  const marketValue = quantity.times(latestPrice);
  const unrealizedPnl = marketValue.minus(totalCost);
  const totalPnlWithDividends = realizedPnlCum.plus(unrealizedPnl).plus(dividendsCum);

  return {
    quantity,
    avgCost,
    totalCost,
    realizedPnlCum,
    dividendsCum,
    marketValue,
    unrealizedPnl,
    totalPnlWithDividends,
  };
}
