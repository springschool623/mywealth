import { BadRequestException } from '@nestjs/common';
import { calculateWacHolding } from './wac.calculator';

describe('WAC Calculator (Golden Fixture GF-05)', () => {
  it('passes Golden Fixture GF-05 exactly', () => {
    const res = calculateWacHolding(
      [
        { txnType: 'BUY', quantity: '100', unitPrice: '50', feeAmount: '10', txnDate: '2026-12-01' },
        { txnType: 'BUY', quantity: '100', unitPrice: '60', feeAmount: '10', txnDate: '2026-12-02' },
        { txnType: 'SELL', quantity: '50', unitPrice: '70', feeAmount: '10', txnDate: '2026-12-03' },
        { txnType: 'DIVIDEND', quantity: '0', unitPrice: '0', feeAmount: '0', totalAmount: '200', txnDate: '2026-12-04' },
      ],
      '65',
    );

    expect(res.quantity.toFixed()).toBe('150');
    expect(res.avgCost.toFixed(2)).toBe('55.10');
    expect(res.totalCost.toFixed(2)).toBe('8265.00');
    expect(res.realizedPnlCum.toFixed(2)).toBe('735.00');
    expect(res.dividendsCum.toFixed(2)).toBe('200.00');
    expect(res.marketValue.toFixed(2)).toBe('9750.00');
    expect(res.unrealizedPnl.toFixed(2)).toBe('1485.00');
    expect(res.totalPnlWithDividends.toFixed(2)).toBe('2420.00');
  });

  it('rejects selling more than held quantity with INSUFFICIENT_HOLDINGS', () => {
    expect(() =>
      calculateWacHolding(
        [
          { txnType: 'BUY', quantity: '10', unitPrice: '100', feeAmount: '0', txnDate: '2026-12-01' },
          { txnType: 'SELL', quantity: '11', unitPrice: '120', feeAmount: '0', txnDate: '2026-12-02' },
        ],
        '120',
      ),
    ).toThrow(BadRequestException);
  });

  it('resets cost and avgCost to 0 when fully exited', () => {
    const res = calculateWacHolding(
      [
        { txnType: 'BUY', quantity: '10', unitPrice: '100', feeAmount: '0', txnDate: '2026-12-01' },
        { txnType: 'SELL', quantity: '10', unitPrice: '120', feeAmount: '0', txnDate: '2026-12-02' },
      ],
      '120',
    );
    expect(res.quantity.toFixed()).toBe('0');
    expect(res.totalCost.toFixed()).toBe('0');
    expect(res.avgCost.toFixed()).toBe('0');
    expect(res.realizedPnlCum.toFixed()).toBe('200');
  });
});
