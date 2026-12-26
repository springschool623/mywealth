import { z } from 'zod';

export const SAAS_SANDBOX_DISCLAIMER =
  'Chế độ SANDBOX / DEMO: Chưa thu phí thật và không xử lý thanh toán thực tế. Vui lòng hoàn tất rà soát pháp lý VN trước khi mở SaaS công khai.';

export const PlanTierSchema = z.enum(['FREE', 'PRO', 'TEAM']);
export type PlanTier = z.infer<typeof PlanTierSchema>;

export const BillingCycleSchema = z.enum(['MONTHLY', 'YEARLY']);
export type BillingCycle = z.infer<typeof BillingCycleSchema>;

export const SwitchSaasPlanRequestSchema = z.object({
  planTier: PlanTierSchema,
  billingCycle: BillingCycleSchema.default('MONTHLY'),
});
export type SwitchSaasPlanRequest = z.infer<typeof SwitchSaasPlanRequestSchema>;

export interface PlanCatalogItemDto {
  tier: PlanTier;
  name: string;
  monthlyPriceVnd: string;
  yearlyPriceVnd: string;
  maxAccounts: number;
  maxPortfolios: number;
  maxBacktestsPerDay: number;
  aiAssistantEnabled: boolean;
  description: string;
  isSandboxDemo: true;
}

export interface UserSubscriptionDto {
  id: string;
  planTier: PlanTier;
  status: string;
  billingCycle: BillingCycle;
  maxAccounts: number;
  maxPortfolios: number;
  maxBacktestsPerDay: number;
  aiAssistantEnabled: boolean;
  startedAt: string;
  updatedAt: string;
}

export interface SaasUsageDto {
  accountsUsed: number;
  portfoliosUsed: number;
  backtestsToday: number;
}

export interface LegalChecklistItemDto {
  id: string;
  category: string;
  title: string;
  status: 'IMPLEMENTED' | 'REQUIRED_BEFORE_PUBLIC';
  reference: string;
}

export interface SaasStatusResponseDto {
  subscription: UserSubscriptionDto;
  usage: SaasUsageDto;
  catalog: PlanCatalogItemDto[];
  legalChecklist: LegalChecklistItemDto[];
  disclaimer: string;
}
