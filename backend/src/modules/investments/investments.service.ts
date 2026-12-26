import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  BatchPriceUpdateRequest,
  CreateInstrumentRequest,
  CreateInvestmentTxnRequest,
  CreatePortfolioRequest,
  HoldingDto,
  InstrumentDto,
  InvestmentTxnDto,
  PortfolioDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { decimalToApiString } from '../finance/account-balance.calculator';
import { calculateWacHolding } from './wac.calculator';

@Injectable()
export class InvestmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listPortfolios(userId: string): Promise<PortfolioDto[]> {
    const rows = await this.prisma.portfolio.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      baseCurrency: r.baseCurrency.trim(),
      costBasisMethod: 'WAC',
      description: r.description,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async createPortfolio(userId: string, dto: CreatePortfolioRequest): Promise<PortfolioDto> {
    const created = await this.prisma.portfolio.create({
      data: {
        userId,
        name: dto.name,
        baseCurrency: dto.baseCurrency,
        costBasisMethod: 'WAC',
        description: dto.description ?? null,
      },
    });
    return {
      id: created.id,
      name: created.name,
      baseCurrency: created.baseCurrency.trim(),
      costBasisMethod: 'WAC',
      description: created.description,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listInstruments(userId: string): Promise<InstrumentDto[]> {
    const rows = await this.prisma.instrument.findMany({
      where: { OR: [{ userId }, { userId: null }] },
      include: { prices: { orderBy: { priceDate: 'desc' }, take: 1 } },
      orderBy: { symbol: 'asc' },
    });
    return rows.map((i) => ({
      id: i.id,
      symbol: i.symbol,
      name: i.name,
      assetClass: i.assetClass,
      exchange: i.exchange,
      currencyCode: i.currencyCode.trim(),
      quantityPrecision: i.quantityPrecision,
      latestPrice: i.prices[0] ? decimalToApiString(i.prices[0].price) : null,
      latestPriceDate: i.prices[0] ? i.prices[0].priceDate.toISOString().slice(0, 10) : null,
      priceSource: i.prices[0] ? i.prices[0].source : 'MANUAL',
    }));
  }

  async createInstrument(userId: string, dto: CreateInstrumentRequest): Promise<InstrumentDto> {
    const created = await this.prisma.instrument.create({
      data: {
        userId,
        symbol: dto.symbol,
        name: dto.name,
        assetClass: dto.assetClass,
        exchange: dto.exchange ?? null,
        currencyCode: dto.currencyCode,
        quantityPrecision: dto.quantityPrecision,
      },
    });
    return {
      id: created.id,
      symbol: created.symbol,
      name: created.name,
      assetClass: created.assetClass,
      exchange: created.exchange,
      currencyCode: created.currencyCode.trim(),
      quantityPrecision: created.quantityPrecision,
      latestPrice: null,
      latestPriceDate: null,
      priceSource: 'MANUAL',
    };
  }

  async batchUpdatePrices(userId: string, dto: BatchPriceUpdateRequest): Promise<{ updatedCount: number }> {
    const priceDate = new Date(`${dto.priceDate}T00:00:00.000Z`);
    let updatedCount = 0;

    for (const item of dto.items) {
      const inst = await this.prisma.instrument.findFirst({
        where: { id: item.instrumentId, OR: [{ userId }, { userId: null }] },
      });
      if (!inst) continue;

      await this.prisma.instrumentPrice.create({
        data: {
          instrumentId: inst.id,
          priceDate,
          price: new Decimal(item.price).toFixed(8, Decimal.ROUND_HALF_UP),
          currencyCode: inst.currencyCode.trim(),
          source: 'MANUAL',
        },
      });
      updatedCount += 1;

      const affected = await this.prisma.holdingsSnapshot.findMany({
        where: { userId, instrumentId: inst.id },
        select: { portfolioId: true },
      });
      for (const a of affected) {
        await this.recomputeSnapshot(userId, a.portfolioId, inst.id);
      }
    }

    return { updatedCount };
  }

  private async recomputeSnapshot(userId: string, portfolioId: string, instrumentId: string): Promise<void> {
    const [txns, inst] = await Promise.all([
      this.prisma.investmentTransaction.findMany({
        where: { userId, portfolioId, instrumentId, deletedAt: null },
        orderBy: [{ txnDate: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.instrument.findUnique({
        where: { id: instrumentId },
        include: { prices: { orderBy: { priceDate: 'desc' }, take: 1 } },
      }),
    ]);

    if (!inst || txns.length === 0) return;

    const latestPriceRow = inst.prices[0];
    const latestPrice = latestPriceRow ? latestPriceRow.price.toString() : '0';
    const priceAsOf = latestPriceRow ? latestPriceRow.priceDate : new Date();
    const priceSource = latestPriceRow ? latestPriceRow.source : 'MANUAL';

    const wac = calculateWacHolding(
      txns.map((t) => ({
        txnType: t.txnType,
        quantity: t.quantity.toString(),
        unitPrice: t.unitPrice.toString(),
        feeAmount: t.feeAmount.toString(),
        totalAmount: t.totalAmount.toString(),
        txnDate: t.txnDate,
      })),
      latestPrice,
    );

    const asOfDate = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
    await this.prisma.holdingsSnapshot.upsert({
      where: { portfolioId_instrumentId: { portfolioId, instrumentId } },
      create: {
        userId,
        portfolioId,
        instrumentId,
        asOfDate,
        quantity: wac.quantity.toFixed(8, Decimal.ROUND_HALF_UP),
        avgCost: wac.avgCost.toFixed(8, Decimal.ROUND_HALF_UP),
        totalCost: wac.totalCost.toFixed(8, Decimal.ROUND_HALF_UP),
        latestPrice: new Decimal(latestPrice).toFixed(8, Decimal.ROUND_HALF_UP),
        marketValue: wac.marketValue.toFixed(8, Decimal.ROUND_HALF_UP),
        unrealizedPnl: wac.unrealizedPnl.toFixed(8, Decimal.ROUND_HALF_UP),
        realizedPnlCum: wac.realizedPnlCum.toFixed(8, Decimal.ROUND_HALF_UP),
        dividendsCum: wac.dividendsCum.toFixed(8, Decimal.ROUND_HALF_UP),
        priceSource,
        priceAsOf,
      },
      update: {
        asOfDate,
        quantity: wac.quantity.toFixed(8, Decimal.ROUND_HALF_UP),
        avgCost: wac.avgCost.toFixed(8, Decimal.ROUND_HALF_UP),
        totalCost: wac.totalCost.toFixed(8, Decimal.ROUND_HALF_UP),
        latestPrice: new Decimal(latestPrice).toFixed(8, Decimal.ROUND_HALF_UP),
        marketValue: wac.marketValue.toFixed(8, Decimal.ROUND_HALF_UP),
        unrealizedPnl: wac.unrealizedPnl.toFixed(8, Decimal.ROUND_HALF_UP),
        realizedPnlCum: wac.realizedPnlCum.toFixed(8, Decimal.ROUND_HALF_UP),
        dividendsCum: wac.dividendsCum.toFixed(8, Decimal.ROUND_HALF_UP),
        priceSource,
        priceAsOf,
      },
    });
  }

  async listTransactions(userId: string, portfolioId?: string): Promise<InvestmentTxnDto[]> {
    const rows = await this.prisma.investmentTransaction.findMany({
      where: { userId, deletedAt: null, ...(portfolioId ? { portfolioId } : {}) },
      include: { instrument: { select: { symbol: true } } },
      orderBy: [{ txnDate: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      portfolioId: r.portfolioId,
      instrumentId: r.instrumentId,
      symbol: r.instrument?.symbol ?? null,
      txnType: r.txnType,
      quantity: decimalToApiString(r.quantity),
      unitPrice: decimalToApiString(r.unitPrice),
      feeAmount: decimalToApiString(r.feeAmount),
      totalAmount: decimalToApiString(r.totalAmount),
      currencyCode: r.currencyCode.trim(),
      txnDate: r.txnDate.toISOString().slice(0, 10),
      note: r.note,
    }));
  }

  async createTransaction(
    userId: string,
    dto: CreateInvestmentTxnRequest,
    ipAddress?: string,
  ): Promise<InvestmentTxnDto> {
    const portfolio = await this.prisma.portfolio.findFirst({
      where: { id: dto.portfolioId, userId },
    });
    if (!portfolio) {
      throw new NotFoundException({ code: 'PORTFOLIO_NOT_FOUND', message: 'Không tìm thấy danh mục đầu tư' });
    }

    const qty = new Decimal(dto.quantity);
    const price = new Decimal(dto.unitPrice);
    const fee = new Decimal(dto.feeAmount);
    const total = dto.totalAmount
      ? new Decimal(dto.totalAmount)
      : qty.times(price).plus(dto.txnType === 'BUY' ? fee : fee.negated());

    // Pre-validate oversell via pure WAC calculator before persisting
    if (dto.instrumentId && dto.txnType === 'SELL') {
      const existing = await this.prisma.investmentTransaction.findMany({
        where: { userId, portfolioId: dto.portfolioId, instrumentId: dto.instrumentId, deletedAt: null },
      });
      calculateWacHolding(
        [
          ...existing.map((e) => ({
            txnType: e.txnType,
            quantity: e.quantity.toString(),
            unitPrice: e.unitPrice.toString(),
            feeAmount: e.feeAmount.toString(),
            totalAmount: e.totalAmount.toString(),
            txnDate: e.txnDate,
          })),
          {
            txnType: dto.txnType,
            quantity: qty,
            unitPrice: price,
            feeAmount: fee,
            totalAmount: total,
            txnDate: dto.txnDate,
          },
        ],
        price,
      );
    }

    const created = await this.prisma.investmentTransaction.create({
      data: {
        userId,
        portfolioId: dto.portfolioId,
        instrumentId: dto.instrumentId ?? null,
        txnType: dto.txnType,
        quantity: qty.toFixed(8, Decimal.ROUND_HALF_UP),
        unitPrice: price.toFixed(8, Decimal.ROUND_HALF_UP),
        feeAmount: fee.toFixed(8, Decimal.ROUND_HALF_UP),
        totalAmount: total.abs().toFixed(8, Decimal.ROUND_HALF_UP),
        currencyCode: dto.currencyCode,
        txnDate: new Date(`${dto.txnDate}T00:00:00.000Z`),
        note: dto.note ?? null,
        source: 'MANUAL',
      },
      include: { instrument: { select: { symbol: true } } },
    });

    await this.audit.record({
      userId,
      entityType: 'INVESTMENT_TRANSACTION',
      entityId: created.id,
      action: 'INVESTMENT_TRANSACTION_CREATED',
      afterState: {
        portfolioId: created.portfolioId,
        txnType: created.txnType,
        quantity: decimalToApiString(created.quantity),
        unitPrice: decimalToApiString(created.unitPrice),
      },
      ipAddress: ipAddress ?? null,
    });

    if (created.instrumentId) {
      await this.recomputeSnapshot(userId, created.portfolioId, created.instrumentId);
    }

    return {
      id: created.id,
      portfolioId: created.portfolioId,
      instrumentId: created.instrumentId,
      symbol: created.instrument?.symbol ?? null,
      txnType: created.txnType,
      quantity: decimalToApiString(created.quantity),
      unitPrice: decimalToApiString(created.unitPrice),
      feeAmount: decimalToApiString(created.feeAmount),
      totalAmount: decimalToApiString(created.totalAmount),
      currencyCode: created.currencyCode.trim(),
      txnDate: created.txnDate.toISOString().slice(0, 10),
      note: created.note,
    };
  }

  async getHoldings(userId: string, portfolioId: string): Promise<HoldingDto[]> {
    const portfolio = await this.prisma.portfolio.findFirst({ where: { id: portfolioId, userId } });
    if (!portfolio) {
      throw new NotFoundException({ code: 'PORTFOLIO_NOT_FOUND', message: 'Không tìm thấy danh mục đầu tư' });
    }
    const snaps = await this.prisma.holdingsSnapshot.findMany({
      where: { userId, portfolioId },
      include: { instrument: true },
    });
    return snaps.map((s) => ({
      instrumentId: s.instrumentId,
      symbol: s.instrument.symbol,
      name: s.instrument.name,
      currencyCode: s.instrument.currencyCode.trim(),
      quantity: decimalToApiString(s.quantity),
      avgCost: decimalToApiString(s.avgCost),
      totalCost: decimalToApiString(s.totalCost),
      latestPrice: decimalToApiString(s.latestPrice),
      marketValue: decimalToApiString(s.marketValue),
      unrealizedPnl: decimalToApiString(s.unrealizedPnl),
      realizedPnlCum: decimalToApiString(s.realizedPnlCum),
      dividendsCum: decimalToApiString(s.dividendsCum),
      priceSource: s.priceSource,
      priceAsOf: s.priceAsOf.toISOString().slice(0, 10),
    }));
  }
}
