import type {
  AiAskRequest,
  AiAskResponseDto,
  AiConsentDto,
  AiInsightCategory,
  AiInsightsQuery,
  AiInsightsResponseDto,
  UpdateAiConsentRequest,
} from '@mywealth/shared';
import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { RiskService } from '../risk/risk.service';
import { TradingService } from '../trading/trading.service';
import {
  AI_ASSISTANT_PROVIDER,
  type AiAssistantProvider,
  type AiReadOnlyContext,
} from './ai-assistant.provider';

@Injectable()
export class AiAssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly dashboardService: DashboardService,
    private readonly riskService: RiskService,
    private readonly tradingService: TradingService,
    @Inject(AI_ASSISTANT_PROVIDER) private readonly provider: AiAssistantProvider,
  ) {}

  async getConsent(userId: string): Promise<AiConsentDto> {
    const row = await this.prisma.aiAssistantConsent.findUnique({
      where: { userId },
    });
    if (!row) {
      return {
        isEnabled: false,
        allowCashFlow: false,
        allowRisk: false,
        allowTrading: false,
        providerMode: this.provider.providerId,
        consentedAt: null,
        revokedAt: null,
        updatedAt: null,
      };
    }
    return {
      isEnabled: row.isEnabled,
      allowCashFlow: row.allowCashFlow,
      allowRisk: row.allowRisk,
      allowTrading: row.allowTrading,
      providerMode: row.providerMode,
      consentedAt: row.consentedAt ? row.consentedAt.toISOString() : null,
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async updateConsent(
    userId: string,
    dto: UpdateAiConsentRequest,
    ipAddress?: string,
  ): Promise<AiConsentDto> {
    const now = new Date();
    const existing = await this.prisma.aiAssistantConsent.findUnique({ where: { userId } });

    const saved = await this.prisma.aiAssistantConsent.upsert({
      where: { userId },
      create: {
        userId,
        isEnabled: dto.isEnabled,
        allowCashFlow: dto.allowCashFlow,
        allowRisk: dto.allowRisk,
        allowTrading: dto.allowTrading,
        providerMode: this.provider.providerId,
        consentedAt: dto.isEnabled ? now : null,
        revokedAt: dto.isEnabled ? null : now,
      },
      update: {
        isEnabled: dto.isEnabled,
        allowCashFlow: dto.allowCashFlow,
        allowRisk: dto.allowRisk,
        allowTrading: dto.allowTrading,
        providerMode: this.provider.providerId,
        ...(dto.isEnabled
          ? { consentedAt: existing?.consentedAt ?? now, revokedAt: null }
          : { revokedAt: now }),
      },
    });

    await this.auditService.record({
      userId,
      entityType: 'ai_assistant_consent',
      entityId: saved.id,
      action: dto.isEnabled ? 'AI_CONSENT_UPDATED' : 'AI_CONSENT_REVOKED',
      beforeState: existing
        ? {
            isEnabled: existing.isEnabled,
            allowCashFlow: existing.allowCashFlow,
            allowRisk: existing.allowRisk,
            allowTrading: existing.allowTrading,
          }
        : null,
      afterState: {
        isEnabled: saved.isEnabled,
        allowCashFlow: saved.allowCashFlow,
        allowRisk: saved.allowRisk,
        allowTrading: saved.allowTrading,
        providerMode: saved.providerMode,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      isEnabled: saved.isEnabled,
      allowCashFlow: saved.allowCashFlow,
      allowRisk: saved.allowRisk,
      allowTrading: saved.allowTrading,
      providerMode: saved.providerMode,
      consentedAt: saved.consentedAt ? saved.consentedAt.toISOString() : null,
      revokedAt: saved.revokedAt ? saved.revokedAt.toISOString() : null,
      updatedAt: saved.updatedAt.toISOString(),
    };
  }

  private async buildReadOnlyContext(
    userId: string,
    tradingMode: 'PAPER' | 'REAL',
    currency?: string,
  ): Promise<AiReadOnlyContext> {
    const consent = await this.getConsent(userId);
    if (!consent.isEnabled) {
      throw new ForbiddenException({
        code: 'AI_CONSENT_REQUIRED',
        message: 'Bạn cần bật và đồng ý Quyền riêng tư trước khi dùng Trợ lý AI chỉ đọc.',
      });
    }

    const scopesUsed: AiInsightCategory[] = [];
    if (consent.allowCashFlow) scopesUsed.push('CASH_FLOW');
    if (consent.allowRisk) scopesUsed.push('RISK');
    if (consent.allowTrading) scopesUsed.push('TRADING');

    const [dashboard, riskProfile, openAlerts, tradingAnalytics] = await Promise.all([
      consent.allowCashFlow
        ? this.dashboardService.getSummary(userId, currency)
        : Promise.resolve(undefined),
      consent.allowRisk ? this.riskService.getProfile(userId) : Promise.resolve(undefined),
      consent.allowRisk ? this.riskService.getAlerts(userId, false) : Promise.resolve(undefined),
      consent.allowTrading
        ? this.tradingService.getAnalytics(userId, { mode: tradingMode })
        : Promise.resolve(undefined),
    ]);

    return {
      asOf: new Date().toISOString(),
      tradingMode,
      scopesUsed,
      dashboard,
      riskProfile,
      openAlerts,
      tradingAnalytics,
    };
  }

  async getInsights(userId: string, query: AiInsightsQuery): Promise<AiInsightsResponseDto> {
    const ctx = await this.buildReadOnlyContext(userId, query.tradingMode ?? 'PAPER', query.currency);
    return this.provider.generateInsights(ctx);
  }

  async ask(userId: string, dto: AiAskRequest): Promise<AiAskResponseDto> {
    const ctx = await this.buildReadOnlyContext(userId, dto.tradingMode ?? 'PAPER', dto.currency);
    return this.provider.answerQuestion(dto.question, ctx);
  }
}
