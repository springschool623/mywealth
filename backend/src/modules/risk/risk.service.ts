import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  RiskAlertDto,
  RiskProfileDto,
  RiskRuleDto,
  RiskSeverity,
  UpdateRiskRuleRequest,
  UpsertRiskProfileRequest,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { decimalToApiString } from '../finance/account-balance.calculator';

const DEFAULT_RULES = [
  {
    ruleType: 'MAX_RISK_PER_TRADE_PCT',
    thresholdValue: '0.5',
    scope: 'REAL',
    description: 'Cảnh báo khi rủi ro dự kiến 1 lệnh REAL vượt quá % vốn trading (ví dụ học tập).',
  },
  {
    ruleType: 'MAX_CONSECUTIVE_LOSSES',
    thresholdValue: '3',
    scope: 'ALL',
    description: 'Cảnh báo dừng giao dịch nghỉ ngơi sau chuỗi lệnh thua liên tiếp.',
  },
  {
    ruleType: 'MISSING_STOP_LOSS',
    thresholdValue: '1',
    scope: 'REAL',
    description: 'Cảnh báo khi mở lệnh REAL mà không đặt Stop Loss.',
  },
] as const;

@Injectable()
export class RiskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getProfile(userId: string): Promise<RiskProfileDto> {
    let profile = await this.prisma.riskProfile.findUnique({ where: { userId } });
    if (!profile) {
      profile = await this.prisma.riskProfile.create({ data: { userId } });
    }
    return {
      maxTradingAllocationPct: decimalToApiString(profile.maxTradingAllocationPct),
      maxRiskPerTradePct: decimalToApiString(profile.maxRiskPerTradePct),
      maxPortfolioDrawdownPct: decimalToApiString(profile.maxPortfolioDrawdownPct),
      maxDailyLossPct: decimalToApiString(profile.maxDailyLossPct),
      maxConsecutiveLosses: profile.maxConsecutiveLosses,
      defaultPaperCapital: decimalToApiString(profile.defaultPaperCapital),
      updatedAt: profile.updatedAt.toISOString(),
      isLearningExample: true,
    };
  }

  async upsertProfile(
    userId: string,
    dto: UpsertRiskProfileRequest,
    ipAddress?: string,
  ): Promise<RiskProfileDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.riskProfile.findUnique({ where: { userId } });
      const saved = await tx.riskProfile.upsert({
        where: { userId },
        create: {
          userId,
          maxTradingAllocationPct: new Decimal(dto.maxTradingAllocationPct).toFixed(4, Decimal.ROUND_HALF_UP),
          maxRiskPerTradePct: new Decimal(dto.maxRiskPerTradePct).toFixed(4, Decimal.ROUND_HALF_UP),
          maxPortfolioDrawdownPct: new Decimal(dto.maxPortfolioDrawdownPct).toFixed(4, Decimal.ROUND_HALF_UP),
          maxDailyLossPct: new Decimal(dto.maxDailyLossPct).toFixed(4, Decimal.ROUND_HALF_UP),
          maxConsecutiveLosses: dto.maxConsecutiveLosses,
          defaultPaperCapital: new Decimal(dto.defaultPaperCapital).toFixed(8, Decimal.ROUND_HALF_UP),
        },
        update: {
          maxTradingAllocationPct: new Decimal(dto.maxTradingAllocationPct).toFixed(4, Decimal.ROUND_HALF_UP),
          maxRiskPerTradePct: new Decimal(dto.maxRiskPerTradePct).toFixed(4, Decimal.ROUND_HALF_UP),
          maxPortfolioDrawdownPct: new Decimal(dto.maxPortfolioDrawdownPct).toFixed(4, Decimal.ROUND_HALF_UP),
          maxDailyLossPct: new Decimal(dto.maxDailyLossPct).toFixed(4, Decimal.ROUND_HALF_UP),
          maxConsecutiveLosses: dto.maxConsecutiveLosses,
          defaultPaperCapital: new Decimal(dto.defaultPaperCapital).toFixed(8, Decimal.ROUND_HALF_UP),
        },
      });

      await this.audit.record(
        {
          userId,
          entityType: 'RISK_PROFILE',
          entityId: userId,
          action: 'RISK_PROFILE_UPDATED',
          beforeState: existing
            ? { maxRiskPerTradePct: decimalToApiString(existing.maxRiskPerTradePct) }
            : null,
          afterState: {
            maxRiskPerTradePct: decimalToApiString(saved.maxRiskPerTradePct),
            maxDailyLossPct: decimalToApiString(saved.maxDailyLossPct),
            maxConsecutiveLosses: saved.maxConsecutiveLosses,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return {
        maxTradingAllocationPct: decimalToApiString(saved.maxTradingAllocationPct),
        maxRiskPerTradePct: decimalToApiString(saved.maxRiskPerTradePct),
        maxPortfolioDrawdownPct: decimalToApiString(saved.maxPortfolioDrawdownPct),
        maxDailyLossPct: decimalToApiString(saved.maxDailyLossPct),
        maxConsecutiveLosses: saved.maxConsecutiveLosses,
        defaultPaperCapital: decimalToApiString(saved.defaultPaperCapital),
        updatedAt: saved.updatedAt.toISOString(),
        isLearningExample: true,
      };
    });
  }

  async getRules(userId: string): Promise<RiskRuleDto[]> {
    let rows = await this.prisma.riskRule.findMany({
      where: { userId },
      orderBy: { ruleType: 'asc' },
    });
    if (rows.length === 0) {
      await this.prisma.riskRule.createMany({
        data: DEFAULT_RULES.map((r) => ({ ...r, userId })),
      });
      rows = await this.prisma.riskRule.findMany({
        where: { userId },
        orderBy: { ruleType: 'asc' },
      });
    }
    return rows.map((r) => ({
      id: r.id,
      ruleType: r.ruleType,
      thresholdValue: decimalToApiString(r.thresholdValue),
      scope: r.scope,
      isEnabled: r.isEnabled,
      description: r.description,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async updateRule(
    userId: string,
    ruleId: string,
    dto: UpdateRiskRuleRequest,
    ipAddress?: string,
  ): Promise<RiskRuleDto> {
    const existing = await this.prisma.riskRule.findFirst({ where: { id: ruleId, userId } });
    if (!existing) {
      throw new NotFoundException({ code: 'RISK_RULE_NOT_FOUND', message: 'Không tìm thấy quy tắc rủi ro' });
    }
    const updated = await this.prisma.riskRule.update({
      where: { id: existing.id },
      data: {
        ...(dto.thresholdValue !== undefined
          ? { thresholdValue: new Decimal(dto.thresholdValue).toFixed(8, Decimal.ROUND_HALF_UP) }
          : {}),
        ...(dto.scope !== undefined ? { scope: dto.scope } : {}),
        ...(dto.isEnabled !== undefined ? { isEnabled: dto.isEnabled } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      },
    });
    await this.audit.record({
      userId,
      entityType: 'RISK_RULE',
      entityId: updated.id,
      action: 'RISK_RULE_UPDATED',
      beforeState: { thresholdValue: decimalToApiString(existing.thresholdValue), isEnabled: existing.isEnabled },
      afterState: { thresholdValue: decimalToApiString(updated.thresholdValue), isEnabled: updated.isEnabled },
      ipAddress: ipAddress ?? null,
    });
    return {
      id: updated.id,
      ruleType: updated.ruleType,
      thresholdValue: decimalToApiString(updated.thresholdValue),
      scope: updated.scope,
      isEnabled: updated.isEnabled,
      description: updated.description,
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async getAlerts(userId: string, acknowledged?: boolean): Promise<RiskAlertDto[]> {
    const rows = await this.prisma.riskAlert.findMany({
      where: {
        userId,
        ...(acknowledged === false ? { acknowledgedAt: null } : {}),
        ...(acknowledged === true ? { acknowledgedAt: { not: null } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((a) => ({
      id: a.id,
      riskRuleId: a.riskRuleId,
      tradeId: a.tradeId,
      severity: a.severity as RiskSeverity,
      alertType: a.alertType,
      message: a.message,
      contextJson: (a.contextJson as Record<string, unknown>) ?? {},
      acknowledgedAt: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  async acknowledgeAlert(userId: string, id: string): Promise<RiskAlertDto> {
    const existing = await this.prisma.riskAlert.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException({ code: 'RISK_ALERT_NOT_FOUND', message: 'Không tìm thấy cảnh báo rủi ro' });
    }
    const updated = await this.prisma.riskAlert.update({
      where: { id: existing.id },
      data: { acknowledgedAt: new Date() },
    });
    return {
      id: updated.id,
      riskRuleId: updated.riskRuleId,
      tradeId: updated.tradeId,
      severity: updated.severity as RiskSeverity,
      alertType: updated.alertType,
      message: updated.message,
      contextJson: (updated.contextJson as Record<string, unknown>) ?? {},
      acknowledgedAt: updated.acknowledgedAt ? updated.acknowledgedAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async evaluateTradeRisk(params: {
    userId: string;
    tradeId: string;
    mode: string;
    symbol: string;
    hasStopLoss: boolean;
    plannedRiskAmount: Decimal | null;
    tradingCapital: Decimal | null;
  }): Promise<void> {
    const profile = await this.getProfile(params.userId);
    const rules = await this.getRules(params.userId);

    const missingSlRule = rules.find((r) => r.ruleType === 'MISSING_STOP_LOSS' && r.isEnabled);
    if (
      missingSlRule &&
      !params.hasStopLoss &&
      (missingSlRule.scope === 'ALL' || missingSlRule.scope === params.mode)
    ) {
      await this.prisma.riskAlert.create({
        data: {
          userId: params.userId,
          riskRuleId: missingSlRule.id,
          tradeId: params.tradeId,
          severity: 'WARNING',
          alertType: 'MISSING_STOP_LOSS',
          message: `Lệnh ${params.mode} ${params.symbol} được mở mà không có Stop Loss.`,
          contextJson: { mode: params.mode, symbol: params.symbol },
        },
      });
    }

    if (params.plannedRiskAmount && params.tradingCapital && params.tradingCapital.gt(0)) {
      const riskPct = params.plannedRiskAmount.div(params.tradingCapital).times(100);
      const maxPct = new Decimal(profile.maxRiskPerTradePct);
      if (riskPct.gt(maxPct)) {
        await this.prisma.riskAlert.create({
          data: {
            userId: params.userId,
            tradeId: params.tradeId,
            severity: params.mode === 'REAL' ? 'CRITICAL' : 'WARNING',
            alertType: 'RISK_LIMIT_EXCEEDED',
            message: `Lệnh ${params.mode} ${params.symbol} có rủi ro ${riskPct.toFixed(2)}% vượt ngưỡng cấu hình ${maxPct.toFixed(2)}%.`,
            contextJson: {
              riskPct: riskPct.toFixed(2),
              maxRiskPerTradePct: maxPct.toFixed(2),
            },
          },
        });
      }
    }
  }
}
