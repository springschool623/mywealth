import type { MarketCategory } from '@mywealth/shared';
import { Injectable, Logger } from '@nestjs/common';
import Decimal from 'decimal.js';

export const MARKET_DATA_PROVIDER = Symbol('MARKET_DATA_PROVIDER');

export interface WatchlistInstrument {
  symbol: string;
  yahooSymbol: string;
  displayName: string;
  market: MarketCategory;
  currencyCode: string;
  basePrice: string;
  baseVolume: string;
  stepPatternPct: readonly string[];
}

export interface ProviderCandle {
  date: string; // YYYY-MM-DD
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}

export interface ProviderFetchResult {
  instrument: WatchlistInstrument;
  candles: ProviderCandle[];
  source: 'YAHOO_FINANCE' | 'LOCAL_FALLBACK';
  isFallback: boolean;
  asOf: string;
}

export interface MarketDataProvider {
  getWatchlist(): readonly WatchlistInstrument[];
  fetchCandles(symbol: string, days?: number): Promise<ProviderFetchResult>;
}

export const DEFAULT_WATCHLIST: readonly WatchlistInstrument[] = [
  {
    symbol: 'VNINDEX',
    yahooSymbol: '^VNINDEX',
    displayName: 'VN-Index',
    market: 'VN',
    currencyCode: 'VND',
    basePrice: '1255.00',
    baseVolume: '680000000',
    stepPatternPct: ['0.35', '-0.20', '0.45', '0.15', '-0.40', '0.60', '-0.10', '0.25'],
  },
  {
    symbol: 'FPT',
    yahooSymbol: 'FPT.VN',
    displayName: 'FPT Corporation',
    market: 'VN',
    currencyCode: 'VND',
    basePrice: '142500',
    baseVolume: '4200000',
    stepPatternPct: ['0.80', '0.50', '-0.35', '1.10', '-0.25', '0.65', '0.40', '-0.50'],
  },
  {
    symbol: 'VCB',
    yahooSymbol: 'VCB.VN',
    displayName: 'Vietcombank',
    market: 'VN',
    currencyCode: 'VND',
    basePrice: '92400',
    baseVolume: '1650000',
    stepPatternPct: ['-0.25', '0.15', '-0.40', '0.30', '-0.10', '-0.20', '0.35', '0.05'],
  },
  {
    symbol: 'HPG',
    yahooSymbol: 'HPG.VN',
    displayName: 'Hòa Phát Group',
    market: 'VN',
    currencyCode: 'VND',
    basePrice: '27100',
    baseVolume: '18500000',
    stepPatternPct: ['0.60', '-0.90', '1.20', '0.40', '-0.70', '0.85', '-0.30', '0.55'],
  },
  {
    symbol: 'VNM',
    yahooSymbol: 'VNM.VN',
    displayName: 'Vinamilk',
    market: 'VN',
    currencyCode: 'VND',
    basePrice: '64800',
    baseVolume: '2950000',
    stepPatternPct: ['-0.30', '-0.15', '0.10', '0.00', '-0.45', '0.25', '-0.20', '0.15'],
  },
  {
    symbol: 'SPY',
    yahooSymbol: 'SPY',
    displayName: 'SPDR S&P 500 ETF',
    market: 'US',
    currencyCode: 'USD',
    basePrice: '598.50',
    baseVolume: '45000000',
    stepPatternPct: ['0.40', '0.20', '-0.30', '0.55', '-0.15', '0.35', '0.10', '-0.20'],
  },
  {
    symbol: 'BTC-USD',
    yahooSymbol: 'BTC-USD',
    displayName: 'Bitcoin (USD)',
    market: 'CRYPTO',
    currencyCode: 'USD',
    basePrice: '94200.00',
    baseVolume: '28500000000',
    stepPatternPct: ['1.80', '-1.20', '2.10', '-0.80', '1.50', '-2.30', '1.10', '0.90'],
  },
  {
    symbol: 'XAU-USD',
    yahooSymbol: 'GC=F',
    displayName: 'Gold Spot/Futures (USD)',
    market: 'COMMODITY',
    currencyCode: 'USD',
    basePrice: '2645.00',
    baseVolume: '145000',
    stepPatternPct: ['0.25', '0.15', '-0.10', '0.45', '-0.20', '0.30', '0.05', '0.20'],
  },
];

function formatDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toSafeDecimal(raw: unknown): Decimal | null {
  if (raw === null || raw === undefined || typeof raw === 'boolean') {
    return null;
  }
  if (typeof raw === 'number' && !isFinite(raw)) {
    return null;
  }
  if (typeof raw === 'string' && raw.trim() === '') {
    return null;
  }
  try {
    const d = new Decimal(String(raw));
    return d.isFinite() ? d : null;
  } catch {
    return null;
  }
}

export function generateDeterministicFallbackCandles(
  instrument: WatchlistInstrument,
  days = 60,
): ProviderCandle[] {
  const safeDays = Math.max(5, Math.min(days, 180));
  const candles: ProviderCandle[] = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  let currentClose = new Decimal(instrument.basePrice);
  const baseVol = new Decimal(instrument.baseVolume);
  const hundred = new Decimal(100);
  const one = new Decimal(1);
  const spreadFactor = new Decimal('0.008');
  const openShift = new Decimal('0.003');
  const pattern = instrument.stepPatternPct;

  for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
    const candleDate = new Date(today.getTime() - offset * 86_400_000);
    const stepIndex = (safeDays - 1 - offset) % pattern.length;
    const pctStr = pattern[stepIndex] ?? '0';
    const pct = new Decimal(pctStr);

    const open = currentClose.mul(
      pct.gte(0) ? one.minus(openShift) : one.plus(openShift),
    );
    const close = currentClose.mul(one.plus(pct.div(hundred)));
    const highBase = close.gt(open) ? close : open;
    const lowBase = close.lt(open) ? close : open;
    const high = highBase.mul(one.plus(spreadFactor));
    const low = lowBase.mul(one.minus(spreadFactor));
    const volMultiplier = one.plus(
      new Decimal((stepIndex % 4) - 1).mul(new Decimal('0.08')),
    );
    const volume = baseVol.mul(volMultiplier);

    candles.push({
      date: formatDateIso(candleDate),
      open: open.toFixed(8, Decimal.ROUND_HALF_UP),
      high: high.toFixed(8, Decimal.ROUND_HALF_UP),
      low: low.toFixed(8, Decimal.ROUND_HALF_UP),
      close: close.toFixed(8, Decimal.ROUND_HALF_UP),
      volume: volume.toFixed(8, Decimal.ROUND_HALF_UP),
    });

    currentClose = close;
  }

  return candles;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

/**
 * Read-Only educational market data provider (Yahoo Finance daily OHLCV with deterministic LOCAL_FALLBACK).
 * Strictly informational — NOT personalized investment or buy/sell advice.
 */
@Injectable()
export class YahooWithFallbackMarketDataProvider implements MarketDataProvider {
  private readonly logger = new Logger(YahooWithFallbackMarketDataProvider.name);

  getWatchlist(): readonly WatchlistInstrument[] {
    return DEFAULT_WATCHLIST;
  }

  async fetchCandles(symbol: string, days = 60): Promise<ProviderFetchResult> {
    const upper = symbol.trim().toUpperCase();
    const instrument = DEFAULT_WATCHLIST.find((i) => i.symbol === upper);
    if (!instrument) {
      throw new Error(`UNKNOWN_WATCHLIST_SYMBOL:${upper}`);
    }

    const asOf = new Date().toISOString();
    const providerMode = (process.env.MARKET_PROVIDER_MODE ?? '').toLowerCase();

    if (providerMode !== 'fallback' && typeof fetch === 'function') {
      try {
        const range = days <= 30 ? '1mo' : days <= 90 ? '3mo' : '6mo';
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(instrument.yahooSymbol)}?interval=1d&range=${range}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const res = await fetch(url, {
            signal: controller.signal,
            headers: { 'User-Agent': 'MyWealth-ReadOnly-Educational/0.1' },
          });
          if (res.ok) {
            const payload = (await res.json()) as YahooChartResponse;
            const parsed = this.parseYahooPayload(payload);
            if (parsed.length >= 2) {
              return {
                instrument,
                candles: parsed.slice(-days),
                source: 'YAHOO_FINANCE',
                isFallback: false,
                asOf,
              };
            }
          }
        } finally {
          clearTimeout(timer);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Yahoo Finance unavailable for ${upper}, using LOCAL_FALLBACK: ${msg}`);
      }
    }

    return {
      instrument,
      candles: generateDeterministicFallbackCandles(instrument, days),
      source: 'LOCAL_FALLBACK',
      isFallback: true,
      asOf,
    };
  }

  private parseYahooPayload(payload: YahooChartResponse): ProviderCandle[] {
    const result = payload.chart?.result?.[0];
    const timestamps = result?.timestamp;
    const quote = result?.indicators?.quote?.[0];
    if (!timestamps || !quote) {
      return [];
    }

    const byDate = new Map<string, ProviderCandle>();
    for (let i = 0; i < timestamps.length; i += 1) {
      const ts = timestamps[i];
      if (typeof ts !== 'number' || !isFinite(ts)) continue;
      const open = toSafeDecimal(quote.open?.[i]);
      const high = toSafeDecimal(quote.high?.[i]);
      const low = toSafeDecimal(quote.low?.[i]);
      const close = toSafeDecimal(quote.close?.[i]);
      const volume = toSafeDecimal(quote.volume?.[i]) ?? new Decimal(0);
      if (!open || !high || !low || !close || close.lte(0)) continue;

      const dateStr = formatDateIso(new Date(ts * 1000));
      byDate.set(dateStr, {
        date: dateStr,
        open: open.toFixed(8, Decimal.ROUND_HALF_UP),
        high: high.toFixed(8, Decimal.ROUND_HALF_UP),
        low: low.toFixed(8, Decimal.ROUND_HALF_UP),
        close: close.toFixed(8, Decimal.ROUND_HALF_UP),
        volume: volume.toFixed(8, Decimal.ROUND_HALF_UP),
      });
    }

    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }
}
