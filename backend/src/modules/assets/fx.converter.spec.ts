import { convertCurrencyAmount, type FxRateCandidate } from './fx.converter';

describe('FX Converter (docs/01-CALCULATION-SPEC.md §6)', () => {
  const rates: FxRateCandidate[] = [
    {
      userId: null,
      baseCurrency: 'USD',
      quoteCurrency: 'VND',
      rate: '25000',
      effectiveDate: '2026-12-01',
      source: 'SYSTEM',
    },
    {
      userId: 'user-1',
      baseCurrency: 'USD',
      quoteCurrency: 'VND',
      rate: '25400',
      effectiveDate: '2026-12-01',
      source: 'MANUAL',
    },
    {
      userId: null,
      baseCurrency: 'USD',
      quoteCurrency: 'VND',
      rate: '26000',
      effectiveDate: '2026-12-30',
      source: 'SYSTEM',
    },
  ];

  it('returns identity conversion for matching currencies', () => {
    const res = convertCurrencyAmount('1500000', 'VND', 'VND', '2026-12-26', rates);
    expect(res.missingFxRate).toBe(false);
    expect(res.convertedAmount?.toFixed()).toBe('1500000');
    expect(res.rateUsed).toBe('1');
  });

  it('prefers latest effective_date <= as_of_date and user rate over system rate on tie', () => {
    const res = convertCurrencyAmount('100', 'USD', 'VND', '2026-12-26', rates);
    expect(res.missingFxRate).toBe(false);
    expect(res.rateUsed).toBe('25400');
    expect(res.convertedAmount?.toFixed()).toBe('2540000');
    expect(res.source).toBe('MANUAL');
  });

  it('supports inverse rate conversion when only quote->base exists', () => {
    const res = convertCurrencyAmount('2540000', 'VND', 'USD', '2026-12-26', rates);
    expect(res.missingFxRate).toBe(false);
    expect(res.convertedAmount?.toFixed()).toBe('100');
    expect(res.source).toBe('MANUAL_INVERSE');
  });

  it('returns missingFxRate: true instead of defaulting to 1', () => {
    const res = convertCurrencyAmount('500', 'EUR', 'VND', '2026-12-26', rates);
    expect(res.missingFxRate).toBe(true);
    expect(res.convertedAmount).toBeNull();
    expect(res.rateUsed).toBeNull();
  });
});
