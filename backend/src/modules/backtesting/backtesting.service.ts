import {
  BACKTESTING_HYPOTHETICAL_DISCLAIMER,
  type BacktestEngineSource,
  type BacktestHealthDto,
  type BacktestResultDto,
  type BacktestStrategyType,
  type RunBacktestRequest,
} from '@mywealth/shared';
import { Injectable, Logger } from '@nestjs/common';
import type { BacktestRun, Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MarketService } from '../market/market.service';
import { runBacktestFallback, type FallbackBacktestOutput } from './backtesting.fallback';

function mapRun(row: BacktestRun): BacktestResultDto {
  const payload = (row.resultJson ?? {}) as Partial<FallbackBacktestOutput>;
  return {
    id: row.id,
    symbol: row.symbol,
    strategyType: row.strategyType as BacktestStrategyType,
    params: (row.paramsJson ?? {}) as Record<string, string | number>,
    initialCapital: row.initialCapital.toString(),
    finalEquity: row.finalEquity.toString(),
    totalReturnPct: row.totalReturnPct.toString(),
    maxDrawdownPct: row.maxDrawdownPct.toString(),
    winRatePct: row.winRatePct.toString(),
    profitFactor: row.profitFactor ? row.profitFactor.toString() : null,
    totalTrades: row.totalTrades,
    winningTrades: payload.winningTrades ?? 0,
    losingTrades: payload.losingTrades ?? 0,
    engineSource: row.engineSource as BacktestEngineSource,
    trades: Array.isArray(payload.trades) ? payload.trades : [],
    equityCurve: Array.isArray(payload.equityCurve) ? payload.equityCurve : [],
    disclaimer: BACKTESTING_HYPOTHETICAL_DISCLAIMER,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class BacktestingService {
  private readonly logger = new Logger(BacktestingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly marketService: MarketService,
  ) {}

  private getPythonUrl(): string {
    return (process.env.BACKTESTING_SERVICE_URL ?? 'http://localhost:8001').replace(/\/+$/, '');
  }

  async checkHealth(): Promise<BacktestHealthDto> {
    const url = this.getPythonUrl();
    let pythonAvailable = false;
    if (process.env.NODE_ENV !== 'test' && typeof fetch === 'function') {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const res = await fetch(`${url}/health`, { signal: controller.signal });
        pythonAvailable = res.ok;
      } catch {
        pythonAvailable = false;
      } finally {
        clearTimeout(timer);
      }
    }
    return {
      pythonServiceUrl: url,
      pythonAvailable,
      activeDefaultEngine: pythonAvailable ? 'PYTHON_FASTAPI' : 'TS_FALLBACK',
      disclaimer: BACKTESTING_HYPOTHETICAL_DISCLAIMER,
    };
  }

  async getRuns(userId: string): Promise<BacktestResultDto[]> {
    const rows = await this.prisma.backtestRun.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return rows.map(mapRun);
  }

  async run(
    userId: string,
    dto: RunBacktestRequest,
    ipAddress?: string,
  ): Promise<BacktestResultDto> {
    const symbol = dto.symbol.trim().toUpperCase();
    const candleData = await this.marketService.getCandles(symbol, dto.days);

    let engineSource: BacktestEngineSource = 'TS_FALLBACK';
    let output: FallbackBacktestOutput | null = null;

    if (process.env.BACKTESTING_SERVICE_DISABLED !== 'true' && typeof fetch === 'function') {
      const url = `${this.getPythonUrl()}/backtest/run`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            symbol,
            strategyType: dto.strategyType,
            candles: candleData.candles.map((c) => ({
              date: c.date,
              open: c.open,
              high: c.high,
              low: c.low,
              close: c.close,
              volume: c.volume,
            })),
            initialCapital: dto.initialCapital,
            feePct: dto.feePct,
            slippagePct: dto.slippagePct,
            fastWindow: dto.fastWindow,
            slowWindow: dto.slowWindow,
            meanReversionDropPct: dto.meanReversionDropPct,
            quantityPrecision: dto.quantityPrecision,
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as FallbackBacktestOutput;
          output = json;
          engineSource = 'PYTHON_FASTAPI';
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Python backtesting service unavailable, using TS_FALLBACK: ${msg}`);
      } finally {
        clearTimeout(timer);
      }
    }

    if (!output) {
      output = runBacktestFallback({
        strategyType: dto.strategyType,
        candles: candleData.candles,
        initialCapital: dto.initialCapital,
        feePct: dto.feePct,
        slippagePct: dto.slippagePct,
        fastWindow: dto.fastWindow,
        slowWindow: dto.slowWindow,
        meanReversionDropPct: dto.meanReversionDropPct,
        quantityPrecision: dto.quantityPrecision,
      });
      engineSource = 'TS_FALLBACK';
    }

    const paramsObj = {
      days: dto.days,
      feePct: dto.feePct,
      slippagePct: dto.slippagePct,
      fastWindow: dto.fastWindow,
      slowWindow: dto.slowWindow,
      meanReversionDropPct: dto.meanReversionDropPct,
      quantityPrecision: dto.quantityPrecision,
    };

    const saved = await this.prisma.backtestRun.create({
      data: {
        userId,
        symbol,
        strategyType: dto.strategyType,
        paramsJson: paramsObj as unknown as Prisma.InputJsonValue,
        initialCapital: dto.initialCapital,
        finalEquity: output.finalEquity,
        totalReturnPct: output.totalReturnPct,
        maxDrawdownPct: output.maxDrawdownPct,
        winRatePct: output.winRatePct,
        profitFactor: output.profitFactor,
        totalTrades: output.totalTrades,
        engineSource,
        resultJson: output as unknown as Prisma.InputJsonValue,
      },
    });

    await this.auditService.record({
      userId,
      entityType: 'backtest_run',
      entityId: saved.id,
      action: 'BACKTEST_RUN',
      afterState: {
        symbol,
        strategyType: dto.strategyType,
        engineSource,
        totalTrades: output.totalTrades,
        totalReturnPct: output.totalReturnPct,
      },
      ipAddress: ipAddress ?? null,
    });

    return mapRun(saved);
  }
}
