import {
  MARKET_EDUCATIONAL_DISCLAIMER,
  type MarketSyncConfigDto,
  type MarketSyncRunDto,
  type MarketSyncStatusResponseDto,
  type SyncRunStatus,
  type SyncTriggerType,
  type TriggerMarketSyncRequest,
  type UpdateMarketSyncConfigRequest,
  type VolatilityAlertItemDto,
} from '@mywealth/shared';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { MarketSyncConfig, MarketSyncRun, Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { FX_RATE_PROVIDER, type FxRateProvider } from './fx-rate.provider';
import { MarketService } from './market.service';
import { detectVolatilityAlerts } from './volatility-alert.calculator';

function mapConfig(row: MarketSyncConfig | null): MarketSyncConfigDto {
  if (!row) {
    return {
      isEnabled: false,
      intervalMinutes: 60,
      syncMarketPrices: true,
      syncFxRates: true,
      volatilityAlertThresholdPct: '3.0000',
      lastRunAt: null,
      updatedAt: null,
    };
  }
  return {
    isEnabled: row.isEnabled,
    intervalMinutes: row.intervalMinutes,
    syncMarketPrices: row.syncMarketPrices,
    syncFxRates: row.syncFxRates,
    volatilityAlertThresholdPct: row.volatilityAlertThresholdPct.toString(),
    lastRunAt: row.lastRunAt ? row.lastRunAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapRun(row: MarketSyncRun): MarketSyncRunDto {
  const alerts = Array.isArray(row.volatilityAlerts)
    ? (row.volatilityAlerts as unknown as VolatilityAlertItemDto[])
    : [];
  return {
    id: row.id,
    triggerType: row.triggerType as SyncTriggerType,
    status: row.status as SyncRunStatus,
    marketSymbolsSynced: row.marketSymbolsSynced,
    fxRatesSynced: row.fxRatesSynced,
    marketSource: row.marketSource,
    fxSource: row.fxSource,
    volatilityAlerts: alerts,
    errorMessage: row.errorMessage,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
  };
}

@Injectable()
export class MarketSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MarketSyncService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private isTickRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly marketService: MarketService,
    @Inject(FX_RATE_PROVIDER) private readonly fxProvider: FxRateProvider,
  ) {}

  private isCronEnabledOnServer(): boolean {
    return (
      process.env.NODE_ENV !== 'test' &&
      (process.env.MARKET_SYNC_CRON_ENABLED ?? 'true').toLowerCase() !== 'false'
    );
  }

  onModuleInit(): void {
    if (!this.isCronEnabledOnServer()) {
      return;
    }
    this.timer = setInterval(() => {
      void this.processDueSchedules();
    }, 60_000);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
    this.logger.log('Market & FX scheduled sync ticker initialized (60s check interval)');
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async processDueSchedules(): Promise<void> {
    if (this.isTickRunning) return;
    this.isTickRunning = true;
    try {
      const enabledConfigs = await this.prisma.marketSyncConfig.findMany({
        where: { isEnabled: true },
      });
      const nowMs = Date.now();
      for (const cfg of enabledConfigs) {
        const lastMs = cfg.lastRunAt ? cfg.lastRunAt.getTime() : 0;
        const intervalMs = cfg.intervalMinutes * 60_000;
        if (nowMs - lastMs >= intervalMs) {
          await this.runNow(
            cfg.userId,
            {
              syncMarketPrices: cfg.syncMarketPrices,
              syncFxRates: cfg.syncFxRates,
            },
            undefined,
            'CRON',
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Scheduled sync tick failed: ${msg}`);
    } finally {
      this.isTickRunning = false;
    }
  }

  async getConfig(userId: string): Promise<MarketSyncConfigDto> {
    const row = await this.prisma.marketSyncConfig.findUnique({ where: { userId } });
    return mapConfig(row);
  }

  async updateConfig(
    userId: string,
    dto: UpdateMarketSyncConfigRequest,
    ipAddress?: string,
  ): Promise<MarketSyncConfigDto> {
    const existing = await this.prisma.marketSyncConfig.findUnique({ where: { userId } });
    const thresholdFixed = new Decimal(dto.volatilityAlertThresholdPct).toFixed(
      4,
      Decimal.ROUND_HALF_UP,
    );

    const saved = await this.prisma.marketSyncConfig.upsert({
      where: { userId },
      create: {
        userId,
        isEnabled: dto.isEnabled,
        intervalMinutes: dto.intervalMinutes,
        syncMarketPrices: dto.syncMarketPrices,
        syncFxRates: dto.syncFxRates,
        volatilityAlertThresholdPct: thresholdFixed,
      },
      update: {
        isEnabled: dto.isEnabled,
        intervalMinutes: dto.intervalMinutes,
        syncMarketPrices: dto.syncMarketPrices,
        syncFxRates: dto.syncFxRates,
        volatilityAlertThresholdPct: thresholdFixed,
      },
    });

    await this.auditService.record({
      userId,
      entityType: 'market_sync_config',
      entityId: saved.id,
      action: 'MARKET_SYNC_CONFIG_UPDATED',
      beforeState: existing
        ? {
            isEnabled: existing.isEnabled,
            intervalMinutes: existing.intervalMinutes,
            syncMarketPrices: existing.syncMarketPrices,
            syncFxRates: existing.syncFxRates,
            volatilityAlertThresholdPct: existing.volatilityAlertThresholdPct.toString(),
          }
        : null,
      afterState: {
        isEnabled: saved.isEnabled,
        intervalMinutes: saved.intervalMinutes,
        syncMarketPrices: saved.syncMarketPrices,
        syncFxRates: saved.syncFxRates,
        volatilityAlertThresholdPct: saved.volatilityAlertThresholdPct.toString(),
      },
      ipAddress: ipAddress ?? null,
    });

    return mapConfig(saved);
  }

  async getStatus(userId: string): Promise<MarketSyncStatusResponseDto> {
    const [config, runs] = await Promise.all([
      this.getConfig(userId),
      this.prisma.marketSyncRun.findMany({
        where: { OR: [{ userId }, { userId: null }] },
        orderBy: { startedAt: 'desc' },
        take: 20,
      }),
    ]);

    const mappedRuns = runs.map(mapRun);
    const latestWithAlerts = mappedRuns.find((r) => r.volatilityAlerts.length > 0);

    return {
      config,
      cronEnabledOnServer: this.isCronEnabledOnServer(),
      runs: mappedRuns,
      latestVolatilityAlerts: latestWithAlerts?.volatilityAlerts ?? [],
      disclaimer: MARKET_EDUCATIONAL_DISCLAIMER,
    };
  }

  private async upsertSystemFxRates(): Promise<{ count: number; source: string }> {
    const fxResult = await this.fxProvider.fetchQuotes();
    let count = 0;

    for (const q of fxResult.quotes) {
      const effectiveDate = new Date(`${q.effectiveDate}T00:00:00.000Z`);
      const existing = await this.prisma.fxRate.findFirst({
        where: {
          userId: null,
          baseCurrency: q.baseCurrency,
          quoteCurrency: q.quoteCurrency,
          effectiveDate,
        },
      });
      if (existing) {
        await this.prisma.fxRate.update({
          where: { id: existing.id },
          data: {
            rate: q.rate,
            source: fxResult.source,
          },
        });
      } else {
        await this.prisma.fxRate.create({
          data: {
            userId: null,
            baseCurrency: q.baseCurrency,
            quoteCurrency: q.quoteCurrency,
            rate: q.rate,
            effectiveDate,
            source: fxResult.source,
          },
        });
      }
      count += 1;
    }

    return { count, source: fxResult.source };
  }

  async runNow(
    userId: string | null,
    dto: TriggerMarketSyncRequest,
    ipAddress?: string,
    triggerType: SyncTriggerType = 'MANUAL',
  ): Promise<MarketSyncRunDto> {
    const config = userId ? await this.getConfig(userId) : mapConfig(null);
    const doMarket = dto.syncMarketPrices ?? config.syncMarketPrices;
    const doFx = dto.syncFxRates ?? config.syncFxRates;

    let marketSymbolsSynced = 0;
    let fxRatesSynced = 0;
    let marketSource: string | null = null;
    let fxSource: string | null = null;
    let volatilityAlerts: VolatilityAlertItemDto[] = [];
    const errors: string[] = [];

    const startedAt = new Date();

    if (doMarket) {
      try {
        const res = await this.marketService.syncWatchlistForScheduler();
        marketSymbolsSynced = res.syncedSymbols.length;
        marketSource = res.source;
        const trends = await this.marketService.getTrends({});
        volatilityAlerts = detectVolatilityAlerts(
          trends.items,
          config.volatilityAlertThresholdPct,
        );
      } catch (err) {
        errors.push(`Market sync: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (doFx) {
      try {
        const fxRes = await this.upsertSystemFxRates();
        fxRatesSynced = fxRes.count;
        fxSource = fxRes.source;
      } catch (err) {
        errors.push(`FX sync: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const finishedAt = new Date();
    const status: SyncRunStatus =
      errors.length === 0
        ? 'SUCCESS'
        : marketSymbolsSynced > 0 || fxRatesSynced > 0
          ? 'PARTIAL'
          : 'FAILED';

    const run = await this.prisma.marketSyncRun.create({
      data: {
        userId,
        triggerType,
        status,
        marketSymbolsSynced,
        fxRatesSynced,
        marketSource,
        fxSource,
        volatilityAlerts: volatilityAlerts as unknown as Prisma.InputJsonValue,
        errorMessage: errors.length > 0 ? errors.join(' | ') : null,
        startedAt,
        finishedAt,
      },
    });

    if (userId) {
      await this.prisma.marketSyncConfig.upsert({
        where: { userId },
        create: {
          userId,
          isEnabled: config.isEnabled,
          intervalMinutes: config.intervalMinutes,
          syncMarketPrices: config.syncMarketPrices,
          syncFxRates: config.syncFxRates,
          volatilityAlertThresholdPct: config.volatilityAlertThresholdPct,
          lastRunAt: finishedAt,
        },
        update: {
          lastRunAt: finishedAt,
        },
      });

      await this.auditService.record({
        userId,
        entityType: 'market_sync_run',
        entityId: run.id,
        action: 'MARKET_FX_SYNC_RUN',
        afterState: {
          triggerType,
          status,
          marketSymbolsSynced,
          fxRatesSynced,
          marketSource,
          fxSource,
          volatilityAlertCount: volatilityAlerts.length,
        },
        ipAddress: ipAddress ?? null,
      });
    }

    return mapRun(run);
  }
}
