import {
  SAAS_SANDBOX_DISCLAIMER,
  type BillingCycle,
  type LegalChecklistItemDto,
  type PlanCatalogItemDto,
  type PlanTier,
  type SaasStatusResponseDto,
  type SwitchSaasPlanRequest,
  type UserSubscriptionDto,
} from '@mywealth/shared';
import { Injectable } from '@nestjs/common';
import type { UserSubscription } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

export const SAAS_PLAN_CATALOG: readonly PlanCatalogItemDto[] = [
  {
    tier: 'FREE',
    name: 'Personal Free (SANDBOX)',
    monthlyPriceVnd: '0',
    yearlyPriceVnd: '0',
    maxAccounts: 5,
    maxPortfolios: 2,
    maxBacktestsPerDay: 10,
    aiAssistantEnabled: true,
    description: 'Dành cho quản lý tài chính cá nhân, 3 vùng vốn và học tập Trading cơ bản.',
    isSandboxDemo: true,
  },
  {
    tier: 'PRO',
    name: 'Disciplined Pro (SANDBOX)',
    monthlyPriceVnd: '99000',
    yearlyPriceVnd: '990000',
    maxAccounts: 25,
    maxPortfolios: 10,
    maxBacktestsPerDay: 100,
    aiAssistantEnabled: true,
    description: 'Mở rộng số tài khoản, danh mục đầu tư WAC và giới hạn chạy backtesting mỗi ngày.',
    isSandboxDemo: true,
  },
  {
    tier: 'TEAM',
    name: 'Family / Study Group (SANDBOX)',
    monthlyPriceVnd: '249000',
    yearlyPriceVnd: '2490000',
    maxAccounts: 100,
    maxPortfolios: 30,
    maxBacktestsPerDay: 500,
    aiAssistantEnabled: true,
    description: 'Mô phỏng gói nhóm gia đình hoặc nhóm học tập kỷ luật (chưa thu tiền thật).',
    isSandboxDemo: true,
  },
];

export const VN_LEGAL_CHECKLIST: readonly LegalChecklistItemDto[] = [
  {
    id: 'vn-pdp-1',
    category: 'Dữ liệu cá nhân (NĐ 13/2023)',
    title: 'Cô lập dữ liệu theo user_id phía server, opt-in AI consent & tự xuất CSV/JSON',
    status: 'IMPLEMENTED',
    reference: 'docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md',
  },
  {
    id: 'vn-pdp-2',
    category: 'Dữ liệu cá nhân (NĐ 13/2023)',
    title: 'Chính sách bảo mật VI/EN, xóa tài khoản vĩnh viễn & hồ sơ DPIA',
    status: 'REQUIRED_BEFORE_PUBLIC',
    reference: 'docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md',
  },
  {
    id: 'vn-cyber-1',
    category: 'An ninh mạng (NĐ 53/2022)',
    title: 'bcryptjs cost 12, HttpOnly cookie, refresh rotation SHA-256, rate limit & audit_logs',
    status: 'IMPLEMENTED',
    reference: 'docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md',
  },
  {
    id: 'vn-cyber-2',
    category: 'An ninh mạng (NĐ 53/2022)',
    title: 'Rà soát vị trí lưu trữ dữ liệu tại VN, HTTPS production, KMS & pentest',
    status: 'REQUIRED_BEFORE_PUBLIC',
    reference: 'docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md',
  },
  {
    id: 'vn-sec-1',
    category: 'Luật Chứng khoán 2019',
    title: 'Không đặt lệnh thật, không lưu ký, từ chối tư vấn mua/bán & gắn nhãn HYPOTHETICAL',
    status: 'IMPLEMENTED',
    reference: 'docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md',
  },
  {
    id: 'vn-billing-1',
    category: 'Thanh toán & Điều khoản SaaS',
    title: 'Pháp nhân, hóa đơn điện tử, cổng thanh toán hợp pháp & Terms of Service trước khi thu phí',
    status: 'REQUIRED_BEFORE_PUBLIC',
    reference: 'docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md',
  },
];

function mapSub(row: UserSubscription): UserSubscriptionDto {
  return {
    id: row.id,
    planTier: row.planTier as PlanTier,
    status: row.status,
    billingCycle: row.billingCycle as BillingCycle,
    maxAccounts: row.maxAccounts,
    maxPortfolios: row.maxPortfolios,
    maxBacktestsPerDay: row.maxBacktestsPerDay,
    aiAssistantEnabled: row.aiAssistantEnabled,
    startedAt: row.startedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class SaasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private async ensureSubscription(userId: string): Promise<UserSubscription> {
    const existing = await this.prisma.userSubscription.findUnique({ where: { userId } });
    if (existing) return existing;
    const freePlan = SAAS_PLAN_CATALOG[0]!;
    return this.prisma.userSubscription.create({
      data: {
        userId,
        planTier: freePlan.tier,
        status: 'ACTIVE',
        billingCycle: 'MONTHLY',
        maxAccounts: freePlan.maxAccounts,
        maxPortfolios: freePlan.maxPortfolios,
        maxBacktestsPerDay: freePlan.maxBacktestsPerDay,
        aiAssistantEnabled: freePlan.aiAssistantEnabled,
      },
    });
  }

  async getStatus(userId: string): Promise<SaasStatusResponseDto> {
    const sub = await this.ensureSubscription(userId);
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [accountsUsed, portfoliosUsed, backtestsToday] = await Promise.all([
      this.prisma.financialAccount.count({ where: { userId, deletedAt: null } }),
      this.prisma.portfolio.count({ where: { userId } }),
      this.prisma.backtestRun.count({
        where: { userId, createdAt: { gte: startOfToday } },
      }),
    ]);

    return {
      subscription: mapSub(sub),
      usage: { accountsUsed, portfoliosUsed, backtestsToday },
      catalog: [...SAAS_PLAN_CATALOG],
      legalChecklist: [...VN_LEGAL_CHECKLIST],
      disclaimer: SAAS_SANDBOX_DISCLAIMER,
    };
  }

  async switchPlan(
    userId: string,
    dto: SwitchSaasPlanRequest,
    ipAddress?: string,
  ): Promise<UserSubscriptionDto> {
    const plan = SAAS_PLAN_CATALOG.find((p) => p.tier === dto.planTier) ?? SAAS_PLAN_CATALOG[0]!;
    const existing = await this.ensureSubscription(userId);

    const updated = await this.prisma.userSubscription.update({
      where: { userId },
      data: {
        planTier: plan.tier,
        billingCycle: dto.billingCycle,
        status: 'ACTIVE',
        maxAccounts: plan.maxAccounts,
        maxPortfolios: plan.maxPortfolios,
        maxBacktestsPerDay: plan.maxBacktestsPerDay,
        aiAssistantEnabled: plan.aiAssistantEnabled,
      },
    });

    await this.auditService.record({
      userId,
      entityType: 'user_subscription',
      entityId: updated.id,
      action: 'SAAS_PLAN_CHANGED',
      beforeState: { planTier: existing.planTier, billingCycle: existing.billingCycle },
      afterState: {
        planTier: updated.planTier,
        billingCycle: updated.billingCycle,
        sandboxMode: true,
      },
      ipAddress: ipAddress ?? null,
    });

    return mapSub(updated);
  }
}
