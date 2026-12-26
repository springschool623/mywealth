import { z } from 'zod';
import { TradeModeSchema, type TradeMode } from '../enums/index';
import { CurrencyCodeSchema } from './decimal';

export const AI_ASSISTANT_DISCLAIMER =
  'Trợ lý AI chỉ đọc và giải thích dữ liệu của chính bạn — không phải lời khuyên đầu tư hay khuyến nghị mua/bán cá nhân hóa.';

export const AiInsightCategorySchema = z.enum(['CASH_FLOW', 'RISK', 'TRADING', 'GENERAL']);
export type AiInsightCategory = z.infer<typeof AiInsightCategorySchema>;

export const AiInsightSeveritySchema = z.enum(['INFO', 'POSITIVE', 'WARNING']);
export type AiInsightSeverity = z.infer<typeof AiInsightSeveritySchema>;

export const UpdateAiConsentRequestSchema = z.object({
  isEnabled: z.boolean(),
  allowCashFlow: z.boolean(),
  allowRisk: z.boolean(),
  allowTrading: z.boolean(),
});
export type UpdateAiConsentRequest = z.infer<typeof UpdateAiConsentRequestSchema>;

export const AiInsightsQuerySchema = z.object({
  tradingMode: TradeModeSchema.optional().default('PAPER'),
  currency: CurrencyCodeSchema.optional(),
});
export type AiInsightsQuery = z.infer<typeof AiInsightsQuerySchema>;

export const AiAskRequestSchema = z.object({
  question: z.string().trim().min(2).max(500),
  tradingMode: TradeModeSchema.optional().default('PAPER'),
  currency: CurrencyCodeSchema.optional(),
});
export type AiAskRequest = z.infer<typeof AiAskRequestSchema>;

export interface AiConsentDto {
  isEnabled: boolean;
  allowCashFlow: boolean;
  allowRisk: boolean;
  allowTrading: boolean;
  providerMode: string;
  consentedAt: string | null;
  revokedAt: string | null;
  updatedAt: string | null;
}

export interface AiMetricItemDto {
  label: string;
  value: string;
}

export interface AiInsightCardDto {
  id: string;
  category: AiInsightCategory;
  severity: AiInsightSeverity;
  title: string;
  summary: string;
  metrics: AiMetricItemDto[];
  formulaNote: string | null;
}

export interface AiInsightsResponseDto {
  providerId: string;
  isExternal: boolean;
  tradingMode: TradeMode;
  scopesUsed: AiInsightCategory[];
  asOf: string;
  insights: AiInsightCardDto[];
  disclaimer: string;
}

export interface AiAskResponseDto {
  providerId: string;
  isExternal: boolean;
  tradingMode: TradeMode;
  scopesUsed: AiInsightCategory[];
  question: string;
  answer: string;
  refused: boolean;
  citations: AiMetricItemDto[];
  asOf: string;
  disclaimer: string;
}
