import { describe, expect, it } from 'vitest';
import {
  CreateAssetRequestSchema,
  CreateFxRateRequestSchema,
  CreateLiabilityRequestSchema,
  UpdateLiabilityRequestSchema,
} from '../index';

describe('Assets, Liabilities & FX Rate Schemas (Slice 1.5)', () => {
  it('accepts valid manual asset and strictly rejects CASH/BANK (SSOT invariant)', () => {
    const parsed = CreateAssetRequestSchema.parse({
      name: 'Vàng SJC 2 chỉ',
      assetType: 'GOLD_COMMODITY',
      currencyCode: 'VND',
      initialValuation: {
        value: '20000000',
        valuationDate: '2026-12-25',
      },
    });
    expect(parsed.assetType).toBe('GOLD_COMMODITY');
    expect(parsed.initialValuation?.value).toBe('20000000');

    expect(() =>
      CreateAssetRequestSchema.parse({
        name: 'Tiền mặt ví',
        assetType: 'CASH',
        currencyCode: 'VND',
      }),
    ).toThrow();

    expect(() =>
      CreateAssetRequestSchema.parse({
        name: 'Tài khoản ngân hàng',
        assetType: 'BANK',
        currencyCode: 'VND',
      }),
    ).toThrow();
  });

  it('rejects JSON numbers for liability balance and validates update payload', () => {
    expect(() =>
      CreateLiabilityRequestSchema.parse({
        name: 'Thẻ tín dụng',
        liabilityType: 'CREDIT_CARD',
        currencyCode: 'VND',
        currentBalance: 5000000,
        asOfDate: '2026-12-25',
      }),
    ).toThrow();

    expect(() => UpdateLiabilityRequestSchema.parse({})).toThrow();
    expect(UpdateLiabilityRequestSchema.parse({ currentBalance: '4500000' })).toEqual({
      currentBalance: '4500000',
    });
  });

  it('rejects same-currency FX rate and non-positive rate', () => {
    expect(() =>
      CreateFxRateRequestSchema.parse({
        baseCurrency: 'USD',
        quoteCurrency: 'USD',
        rate: '1',
        effectiveDate: '2026-12-25',
      }),
    ).toThrow();

    expect(() =>
      CreateFxRateRequestSchema.parse({
        baseCurrency: 'USD',
        quoteCurrency: 'VND',
        rate: '0',
        effectiveDate: '2026-12-25',
      }),
    ).toThrow();

    expect(
      CreateFxRateRequestSchema.parse({
        baseCurrency: 'USD',
        quoteCurrency: 'VND',
        rate: '25400',
        effectiveDate: '2026-12-25',
      }).rate,
    ).toBe('25400');
  });
});
