import {
  MARKET_EDUCATIONAL_DISCLAIMER,
  type GetMarketTrendsQuery,
  type MarketCandleDto,
  type MarketCandlesResponseDto,
  type MarketCategory,
  type MarketDailyDigestDto,
  type MarketSyncResponseDto,
  type MarketTrendItemDto,
  type MarketTrendsResponseDto,
  type SyncMarketRequest,
} from '@mywealth/shared';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { MarketCandle } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  buildDailyDigestMetrics,
  calculateChangeStats,
  calculateSma,
  calculateVolatilityPct,
  classifyTrendDirection,
} from './market-analytics.calculator';
import { MARKET_DATA_PROVIDER, type MarketDataProvider } from './market-data.provider';

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class MarketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Inject(MARKET_DATA_PROVIDER) private readonly provider: MarketDataProvider,
  ) {}

  private async ensureSeeded(): Promise<void> {
    const existingCount = await this.prisma.marketCandle.count();
    if (existingCount > 0) {
      return;
    }
    await this.syncWatchlistInternal();
  }

  private async syncWatchlistInternal(requestedSymbols?: string[]): Promise<{
    syncedSymbols: string[];
    candlesUpserted: number;
    source: string;
    isFallback: boolean;
    asOf: string;
  }> {
    const watchlist = this.provider.getWatchlist();
    const targets =
      requestedSymbols && requestedSymbols.length > 0
        ? requestedSymbols
            .map((s) => s.trim().toUpperCase())
            .filter((s) => watchlist.some((w) => w.symbol === s))
        : watchlist.map((w) => w.symbol);

    const uniqueTargets = Array.from(new Set(targets));
    let candlesUpserted = 0;
    let sawFallback = false;
    let sawPrimary = false;
    const syncedSymbols: string[] = [];
    const asOf = new Date().toISOString();

    for (const symbol of uniqueTargets) {
      const result = await this.provider.fetchCandles(symbol, 60);
      if (result.isFallback) sawFallback = true;
      else sawPrimary = true;

      for (const c of result.candles) {
        const candleDate = new Date(`${c.date}T00:00:00.000Z`);
        await this.prisma.marketCandle.upsert({
          where: {
            symbol_candleDate: {
              symbol: result.instrument.symbol,
              candleDate,
            },
          },
          update: {
            displayName: result.instrument.displayName,
            market: result.instrument.market,
            currencyCode: result.instrument.currencyCode,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            volume: c.volume,
            source: result.source,
            fetchedAt: new Date(asOf),
          },
          create: {
            symbol: result.instrument.symbol,
            displayName: result.instrument.displayName,
            market: result.instrument.market,
            currencyCode: result.instrument.currencyCode,
            candleDate,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            volume: c.volume,
            source: result.source,
            fetchedAt: new Date(asOf),
          },
        });
        candlesUpserted += 1;
      }
      syncedSymbols.push(result.instrument.symbol);
    }

    const source = sawPrimary && sawFallback ? 'MIXED' : sawFallback ? 'LOCAL_FALLBACK' : 'YAHOO_FINANCE';
    return {
      syncedSymbols,
      candlesUpserted,
      source,
      isFallback: sawFallback,
      asOf,
    };
  }

  private buildTrendItem(rowsOldestFirst: MarketCandle[]): MarketTrendItemDto {
    const latest = rowsOldestFirst[rowsOldestFirst.length - 1]!;
    const prev = rowsOldestFirst.length >= 2 ? rowsOldestFirst[rowsOldestFirst.length - 2]! : latest;
    const closes = rowsOldestFirst.map((r) => r.close.toString());

    const { changeAmount, changePct } = calculateChangeStats(
      latest.close.toString(),
      prev.close.toString(),
    );
    const sma5 = calculateSma(closes, 5);
    const sma20 = calculateSma(closes, 20);
    const volatilityPct = calculateVolatilityPct(closes.slice(-20));
    const direction = classifyTrendDirection(latest.close.toString(), sma5, sma20);

    return {
      symbol: latest.symbol,
      displayName: latest.displayName,
      market: latest.market as MarketCategory,
      currencyCode: latest.currencyCode.trim(),
      latestDate: toDateStr(latest.candleDate),
      latestClose: latest.close.toString(),
      previousClose: prev.close.toString(),
      changeAmount,
      changePct,
      volume: latest.volume.toString(),
      sma5,
      sma20,
      volatilityPct,
      direction,
      source: latest.source,
      asOf: latest.fetchedAt.toISOString(),
    };
  }

  async getTrends(query: GetMarketTrendsQuery): Promise<MarketTrendsResponseDto> {
    await this.ensureSeeded();

    const rows = await this.prisma.marketCandle.findMany({
      orderBy: [{ symbol: 'asc' }, { candleDate: 'asc' }],
    });

    const grouped = new Map<string, MarketCandle[]>();
    for (const row of rows) {
      const list = grouped.get(row.symbol) ?? [];
      list.push(row);
      grouped.set(row.symbol, list);
    }

    let items: MarketTrendItemDto[] = [];
    for (const list of grouped.values()) {
      if (list.length === 0) continue;
      items.push(this.buildTrendItem(list));
    }

    if (query.market) {
      items = items.filter((i) => i.market === query.market);
    }
    if (query.search) {
      const q = query.search.toLowerCase();
      items = items.filter(
        (i) => i.symbol.toLowerCase().includes(q) || i.displayName.toLowerCase().includes(q),
      );
    }

    const sources = new Set(items.map((i) => i.source));
    const isFallback = items.some((i) => i.source === 'LOCAL_FALLBACK');
    const source =
      sources.size === 0
        ? 'LOCAL_FALLBACK'
        : sources.size === 1
          ? Array.from(sources)[0]!
          : 'MIXED';
    const asOf =
      items.length > 0
        ? items.reduce((latest, i) => (i.asOf > latest ? i.asOf : latest), items[0]!.asOf)
        : new Date().toISOString();

    return {
      items,
      source,
      asOf,
      isFallback,
      disclaimer: MARKET_EDUCATIONAL_DISCLAIMER,
    };
  }

  async getCandles(symbol: string, days = 30): Promise<MarketCandlesResponseDto> {
    await this.ensureSeeded();

    const normalized = symbol.trim().toUpperCase();
    const allRows = await this.prisma.marketCandle.findMany({
      where: { symbol: normalized },
      orderBy: { candleDate: 'asc' },
    });

    if (allRows.length === 0) {
      throw new NotFoundException({
        code: 'MARKET_SYMBOL_NOT_FOUND',
        message: `Không tìm thấy dữ liệu nến cho mã ${normalized}`,
      });
    }

    const closesAll = allRows.map((r) => r.close.toString());
    const enriched: MarketCandleDto[] = allRows.map((r, idx) => {
      const prefix = closesAll.slice(0, idx + 1);
      return {
        date: toDateStr(r.candleDate),
        open: r.open.toString(),
        high: r.high.toString(),
        low: r.low.toString(),
        close: r.close.toString(),
        volume: r.volume.toString(),
        sma5: calculateSma(prefix, 5),
        sma20: calculateSma(prefix, 20),
      };
    });

    const sliced = enriched.slice(-days);
    const latest = allRows[allRows.length - 1]!;

    return {
      symbol: latest.symbol,
      displayName: latest.displayName,
      market: latest.market as MarketCategory,
      currencyCode: latest.currencyCode.trim(),
      candles: sliced,
      source: latest.source,
      asOf: latest.fetchedAt.toISOString(),
      isFallback: latest.source === 'LOCAL_FALLBACK',
      disclaimer: MARKET_EDUCATIONAL_DISCLAIMER,
    };
  }

  async getDailyDigest(): Promise<MarketDailyDigestDto> {
    const trends = await this.getTrends({});
    const metrics = buildDailyDigestMetrics(trends.items);
    const digestDateStr =
      trends.items.length > 0
        ? trends.items.reduce(
            (latest, i) => (i.latestDate > latest ? i.latestDate : latest),
            trends.items[0]!.latestDate,
          )
        : toDateStr(new Date());
    const digestDate = new Date(`${digestDateStr}T00:00:00.000Z`);
    const asOfDate = new Date(trends.asOf);

    await this.prisma.marketDailyDigest.upsert({
      where: { digestDate },
      update: {
        marketBreadthUp: metrics.marketBreadth.up,
        marketBreadthDown: metrics.marketBreadth.down,
        marketBreadthFlat: metrics.marketBreadth.flat,
        avgChangePct: metrics.avgChangePct,
        topGainerSymbol: metrics.topGainer?.symbol ?? null,
        topGainerPct: metrics.topGainer?.changePct ?? null,
        topLoserSymbol: metrics.topLoser?.symbol ?? null,
        topLoserPct: metrics.topLoser?.changePct ?? null,
        summaryText: metrics.summaryText,
        source: trends.source,
        asOf: asOfDate,
      },
      create: {
        digestDate,
        marketBreadthUp: metrics.marketBreadth.up,
        marketBreadthDown: metrics.marketBreadth.down,
        marketBreadthFlat: metrics.marketBreadth.flat,
        avgChangePct: metrics.avgChangePct,
        topGainerSymbol: metrics.topGainer?.symbol ?? null,
        topGainerPct: metrics.topGainer?.changePct ?? null,
        topLoserSymbol: metrics.topLoser?.symbol ?? null,
        topLoserPct: metrics.topLoser?.changePct ?? null,
        summaryText: metrics.summaryText,
        source: trends.source,
        asOf: asOfDate,
      },
    });

    return {
      digestDate: digestDateStr,
      marketBreadth: metrics.marketBreadth,
      avgChangePct: metrics.avgChangePct,
      topGainer: metrics.topGainer,
      topLoser: metrics.topLoser,
      summaryText: metrics.summaryText,
      highlights: metrics.highlights,
      source: trends.source,
      asOf: trends.asOf,
      isFallback: trends.isFallback,
      disclaimer: MARKET_EDUCATIONAL_DISCLAIMER,
    };
  }

  async syncWatchlistForScheduler(requestedSymbols?: string[]): Promise<{
    syncedSymbols: string[];
    candlesUpserted: number;
    source: string;
    isFallback: boolean;
    asOf: string;
  }> {
    const result = await this.syncWatchlistInternal(requestedSymbols);
    await this.getDailyDigest();
    return result;
  }

  async syncMarket(
    userId: string,
    dto: SyncMarketRequest,
    ipAddress?: string,
  ): Promise<MarketSyncResponseDto> {
    const result = await this.syncWatchlistForScheduler(dto.symbols);

    await this.auditService.record({
      userId,
      entityType: 'market_data',
      entityId: userId,
      action: 'MARKET_SYNC',
      afterState: {
        syncedSymbols: result.syncedSymbols,
        candlesUpserted: result.candlesUpserted,
        source: result.source,
        isFallback: result.isFallback,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      ...result,
      disclaimer: MARKET_EDUCATIONAL_DISCLAIMER,
    };
  }
}
