import { z } from 'zod';
import {
  CurrencyCodeSchema,
  IsoDateSchema,
  NonNegativeDecimalStringSchema,
  PositiveDecimalStringSchema,
} from './decimal';

export const InstrumentAssetClassSchema = z.enum([
  'STOCK',
  'ETF',
  'MUTUAL_FUND',
  'BOND',
  'CRYPTO',
  'COMMODITY',
]);
export const CreatePortfolioRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  baseCurrency: CurrencyCodeSchema,
  description: z.string().trim().max(500).nullable().optional(),
});
export type CreatePortfolioRequest = z.infer<typeof CreatePortfolioRequestSchema>;

export const CreateInstrumentRequestSchema = z.object({
  symbol: z.string().trim().min(1).max(32).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(1).max(120),
  assetClass: InstrumentAssetClassSchema,
  exchange: z.string().trim().max(40).nullable().optional(),
  currencyCode: CurrencyCodeSchema,
  quantityPrecision: z.number().int().min(0).max(8).default(0),
});
export type CreateInstrumentRequest = z.infer<typeof CreateInstrumentRequestSchema>;

export const BatchPriceUpdateRequestSchema = z.object({
  priceDate: IsoDateSchema,
  items: z
    .array(
      z.object({
        instrumentId: z.string().uuid(),
        price: PositiveDecimalStringSchema,
      }),
    )
    .min(1),
});
export type BatchPriceUpdateRequest = z.infer<typeof BatchPriceUpdateRequestSchema>;

export const InvestmentTxnTypeSchema = z.enum([
  'BUY',
  'SELL',
  'DEPOSIT',
  'WITHDRAWAL',
  'FEE',
  'DIVIDEND',
]);
export const CreateInvestmentTxnRequestSchema = z.object({
  portfolioId: z.string().uuid(),
  instrumentId: z.string().uuid().nullable().optional(),
  txnType: InvestmentTxnTypeSchema,
  quantity: NonNegativeDecimalStringSchema.default('0'),
  unitPrice: NonNegativeDecimalStringSchema.default('0'),
  feeAmount: NonNegativeDecimalStringSchema.default('0'),
  totalAmount: NonNegativeDecimalStringSchema.optional(),
  currencyCode: CurrencyCodeSchema,
  txnDate: IsoDateSchema,
  note: z.string().trim().max(500).nullable().optional(),
});
export type CreateInvestmentTxnRequest = z.infer<typeof CreateInvestmentTxnRequestSchema>;

export const GoalTypeSchema = z.enum(['EMERGENCY_FUND', 'HOME', 'EDUCATION', 'RETIREMENT', 'OTHER']);
export const CreateGoalRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  goalType: GoalTypeSchema,
  targetAmount: PositiveDecimalStringSchema,
  currentAmount: NonNegativeDecimalStringSchema.default('0'),
  currencyCode: CurrencyCodeSchema,
  targetDate: IsoDateSchema,
  inflationAssumptionPct: NonNegativeDecimalStringSchema.nullable().optional(),
});
export type CreateGoalRequest = z.infer<typeof CreateGoalRequestSchema>;

export const CreateGoalContributionRequestSchema = z.object({
  amount: PositiveDecimalStringSchema,
  contributionDate: IsoDateSchema,
  note: z.string().trim().max(300).nullable().optional(),
});
export type CreateGoalContributionRequest = z.infer<typeof CreateGoalContributionRequestSchema>;

export const SimulateGoalRequestSchema = z.object({
  monthlyContribution: NonNegativeDecimalStringSchema,
  annualReturnAssumptionPct: NonNegativeDecimalStringSchema,
  inflationAssumptionPct: NonNegativeDecimalStringSchema.default('0'),
  months: z.number().int().min(1).max(600),
});
export type SimulateGoalRequest = z.infer<typeof SimulateGoalRequestSchema>;

export const ImportPreviewRequestSchema = z.object({
  accountId: z.string().uuid(),
  filename: z.string().trim().min(1).max(200),
  csvContent: z.string().min(1),
});
export type ImportPreviewRequest = z.infer<typeof ImportPreviewRequestSchema>;

export interface PortfolioDto {
  id: string;
  name: string;
  baseCurrency: string;
  costBasisMethod: 'WAC';
  description: string | null;
  createdAt: string;
}

export interface InstrumentDto {
  id: string;
  symbol: string;
  name: string;
  assetClass: string;
  exchange: string | null;
  currencyCode: string;
  quantityPrecision: number;
  latestPrice: string | null;
  latestPriceDate: string | null;
  priceSource: string;
}

export interface HoldingDto {
  instrumentId: string;
  symbol: string;
  name: string;
  currencyCode: string;
  quantity: string;
  avgCost: string;
  totalCost: string;
  latestPrice: string;
  marketValue: string;
  unrealizedPnl: string;
  realizedPnlCum: string;
  dividendsCum: string;
  priceSource: string;
  priceAsOf: string;
}

export interface InvestmentTxnDto {
  id: string;
  portfolioId: string;
  instrumentId: string | null;
  symbol: string | null;
  txnType: string;
  quantity: string;
  unitPrice: string;
  feeAmount: string;
  totalAmount: string;
  currencyCode: string;
  txnDate: string;
  note: string | null;
}

export interface FinancialGoalDto {
  id: string;
  name: string;
  goalType: string;
  targetAmount: string;
  currentAmount: string;
  progressPct: string;
  currencyCode: string;
  targetDate: string;
  inflationAssumptionPct: string | null;
}

export interface GoalSimulationResultDto {
  hypothetical: true;
  months: number;
  startingAmount: string;
  monthlyContribution: string;
  annualReturnAssumptionPct: string;
  inflationAssumptionPct: string;
  projectedNominalValue: string;
  projectedRealValue: string;
  reachesTarget: boolean;
}

export interface ImportPreviewRowDto {
  rowIndex: number;
  transactionDate: string;
  type: 'INCOME' | 'EXPENSE';
  amount: string;
  feeAmount: string;
  note: string;
  fingerprint: string;
  duplicate: boolean;
}

export interface ImportBatchDto {
  id: string;
  module: string;
  filename: string;
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  status: string;
  previewRows: ImportPreviewRowDto[];
  createdAt: string;
}
