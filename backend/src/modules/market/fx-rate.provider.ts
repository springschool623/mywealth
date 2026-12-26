import { Injectable, Logger } from '@nestjs/common';
import Decimal from 'decimal.js';

export const FX_RATE_PROVIDER = Symbol('FX_RATE_PROVIDER');

export interface FxRateQuote {
  baseCurrency: string;
  quoteCurrency: string;
  rate: string;
  effectiveDate: string; // YYYY-MM-DD
}

export interface FxProviderFetchResult {
  quotes: FxRateQuote[];
  source: 'OPEN_ER_API' | 'LOCAL_FALLBACK';
  isFallback: boolean;
  asOf: string;
}

export interface FxRateProvider {
  fetchQuotes(): Promise<FxProviderFetchResult>;
}

const FALLBACK_RATES_USD_BASE: Record<string, string> = {
  VND: '25400',
  EUR: '0.9250',
  SGD: '1.3450',
  JPY: '156.50',
  GBP: '0.7950',
};

function toSafePositiveDecimal(raw: unknown): Decimal | null {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null;
  if (typeof raw === 'number' && !isFinite(raw)) return null;
  if (typeof raw === 'string' && raw.trim() === '') return null;
  try {
    const d = new Decimal(String(raw));
    return d.isFinite() && d.gt(0) ? d : null;
  } catch {
    return null;
  }
}

function buildCrossQuotes(ratesPerUsd: Record<string, Decimal>, effectiveDate: string): FxRateQuote[] {
  const quotes: FxRateQuote[] = [];
  const vnd = ratesPerUsd.VND;
  const eur = ratesPerUsd.EUR;
  const sgd = ratesPerUsd.SGD;
  const jpy = ratesPerUsd.JPY;
  const gbp = ratesPerUsd.GBP;

  if (vnd) {
    quotes.push({
      baseCurrency: 'USD',
      quoteCurrency: 'VND',
      rate: vnd.toFixed(8, Decimal.ROUND_HALF_UP),
      effectiveDate,
    });
    if (eur) {
      quotes.push({
        baseCurrency: 'EUR',
        quoteCurrency: 'VND',
        rate: vnd.div(eur).toFixed(8, Decimal.ROUND_HALF_UP),
        effectiveDate,
      });
    }
    if (sgd) {
      quotes.push({
        baseCurrency: 'SGD',
        quoteCurrency: 'VND',
        rate: vnd.div(sgd).toFixed(8, Decimal.ROUND_HALF_UP),
        effectiveDate,
      });
    }
    if (jpy) {
      quotes.push({
        baseCurrency: 'JPY',
        quoteCurrency: 'VND',
        rate: vnd.div(jpy).toFixed(8, Decimal.ROUND_HALF_UP),
        effectiveDate,
      });
    }
    if (gbp) {
      quotes.push({
        baseCurrency: 'GBP',
        quoteCurrency: 'VND',
        rate: vnd.div(gbp).toFixed(8, Decimal.ROUND_HALF_UP),
        effectiveDate,
      });
    }
  }
  if (eur) {
    quotes.push({
      baseCurrency: 'EUR',
      quoteCurrency: 'USD',
      rate: new Decimal(1).div(eur).toFixed(8, Decimal.ROUND_HALF_UP),
      effectiveDate,
    });
  }
  return quotes;
}

interface OpenErResponse {
  result?: string;
  rates?: Record<string, unknown>;
}

/**
 * Fetches system reference FX rates (stored with userId = null so user MANUAL rates always take priority).
 * Strictly informational — falls back deterministically when offline or when FX_PROVIDER_MODE=fallback.
 */
@Injectable()
export class OpenErWithFallbackFxRateProvider implements FxRateProvider {
  private readonly logger = new Logger(OpenErWithFallbackFxRateProvider.name);

  async fetchQuotes(): Promise<FxProviderFetchResult> {
    const asOf = new Date().toISOString();
    const effectiveDate = asOf.slice(0, 10);
    const mode = (process.env.FX_PROVIDER_MODE ?? '').toLowerCase();

    if (mode !== 'fallback' && typeof fetch === 'function') {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const res = await fetch('https://open.er-api.com/v6/latest/USD', {
            signal: controller.signal,
            headers: { 'User-Agent': 'MyWealth-ReadOnly-Educational/0.1' },
          });
          if (res.ok) {
            const payload = (await res.json()) as OpenErResponse;
            if (payload.result === 'success' && payload.rates) {
              const parsed: Record<string, Decimal> = {};
              for (const code of ['VND', 'EUR', 'SGD', 'JPY', 'GBP']) {
                const d = toSafePositiveDecimal(payload.rates[code]);
                if (d) parsed[code] = d;
              }
              const quotes = buildCrossQuotes(parsed, effectiveDate);
              if (quotes.length > 0) {
                return { quotes, source: 'OPEN_ER_API', isFallback: false, asOf };
              }
            }
          }
        } finally {
          clearTimeout(timer);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`open.er-api.com unavailable, using LOCAL_FALLBACK FX rates: ${msg}`);
      }
    }

    const fallbackParsed: Record<string, Decimal> = {};
    for (const [code, val] of Object.entries(FALLBACK_RATES_USD_BASE)) {
      fallbackParsed[code] = new Decimal(val);
    }
    return {
      quotes: buildCrossQuotes(fallbackParsed, effectiveDate),
      source: 'LOCAL_FALLBACK',
      isFallback: true,
      asOf,
    };
  }
}
