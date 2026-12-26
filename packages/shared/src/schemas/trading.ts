import { z } from 'zod';
import {
  RiskSeveritySchema,
  TradeDirectionSchema,
  TradeMarketSchema,
  TradeModeSchema,
  TradeStatusSchema,
  type RiskSeverity,
  type TradeDirection,
  type TradeMarket,
  type TradeMode,
  type TradeStatus,
} from '../enums/index';
import {
  CurrencyCodeSchema,
  DecimalStringSchema,
  NonNegativeDecimalStringSchema,
  PositiveDecimalStringSchema,
} from './decimal';

export const PositionSizeCalculateRequestSchema = z
  .object({
    tradingCapital: PositiveDecimalStringSchema,
    riskPct: PositiveDecimalStringSchema,
    direction: TradeDirectionSchema,
    entryPrice: PositiveDecimalStringSchema,
    stopLoss: PositiveDecimalStringSchema,
    takeProfit: PositiveDecimalStringSchema.nullable().optional(),
    lotSize: PositiveDecimalStringSchema.optional(),
    quantityPrecision: z.number().int().min(0).max(8).optional(),
  });
export type PositionSizeCalculateRequest = z.infer<typeof PositionSizeCalculateRequestSchema>;

export interface PositionSizeCalculateResultDto {
  riskAmount: string;
  stopDistance: string;
  maxQuantity: string;
  actualRisk: string;
  actualRiskPct: string;
  positionValue: string;
  exceedsCapital: boolean;
  maxQuantityByCapital: string;
  riskRewardRatio: string | null;
  warnings: string[];
}

export const CreateStrategyRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).nullable().optional(),
  marketFocus: z.string().trim().max(80).nullable().optional(),
  checklistTemplate: z.array(z.string().trim().min(1).max(200)).default([]),
});
export type CreateStrategyRequest = z.infer<typeof CreateStrategyRequestSchema>;

export const ListTradesQuerySchema = z.object({
  mode: TradeModeSchema,
  status: TradeStatusSchema.optional(),
});
export type ListTradesQuery = z.infer<typeof ListTradesQuerySchema>;

export const CreateTradeRequestSchema = z.object({
  mode: TradeModeSchema,
  accountId: z.string().uuid().nullable().optional(),
  strategyId: z.string().uuid().nullable().optional(),
  symbol: z.string().trim().min(1).max(32).transform((s) => s.toUpperCase()),
  market: TradeMarketSchema,
  direction: TradeDirectionSchema,
  currencyCode: CurrencyCodeSchema,
  quantity: PositiveDecimalStringSchema,
  entryPrice: PositiveDecimalStringSchema,
  stopLoss: PositiveDecimalStringSchema.nullable().optional(),
  takeProfit: PositiveDecimalStringSchema.nullable().optional(),
  fees: NonNegativeDecimalStringSchema.default('0'),
  openedAt: z.string().optional(),
  entryReason: z.string().trim().max(1000).nullable().optional(),
  tradingCapitalSnapshot: PositiveDecimalStringSchema.optional(),
});
export type CreateTradeRequest = z.infer<typeof CreateTradeRequestSchema>;

export const CloseTradeRequestSchema = z.object({
  exitPrice: PositiveDecimalStringSchema,
  fees: NonNegativeDecimalStringSchema.optional(),
  closedAt: z.string().optional(),
  exitReason: z.string().trim().max(1000).nullable().optional(),
});
export type CloseTradeRequest = z.infer<typeof CloseTradeRequestSchema>;

export const ChecklistItemSchema = z.object({
  label: z.string().trim().min(1).max(200),
  checked: z.boolean(),
});

export const UpsertTradeReviewRequestSchema = z.object({
  preTradeChecklist: z.array(ChecklistItemSchema).default([]),
  emotionBefore: z.string().trim().max(100).nullable().optional(),
  emotionAfter: z.string().trim().max(100).nullable().optional(),
  followedPlan: z.boolean().nullable().optional(),
  disciplineScore: z.number().int().min(1).max(5).nullable().optional(),
  lessonLearned: z.string().trim().max(2000).nullable().optional(),
  mistakeTagIds: z.array(z.string().uuid()).default([]),
});
export type UpsertTradeReviewRequest = z.infer<typeof UpsertTradeReviewRequestSchema>;

export const MistakeTagCategorySchema = z.enum(['PSYCHOLOGY', 'EXECUTION', 'RISK', 'SETUP']);
export const CreateMistakeTagRequestSchema = z.object({
  name: z.string().trim().min(1).max(80),
  category: MistakeTagCategorySchema,
  description: z.string().trim().max(300).nullable().optional(),
});
export type CreateMistakeTagRequest = z.infer<typeof CreateMistakeTagRequestSchema>;

export const TradingAnalyticsQuerySchema = z.object({
  mode: TradeModeSchema,
  initialCapital: PositiveDecimalStringSchema.optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});
export type TradingAnalyticsQuery = z.infer<typeof TradingAnalyticsQuerySchema>;

export const UpsertRiskProfileRequestSchema = z.object({
  maxTradingAllocationPct: PositiveDecimalStringSchema,
  maxRiskPerTradePct: PositiveDecimalStringSchema,
  maxPortfolioDrawdownPct: PositiveDecimalStringSchema,
  maxDailyLossPct: PositiveDecimalStringSchema,
  maxConsecutiveLosses: z.number().int().min(1).max(50),
  defaultPaperCapital: PositiveDecimalStringSchema,
});
export type UpsertRiskProfileRequest = z.infer<typeof UpsertRiskProfileRequestSchema>;

export const RiskScopeSchema = z.enum(['REAL', 'PAPER', 'ALL']);
export const UpdateRiskRuleRequestSchema = z.object({
  thresholdValue: DecimalStringSchema.optional(),
  scope: RiskScopeSchema.optional(),
  isEnabled: z.boolean().optional(),
  description: z.string().trim().max(300).nullable().optional(),
});
export type UpdateRiskRuleRequest = z.infer<typeof UpdateRiskRuleRequestSchema>;

export const PlaybookNoteTypeSchema = z.enum([
  'SETUP',
  'RISK_CONCEPT',
  'MARKET_OBSERVATION',
  'REVIEW_SUMMARY',
]);
export const CreatePlaybookNoteRequestSchema = z.object({
  strategyId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(160),
  noteType: PlaybookNoteTypeSchema,
  contentMd: z.string().min(1).max(50000),
  tags: z.array(z.string().trim().min(1).max(40)).default([]),
  isPinned: z.boolean().default(false),
  linkedTradeIds: z.array(z.string().uuid()).default([]),
});
export type CreatePlaybookNoteRequest = z.infer<typeof CreatePlaybookNoteRequestSchema>;

export const UpdatePlaybookNoteRequestSchema = z.object({
  strategyId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(160).optional(),
  noteType: PlaybookNoteTypeSchema.optional(),
  contentMd: z.string().min(1).max(50000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).optional(),
  isPinned: z.boolean().optional(),
  linkedTradeIds: z.array(z.string().uuid()).optional(),
});
export type UpdatePlaybookNoteRequest = z.infer<typeof UpdatePlaybookNoteRequestSchema>;

export interface TradingStrategyDto {
  id: string;
  name: string;
  description: string | null;
  marketFocus: string | null;
  checklistTemplate: string[];
  isActive: boolean;
  createdAt: string;
}

export interface MistakeTagDto {
  id: string;
  name: string;
  category: string;
  description: string | null;
  isSystem: boolean;
}

export interface TradeReviewDto {
  preTradeChecklist: { label: string; checked: boolean }[];
  emotionBefore: string | null;
  emotionAfter: string | null;
  followedPlan: boolean | null;
  disciplineScore: number | null;
  lessonLearned: string | null;
  reviewedAt: string | null;
  mistakeTags: MistakeTagDto[];
}

export interface TradeDto {
  id: string;
  accountId: string | null;
  strategyId: string | null;
  strategyName: string | null;
  mode: TradeMode;
  status: TradeStatus;
  symbol: string;
  market: TradeMarket;
  direction: TradeDirection;
  currencyCode: string;
  quantity: string;
  entryPrice: string;
  exitPrice: string | null;
  stopLoss: string | null;
  takeProfit: string | null;
  fees: string;
  plannedRiskAmount: string | null;
  netPnl: string | null;
  rMultiple: string | null;
  openedAt: string;
  closedAt: string | null;
  entryReason: string | null;
  exitReason: string | null;
  review: TradeReviewDto | null;
}

export interface EquityPointDto {
  index: number;
  tradeId: string;
  symbol: string;
  closedAt: string;
  netPnl: string;
  equity: string;
  drawdownAbs: string;
  drawdownPct: string;
}

export interface MistakeTagStatDto {
  tagId: string;
  name: string;
  tradeCount: number;
  netPnlSum: string;
  avgRMultiple: string | null;
}

export interface TradingAnalyticsDto {
  mode: TradeMode;
  initialCapital: string;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRatePct: string;
  totalNetPnl: string;
  grossProfit: string;
  grossLossAbs: string;
  avgWin: string;
  avgLoss: string;
  profitFactor: string | null;
  expectancy: string;
  maxDrawdownAbs: string;
  maxDrawdownPct: string;
  equityCurve: EquityPointDto[];
  mistakeTagStats: MistakeTagStatDto[];
  followedPlanStats: {
    followedCount: number;
    followedNetPnl: string;
    brokenCount: number;
    brokenNetPnl: string;
  };
}

export interface RiskProfileDto {
  maxTradingAllocationPct: string;
  maxRiskPerTradePct: string;
  maxPortfolioDrawdownPct: string;
  maxDailyLossPct: string;
  maxConsecutiveLosses: number;
  defaultPaperCapital: string;
  updatedAt: string;
  isLearningExample: true;
}

export interface RiskRuleDto {
  id: string;
  ruleType: string;
  thresholdValue: string;
  scope: string;
  isEnabled: boolean;
  description: string | null;
  updatedAt: string;
}

export interface RiskAlertDto {
  id: string;
  riskRuleId: string | null;
  tradeId: string | null;
  severity: RiskSeverity;
  alertType: string;
  message: string;
  contextJson: Record<string, unknown>;
  acknowledgedAt: string | null;
  createdAt: string;
}

export interface PlaybookNoteDto {
  id: string;
  strategyId: string | null;
  strategyName: string | null;
  title: string;
  noteType: string;
  contentMd: string;
  tags: string[];
  isPinned: boolean;
  linkedTradeIds: string[];
  createdAt: string;
  updatedAt: string;
}

export { RiskSeveritySchema };
