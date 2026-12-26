import Decimal from 'decimal.js';

export interface FxRateCandidate {
  userId: string | null;
  baseCurrency: string;
  quoteCurrency: string;
  rate: string | Decimal;
  effectiveDate: Date | string;
  source: string;
}

export interface FxConversionResult {
  convertedAmount: Decimal | null;
  rateUsed: string | null;
  rateDate: string | null;
  source: string | null;
  missingFxRate: boolean;
}

function toDateOnly(value: Date | string): string {
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

function pickBestRate(
  candidates: readonly FxRateCandidate[],
  base: string,
  quote: string,
  cutoffDate: string,
): FxRateCandidate | null {
  const filtered = candidates.filter((c) => {
    const cBase = c.baseCurrency.trim().toUpperCase();
    const cQuote = c.quoteCurrency.trim().toUpperCase();
    const cDate = toDateOnly(c.effectiveDate);
    return cBase === base && cQuote === quote && cDate <= cutoffDate;
  });

  if (filtered.length === 0) {
    return null;
  }

  // Latest effective_date wins; user-owned rate overrides system rate (userId === null) on tie
  filtered.sort((a, b) => {
    const da = toDateOnly(a.effectiveDate);
    const db = toDateOnly(b.effectiveDate);
    if (da !== db) {
      return db.localeCompare(da);
    }
    const aUser = a.userId !== null ? 1 : 0;
    const bUser = b.userId !== null ? 1 : 0;
    return bUser - aUser;
  });

  return filtered[0] ?? null;
}

/**
 * Pure decimal.js FX conversion per docs/01-CALCULATION-SPEC.md §6.
 * Never assumes rate = 1 when missing.
 */
export function convertCurrencyAmount(
  amount: string | Decimal,
  fromCurrency: string,
  toCurrency: string,
  asOfDate: Date | string,
  rates: readonly FxRateCandidate[],
): FxConversionResult {
  const amt = amount instanceof Decimal ? amount : new Decimal(amount.toString());
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();
  const cutoffDate = toDateOnly(asOfDate);

  if (from === to) {
    return {
      convertedAmount: amt,
      rateUsed: '1',
      rateDate: cutoffDate,
      source: 'IDENTITY',
      missingFxRate: false,
    };
  }

  const direct = pickBestRate(rates, from, to, cutoffDate);
  if (direct) {
    const rate = new Decimal(direct.rate.toString());
    if (rate.gt(0)) {
      return {
        convertedAmount: amt.times(rate),
        rateUsed: rate.toFixed(),
        rateDate: toDateOnly(direct.effectiveDate),
        source: direct.source,
        missingFxRate: false,
      };
    }
  }

  const inverse = pickBestRate(rates, to, from, cutoffDate);
  if (inverse) {
    const invRate = new Decimal(inverse.rate.toString());
    if (invRate.gt(0)) {
      const effectiveRate = new Decimal(1).div(invRate);
      return {
        convertedAmount: amt.div(invRate),
        rateUsed: effectiveRate.toFixed(8, Decimal.ROUND_HALF_UP),
        rateDate: toDateOnly(inverse.effectiveDate),
        source: `${inverse.source}_INVERSE`,
        missingFxRate: false,
      };
    }
  }

  return {
    convertedAmount: null,
    rateUsed: null,
    rateDate: null,
    source: null,
    missingFxRate: true,
  };
}
