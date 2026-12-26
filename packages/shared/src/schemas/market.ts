import { z } from 'zod';

export const MARKET_EDUCATIONAL_DISCLAIMER =
  'Thông tin tham khảo học tập — không phải khuyến nghị mua/bán cá nhân hóa.';

export const MarketCategorySchema = z.enum(['VN', 'US', 'CRYPTO', 'COMMODITY']);
export type MarketCategory = z.infer<typeof MarketCategorySchema>;

export const TrendDirectionSchema = z.enum(['UP', 'DOWN', 'SIDEWAYS']);
export type TrendDirection = z.infer<typeof TrendDirectionSchema>;

export const GetMarketTrendsQuerySchema = z.object({
  market: MarketCategorySchema.optional(),
  search: z.string().trim().max(30).optional(),
});
export type GetMarketTrendsQuery = z.infer<typeof GetMarketTrendsQuerySchema>;

export const GetMarketCandlesQuerySchema = z.object({
  days: z.coerce.number().int().min(5).max(180).optional().default(30),
});
export type GetMarketCandlesQuery = z.infer<typeof GetMarketCandlesQuerySchema>;

export const SyncMarketRequestSchema = z.object({
  symbols: z.array(z.string().trim().min(1).max(20)).max(20).optional(),
});
export type SyncMarketRequest = z.infer<typeof SyncMarketRequestSchema>;

export interface MarketTrendItemDto {
  symbol: string;
  displayName: string;
  market: MarketCategory;
  currencyCode: string;
  latestDate: string;
  latestClose: string;
  previousClose: string;
  changeAmount: string;
  changePct: string;
  volume: string;
  sma5: string | null;
  sma20: string | null;
  volatilityPct: string;
  direction: TrendDirection;
  source: string;
  asOf: string;
}

export interface MarketTrendsResponseDto {
  items: MarketTrendItemDto[];
  source: string;
  asOf: string;
  isFallback: boolean;
  disclaimer: string;
}

export interface MarketCandleDto {
  date: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  sma5: string | null;
  sma20: string | null;
}

export interface MarketCandlesResponseDto {
  symbol: string;
  displayName: string;
  market: MarketCategory;
  currencyCode: string;
  candles: MarketCandleDto[];
  source: string;
  asOf: string;
  isFallback: boolean;
  disclaimer: string;
}

export interface MarketDigestHighlightItem {
  symbol: string;
  changePct: string;
}

export interface MarketDailyDigestDto {
  digestDate: string;
  marketBreadth: {
    up: number;
    down: number;
    flat: number;
    total: number;
  };
  avgChangePct: string;
  topGainer: MarketDigestHighlightItem | null;
  topLoser: MarketDigestHighlightItem | null;
  summaryText: string;
  highlights: string[];
  source: string;
  asOf: string;
  isFallback: boolean;
  disclaimer: string;
}

export interface MarketSyncResponseDto {
  syncedSymbols: string[];
  candlesUpserted: number;
  source: string;
  isFallback: boolean;
  asOf: string;
  disclaimer: string;
}
