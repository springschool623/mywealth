import { z } from 'zod';
import { CurrencyCodeSchema } from './decimal';

export const DashboardSummaryQuerySchema = z.object({
  currency: CurrencyCodeSchema.optional(),
});
export type DashboardSummaryQuery = z.infer<typeof DashboardSummaryQuerySchema>;

export const NetWorthHistoryRangeSchema = z.enum(['1m', '3m', '6m', '1y', 'all']).default('6m');
export const NetWorthHistoryQuerySchema = z.object({
  range: NetWorthHistoryRangeSchema.optional(),
  currency: CurrencyCodeSchema.optional(),
});
export type NetWorthHistoryQuery = z.infer<typeof NetWorthHistoryQuerySchema>;

export const ExportCsvModuleSchema = z.enum(['accounts', 'transactions', 'assets', 'liabilities']);
export const ExportCsvQuerySchema = z.object({
  module: ExportCsvModuleSchema,
});
export type ExportCsvQuery = z.infer<typeof ExportCsvQuerySchema>;

export interface BucketSummaryItemDto {
  amount: string;
  sharePct: string;
}

export interface DashboardWarningDto {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface DashboardSummaryDto {
  reportingCurrency: string;
  asOfDate: string;
  netWorth: string;
  totalAssets: string;
  totalLiabilities: string;
  breakdown: {
    cashTotal: string;
    manualAssetsTotal: string;
    portfolioTotal: string;
  };
  capitalBuckets: {
    EMERGENCY_SPENDING: BucketSummaryItemDto;
    LONG_TERM_INVESTMENT: BucketSummaryItemDto;
    TRADING: BucketSummaryItemDto;
  };
  monthlyCashFlow: {
    month: string;
    income: string;
    expense: string;
    savingsRatePct: string | null;
  };
  emergencyFundMonths: string | null;
  warnings: DashboardWarningDto[];
  source: 'CALCULATED';
}

export interface NetWorthSnapshotDto {
  snapshotDate: string;
  reportingCurrency: string;
  cashTotal: string;
  manualAssetsTotal: string;
  portfolioTotal: string;
  liabilitiesTotal: string;
  netWorth: string;
}
