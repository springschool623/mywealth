import { z } from 'zod';

export const UserRoleSchema = z.enum(['USER', 'ADMIN']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const CapitalBucketSchema = z.enum([
  'EMERGENCY_SPENDING',
  'LONG_TERM_INVESTMENT',
  'TRADING',
]);
export type CapitalBucket = z.infer<typeof CapitalBucketSchema>;

export const AccountTypeSchema = z.enum(['CASH', 'BANK', 'E_WALLET', 'BROKER_CASH']);
export type AccountType = z.infer<typeof AccountTypeSchema>;

export const CategoryKindSchema = z.enum(['INCOME', 'EXPENSE']);
export type CategoryKind = z.infer<typeof CategoryKindSchema>;

export const FinanceTransactionTypeSchema = z.enum([
  'INCOME',
  'EXPENSE',
  'TRANSFER_IN',
  'TRANSFER_OUT',
  'ADJUSTMENT',
]);
export type FinanceTransactionType = z.infer<typeof FinanceTransactionTypeSchema>;

export const AdjustmentDirectionSchema = z.enum(['IN', 'OUT']);
export type AdjustmentDirection = z.infer<typeof AdjustmentDirectionSchema>;

export const DataSourceSchema = z.enum([
  'MANUAL',
  'CSV_IMPORT',
  'RECURRING',
  'IMPORTED',
  'CALCULATED',
]);
export type DataSource = z.infer<typeof DataSourceSchema>;

// Strictly excludes CASH/BANK to enforce Net Worth SSOT (no double-counting with financial_accounts)
export const AssetTypeSchema = z.enum([
  'GOLD_COMMODITY',
  'REAL_ESTATE',
  'VEHICLE',
  'OTHER',
]);
export type AssetType = z.infer<typeof AssetTypeSchema>;

export const LiabilityTypeSchema = z.enum([
  'CREDIT_CARD',
  'PERSONAL_LOAN',
  'MORTGAGE',
  'OTHER',
]);
export type LiabilityType = z.infer<typeof LiabilityTypeSchema>;

export const TradeModeSchema = z.enum(['PAPER', 'REAL']);
export type TradeMode = z.infer<typeof TradeModeSchema>;

export const TradeStatusSchema = z.enum(['OPEN', 'CLOSED', 'CANCELLED']);
export type TradeStatus = z.infer<typeof TradeStatusSchema>;

export const TradeDirectionSchema = z.enum(['LONG', 'SHORT']);
export type TradeDirection = z.infer<typeof TradeDirectionSchema>;

export const TradeMarketSchema = z.enum([
  'VN_STOCK',
  'CRYPTO',
  'FOREX',
  'COMMODITY',
  'OTHER',
]);
export type TradeMarket = z.infer<typeof TradeMarketSchema>;

export const RiskSeveritySchema = z.enum(['INFO', 'WARNING', 'CRITICAL']);
export type RiskSeverity = z.infer<typeof RiskSeveritySchema>;
