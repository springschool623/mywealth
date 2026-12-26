import { describe, expect, it } from 'vitest';
import {
  TriggerMarketSyncRequestSchema,
  UpdateMarketSyncConfigRequestSchema,
} from '../schemas/market-sync';

describe('market-sync schemas', () => {
  it('validates cron sync configuration and threshold bounds', () => {
    expect(
      UpdateMarketSyncConfigRequestSchema.parse({
        isEnabled: true,
        intervalMinutes: 60,
        syncMarketPrices: true,
        syncFxRates: true,
        volatilityAlertThresholdPct: '3.5',
      }),
    ).toEqual({
      isEnabled: true,
      intervalMinutes: 60,
      syncMarketPrices: true,
      syncFxRates: true,
      volatilityAlertThresholdPct: '3.5',
    });

    expect(() =>
      UpdateMarketSyncConfigRequestSchema.parse({
        isEnabled: true,
        intervalMinutes: 10,
        syncMarketPrices: true,
        syncFxRates: true,
        volatilityAlertThresholdPct: '3',
      }),
    ).toThrow();

    expect(() =>
      UpdateMarketSyncConfigRequestSchema.parse({
        isEnabled: true,
        intervalMinutes: 60,
        syncMarketPrices: true,
        syncFxRates: true,
        volatilityAlertThresholdPct: '101',
      }),
    ).toThrow();
  });

  it('validates optional manual trigger overrides', () => {
    expect(TriggerMarketSyncRequestSchema.parse({})).toEqual({});
    expect(
      TriggerMarketSyncRequestSchema.parse({ syncMarketPrices: false, syncFxRates: true }),
    ).toEqual({ syncMarketPrices: false, syncFxRates: true });
  });
});
