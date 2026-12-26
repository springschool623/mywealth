import Decimal from 'decimal.js';
import { z } from 'zod';
import { PositiveDecimalStringSchema } from './decimal';

export const SyncTriggerTypeSchema = z.enum(['CRON', 'MANUAL']);
export type SyncTriggerType = z.infer<typeof SyncTriggerTypeSchema>;

export const SyncRunStatusSchema = z.enum(['SUCCESS', 'PARTIAL', 'FAILED']);
export type SyncRunStatus = z.infer<typeof SyncRunStatusSchema>;

export const UpdateMarketSyncConfigRequestSchema = z.object({
  isEnabled: z.boolean(),
  intervalMinutes: z.coerce.number().int().min(15).max(1440),
  syncMarketPrices: z.boolean(),
  syncFxRates: z.boolean(),
  volatilityAlertThresholdPct: PositiveDecimalStringSchema.refine(
    (val) => new Decimal(val).lte(new Decimal(100)),
    { message: 'Ngưỡng cảnh báo biến động không được vượt quá 100%' },
  ),
});
export type UpdateMarketSyncConfigRequest = z.infer<typeof UpdateMarketSyncConfigRequestSchema>;

export const TriggerMarketSyncRequestSchema = z.object({
  syncMarketPrices: z.boolean().optional(),
  syncFxRates: z.boolean().optional(),
});
export type TriggerMarketSyncRequest = z.infer<typeof TriggerMarketSyncRequestSchema>;

export interface MarketSyncConfigDto {
  isEnabled: boolean;
  intervalMinutes: number;
  syncMarketPrices: boolean;
  syncFxRates: boolean;
  volatilityAlertThresholdPct: string;
  lastRunAt: string | null;
  updatedAt: string | null;
}

export interface VolatilityAlertItemDto {
  symbol: string;
  displayName: string;
  changePct: string;
  thresholdPct: string;
  direction: 'UP' | 'DOWN';
  latestClose: string;
  currencyCode: string;
  source: string;
  message: string;
}

export interface MarketSyncRunDto {
  id: string;
  triggerType: SyncTriggerType;
  status: SyncRunStatus;
  marketSymbolsSynced: number;
  fxRatesSynced: number;
  marketSource: string | null;
  fxSource: string | null;
  volatilityAlerts: VolatilityAlertItemDto[];
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface MarketSyncStatusResponseDto {
  config: MarketSyncConfigDto;
  cronEnabledOnServer: boolean;
  runs: MarketSyncRunDto[];
  latestVolatilityAlerts: VolatilityAlertItemDto[];
  disclaimer: string;
}
