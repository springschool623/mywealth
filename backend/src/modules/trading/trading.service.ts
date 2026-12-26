import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CloseTradeRequest,
  CreateMistakeTagRequest,
  CreateStrategyRequest,
  CreateTradeRequest,
  MistakeTagDto,
  TradeDirection,
  TradeDto,
  TradeMarket,
  TradeMode,
  TradeStatus,
  TradingAnalyticsDto,
  TradingAnalyticsQuery,
  TradingStrategyDto,
  UpsertTradeReviewRequest,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { decimalToApiString } from '../finance/account-balance.calculator';
import { RiskService } from '../risk/risk.service';
import { calculateTradePnl, calculateTradingAnalytics } from './trading-analytics.calculator';

const DEFAULT_MISTAKE_TAGS = [
  { name: 'FOMO', category: 'PSYCHOLOGY', description: 'Vào lệnh vì sợ bỏ lỡ cơ hội.' },
  { name: 'Vào sớm', category: 'EXECUTION', description: 'Chưa đủ tín hiệu xác nhận đã vào lệnh.' },
  { name: 'Dời Stop Loss', category: 'RISK', description: 'Nới rộng SL làm tăng rủi ro so với kế hoạch.' },
  { name: 'Chốt non', category: 'PSYCHOLOGY', description: 'Đóng lệnh quá sớm trước khi đạt mục tiêu.' },
  { name: 'Overtrading', category: 'RISK', description: 'Giao dịch quá nhiều vượt kỷ luật ngày/tuần.' },
  { name: 'Sai setup', category: 'SETUP', description: 'Vào lệnh không đúng tiêu chí Playbook.' },
] as const;

interface TradeWithRelations {
  id: string;
  accountId: string | null;
  strategyId: string | null;
  mode: string;
  status: string;
  symbol: string;
  market: string;
  direction: string;
  currencyCode: string;
  quantity: { toString(): string };
  entryPrice: { toString(): string };
  exitPrice: { toString(): string } | null;
  stopLoss: { toString(): string } | null;
  takeProfit: { toString(): string } | null;
  fees: { toString(): string };
  plannedRiskAmount: { toString(): string } | null;
  netPnl: { toString(): string } | null;
  rMultiple: { toString(): string } | null;
  openedAt: Date;
  closedAt: Date | null;
  entryReason: string | null;
  exitReason: string | null;
  strategy: { name: string } | null;
  review: {
    preTradeChecklist: unknown;
    emotionBefore: string | null;
    emotionAfter: string | null;
    followedPlan: boolean | null;
    disciplineScore: number | null;
    lessonLearned: string | null;
    reviewedAt: Date | null;
  } | null;
  mistakeTags: {
    mistakeTag: {
      id: string;
      name: string;
      category: string;
      description: string | null;
      isSystem: boolean;
    };
  }[];
}

function mapTrade(t: TradeWithRelations): TradeDto {
  const tags: MistakeTagDto[] = t.mistakeTags.map((mt) => ({
    id: mt.mistakeTag.id,
    name: mt.mistakeTag.name,
    category: mt.mistakeTag.category,
    description: mt.mistakeTag.description,
    isSystem: mt.mistakeTag.isSystem,
  }));

  return {
    id: t.id,
    accountId: t.accountId,
    strategyId: t.strategyId,
    strategyName: t.strategy?.name ?? null,
    mode: t.mode as TradeMode,
    status: t.status as TradeStatus,
    symbol: t.symbol,
    market: t.market as TradeMarket,
    direction: t.direction as TradeDirection,
    currencyCode: t.currencyCode.trim(),
    quantity: decimalToApiString(t.quantity),
    entryPrice: decimalToApiString(t.entryPrice),
    exitPrice: t.exitPrice ? decimalToApiString(t.exitPrice) : null,
    stopLoss: t.stopLoss ? decimalToApiString(t.stopLoss) : null,
    takeProfit: t.takeProfit ? decimalToApiString(t.takeProfit) : null,
    fees: decimalToApiString(t.fees),
    plannedRiskAmount: t.plannedRiskAmount ? decimalToApiString(t.plannedRiskAmount) : null,
    netPnl: t.netPnl ? decimalToApiString(t.netPnl) : null,
    rMultiple: t.rMultiple ? decimalToApiString(t.rMultiple) : null,
    openedAt: t.openedAt.toISOString(),
    closedAt: t.closedAt ? t.closedAt.toISOString() : null,
    entryReason: t.entryReason,
    exitReason: t.exitReason,
    review: t.review
      ? {
          preTradeChecklist: Array.isArray(t.review.preTradeChecklist)
            ? (t.review.preTradeChecklist as { label: string; checked: boolean }[])
            : [],
          emotionBefore: t.review.emotionBefore,
          emotionAfter: t.review.emotionAfter,
          followedPlan: t.review.followedPlan,
          disciplineScore: t.review.disciplineScore,
          lessonLearned: t.review.lessonLearned,
          reviewedAt: t.review.reviewedAt ? t.review.reviewedAt.toISOString() : null,
          mistakeTags: tags,
        }
      : tags.length > 0
        ? {
            preTradeChecklist: [],
            emotionBefore: null,
            emotionAfter: null,
            followedPlan: null,
            disciplineScore: null,
            lessonLearned: null,
            reviewedAt: null,
            mistakeTags: tags,
          }
        : null,
  };
}

const TRADE_INCLUDE = {
  strategy: { select: { name: true } },
  review: true,
  mistakeTags: {
    include: {
      mistakeTag: true,
    },
  },
} as const;

@Injectable()
export class TradingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly riskService: RiskService,
  ) {}

  async listStrategies(userId: string): Promise<TradingStrategyDto[]> {
    const rows = await this.prisma.tradingStrategy.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      marketFocus: r.marketFocus,
      checklistTemplate: Array.isArray(r.checklistTemplate) ? (r.checklistTemplate as string[]) : [],
      isActive: r.isActive,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async createStrategy(userId: string, dto: CreateStrategyRequest): Promise<TradingStrategyDto> {
    const created = await this.prisma.tradingStrategy.create({
      data: {
        userId,
        name: dto.name,
        description: dto.description ?? null,
        marketFocus: dto.marketFocus ?? null,
        checklistTemplate: dto.checklistTemplate,
      },
    });
    return {
      id: created.id,
      name: created.name,
      description: created.description,
      marketFocus: created.marketFocus,
      checklistTemplate: Array.isArray(created.checklistTemplate)
        ? (created.checklistTemplate as string[])
        : [],
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listMistakeTags(userId: string): Promise<MistakeTagDto[]> {
    let rows = await this.prisma.mistakeTag.findMany({
      where: { userId },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    if (rows.length === 0) {
      await this.prisma.mistakeTag.createMany({
        data: DEFAULT_MISTAKE_TAGS.map((t) => ({ ...t, userId, isSystem: true })),
      });
      rows = await this.prisma.mistakeTag.findMany({
        where: { userId },
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      });
    }
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      description: r.description,
      isSystem: r.isSystem,
    }));
  }

  async createMistakeTag(userId: string, dto: CreateMistakeTagRequest): Promise<MistakeTagDto> {
    const created = await this.prisma.mistakeTag.create({
      data: {
        userId,
        name: dto.name,
        category: dto.category,
        description: dto.description ?? null,
        isSystem: false,
      },
    });
    return {
      id: created.id,
      name: created.name,
      category: created.category,
      description: created.description,
      isSystem: created.isSystem,
    };
  }

  async listTrades(userId: string, mode: TradeMode, status?: TradeStatus): Promise<TradeDto[]> {
    const rows = await this.prisma.trade.findMany({
      where: {
        userId,
        mode,
        deletedAt: null,
        ...(status ? { status } : {}),
      },
      include: TRADE_INCLUDE,
      orderBy: [{ openedAt: 'desc' }],
    });
    return rows.map(mapTrade);
  }

  async createTrade(
    userId: string,
    dto: CreateTradeRequest,
    ipAddress?: string,
  ): Promise<TradeDto> {
    // Enforce PAPER vs REAL isolation: PAPER trades never link to real financial_accounts
    if (dto.mode === 'PAPER' && dto.accountId) {
      throw new BadRequestException({
        code: 'PAPER_TRADE_CANNOT_LINK_REAL_ACCOUNT',
        message: 'Lệnh PAPER không được liên kết vào tài khoản tiền thật (financial_accounts).',
      });
    }

    if (dto.accountId) {
      const acc = await this.prisma.financialAccount.findFirst({
        where: { id: dto.accountId, userId, deletedAt: null },
      });
      if (!acc) {
        throw new NotFoundException({ code: 'FINANCIAL_ACCOUNT_NOT_FOUND', message: 'Không tìm thấy tài khoản' });
      }
    }

    if (dto.strategyId) {
      const strat = await this.prisma.tradingStrategy.findFirst({
        where: { id: dto.strategyId, userId },
      });
      if (!strat) {
        throw new NotFoundException({ code: 'STRATEGY_NOT_FOUND', message: 'Không tìm thấy chiến lược' });
      }
    }

    const entry = new Decimal(dto.entryPrice);
    const qty = new Decimal(dto.quantity);
    const plannedRiskAmount = dto.stopLoss
      ? entry.minus(new Decimal(dto.stopLoss)).abs().times(qty)
      : null;

    const created = await this.prisma.trade.create({
      data: {
        userId,
        accountId: dto.mode === 'REAL' ? (dto.accountId ?? null) : null,
        strategyId: dto.strategyId ?? null,
        mode: dto.mode,
        status: 'OPEN',
        symbol: dto.symbol,
        market: dto.market,
        direction: dto.direction,
        currencyCode: dto.currencyCode,
        quantity: qty.toFixed(8, Decimal.ROUND_HALF_UP),
        entryPrice: entry.toFixed(8, Decimal.ROUND_HALF_UP),
        stopLoss: dto.stopLoss ? new Decimal(dto.stopLoss).toFixed(8, Decimal.ROUND_HALF_UP) : null,
        takeProfit: dto.takeProfit
          ? new Decimal(dto.takeProfit).toFixed(8, Decimal.ROUND_HALF_UP)
          : null,
        fees: new Decimal(dto.fees).toFixed(8, Decimal.ROUND_HALF_UP),
        plannedRiskAmount: plannedRiskAmount
          ? plannedRiskAmount.toFixed(8, Decimal.ROUND_HALF_UP)
          : null,
        openedAt: dto.openedAt ? new Date(dto.openedAt) : new Date(),
        entryReason: dto.entryReason ?? null,
      },
      include: TRADE_INCLUDE,
    });

    await this.audit.record({
      userId,
      entityType: 'TRADE',
      entityId: created.id,
      action: 'TRADE_OPENED',
      afterState: {
        mode: created.mode,
        symbol: created.symbol,
        direction: created.direction,
        quantity: decimalToApiString(created.quantity),
        entryPrice: decimalToApiString(created.entryPrice),
      },
      ipAddress: ipAddress ?? null,
    });

    const profile = await this.riskService.getProfile(userId);
    const tradingCapital = dto.tradingCapitalSnapshot
      ? new Decimal(dto.tradingCapitalSnapshot)
      : dto.mode === 'PAPER'
        ? new Decimal(profile.defaultPaperCapital)
        : null;

    await this.riskService.evaluateTradeRisk({
      userId,
      tradeId: created.id,
      mode: created.mode,
      symbol: created.symbol,
      hasStopLoss: Boolean(dto.stopLoss),
      plannedRiskAmount,
      tradingCapital,
    });

    return mapTrade(created);
  }

  async closeTrade(
    userId: string,
    id: string,
    dto: CloseTradeRequest,
    ipAddress?: string,
  ): Promise<TradeDto> {
    const existing = await this.prisma.trade.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'TRADE_NOT_FOUND', message: 'Không tìm thấy lệnh giao dịch' });
    }
    if (existing.status === 'CLOSED') {
      throw new BadRequestException({ code: 'TRADE_ALREADY_CLOSED', message: 'Lệnh này đã được đóng' });
    }

    const finalFees = dto.fees !== undefined ? new Decimal(dto.fees) : new Decimal(existing.fees.toString());
    const calc = calculateTradePnl({
      direction: existing.direction,
      entryPrice: existing.entryPrice.toString(),
      exitPrice: dto.exitPrice,
      quantity: existing.quantity.toString(),
      fees: finalFees,
      stopLoss: existing.stopLoss ? existing.stopLoss.toString() : null,
    });

    const updated = await this.prisma.trade.update({
      where: { id: existing.id },
      data: {
        status: 'CLOSED',
        exitPrice: new Decimal(dto.exitPrice).toFixed(8, Decimal.ROUND_HALF_UP),
        fees: finalFees.toFixed(8, Decimal.ROUND_HALF_UP),
        netPnl: calc.netPnl.toFixed(8, Decimal.ROUND_HALF_UP),
        rMultiple: calc.rMultiple ? calc.rMultiple.toFixed(4, Decimal.ROUND_HALF_UP) : null,
        closedAt: dto.closedAt ? new Date(dto.closedAt) : new Date(),
        exitReason: dto.exitReason ?? null,
      },
      include: TRADE_INCLUDE,
    });

    await this.audit.record({
      userId,
      entityType: 'TRADE',
      entityId: updated.id,
      action: 'TRADE_CLOSED',
      afterState: {
        mode: updated.mode,
        symbol: updated.symbol,
        exitPrice: decimalToApiString(updated.exitPrice!),
        netPnl: decimalToApiString(updated.netPnl!),
        rMultiple: updated.rMultiple ? decimalToApiString(updated.rMultiple) : null,
      },
      ipAddress: ipAddress ?? null,
    });

    return mapTrade(updated);
  }

  async upsertReview(
    userId: string,
    tradeId: string,
    dto: UpsertTradeReviewRequest,
  ): Promise<TradeDto> {
    const trade = await this.prisma.trade.findFirst({
      where: { id: tradeId, userId, deletedAt: null },
    });
    if (!trade) {
      throw new NotFoundException({ code: 'TRADE_NOT_FOUND', message: 'Không tìm thấy lệnh giao dịch' });
    }

    if (dto.mistakeTagIds.length > 0) {
      const validTags = await this.prisma.mistakeTag.findMany({
        where: { userId, id: { in: dto.mistakeTagIds } },
        select: { id: true },
      });
      if (validTags.length !== dto.mistakeTagIds.length) {
        throw new BadRequestException({ code: 'INVALID_MISTAKE_TAG', message: 'Thẻ lỗi không hợp lệ' });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.tradeReview.upsert({
        where: { tradeId: trade.id },
        create: {
          userId,
          tradeId: trade.id,
          preTradeChecklist: dto.preTradeChecklist,
          emotionBefore: dto.emotionBefore ?? null,
          emotionAfter: dto.emotionAfter ?? null,
          followedPlan: dto.followedPlan ?? null,
          disciplineScore: dto.disciplineScore ?? null,
          lessonLearned: dto.lessonLearned ?? null,
          reviewedAt: new Date(),
        },
        update: {
          preTradeChecklist: dto.preTradeChecklist,
          emotionBefore: dto.emotionBefore ?? null,
          emotionAfter: dto.emotionAfter ?? null,
          followedPlan: dto.followedPlan ?? null,
          disciplineScore: dto.disciplineScore ?? null,
          lessonLearned: dto.lessonLearned ?? null,
          reviewedAt: new Date(),
        },
      });

      await tx.tradeMistakeTag.deleteMany({ where: { tradeId: trade.id } });
      if (dto.mistakeTagIds.length > 0) {
        await tx.tradeMistakeTag.createMany({
          data: dto.mistakeTagIds.map((tagId) => ({
            tradeId: trade.id,
            mistakeTagId: tagId,
          })),
        });
      }
    });

    const refreshed = await this.prisma.trade.findUnique({
      where: { id: trade.id },
      include: TRADE_INCLUDE,
    });
    return mapTrade(refreshed!);
  }

  async getAnalytics(userId: string, query: TradingAnalyticsQuery): Promise<TradingAnalyticsDto> {
    const profile = await this.riskService.getProfile(userId);
    const initialCapital =
      query.initialCapital ?? (query.mode === 'PAPER' ? profile.defaultPaperCapital : '10000000');

    const rows = await this.prisma.trade.findMany({
      where: {
        userId,
        mode: query.mode,
        status: 'CLOSED',
        deletedAt: null,
        netPnl: { not: null },
        ...(query.from || query.to
          ? {
              closedAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
      },
      include: {
        review: { select: { followedPlan: true } },
        mistakeTags: { include: { mistakeTag: { select: { id: true, name: true } } } },
      },
      orderBy: { closedAt: 'asc' },
    });

    return calculateTradingAnalytics(
      query.mode,
      initialCapital,
      rows.map((r) => ({
        id: r.id,
        symbol: r.symbol,
        closedAt: r.closedAt ?? r.openedAt,
        netPnl: r.netPnl!.toString(),
        rMultiple: r.rMultiple ? r.rMultiple.toString() : null,
        followedPlan: r.review?.followedPlan ?? null,
        mistakeTags: r.mistakeTags.map((m) => ({
          id: m.mistakeTag.id,
          name: m.mistakeTag.name,
        })),
      })),
    );
  }
}
