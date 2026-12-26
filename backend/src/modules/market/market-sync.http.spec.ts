import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import Decimal from 'decimal.js';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { AuditModule } from '../../common/audit/audit.module';
import { AllExceptionsFilter } from '../../common/filters/all-exceptions.filter';
import { ResponseEnvelopeInterceptor } from '../../common/interceptors/response-envelope.interceptor';
import { PrismaModule } from '../../prisma/prisma.module';
import { PrismaService } from '../../prisma/prisma.service';
import { ACCESS_TOKEN_COOKIE } from '../auth/auth.constants';
import { AuthModule } from '../auth/auth.module';
import { FX_RATE_PROVIDER, type FxRateProvider } from './fx-rate.provider';
import {
  DEFAULT_WATCHLIST,
  MARKET_DATA_PROVIDER,
  generateDeterministicFallbackCandles,
  type MarketDataProvider,
} from './market-data.provider';
import { MarketModule } from './market.module';

describe('Market & FX Scheduled Sync HTTP Integration', () => {
  let app: INestApplication;
  const SECRET = 'market-sync-test-secret-32-chars!!';
  const USER_A = '11111111-1111-4111-8111-111111111111';

  const configStore = new Map<string, any>();
  const runStore: any[] = [];
  const candleStore = new Map<string, any>();
  const digestStore = new Map<string, any>();
  const fxStore: any[] = [];
  const auditLogs: any[] = [];

  const signCookie = (userId: string) => {
    const token = jwt.sign(
      { sub: userId, email: 'a@example.com', role: 'USER', type: 'access' },
      SECRET,
      { expiresIn: '15m' },
    );
    return `${ACCESS_TOKEN_COOKIE}=${token}`;
  };

  const mockPrisma = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    marketSyncConfig: {
      findUnique: jest.fn().mockImplementation(async ({ where }: any) => {
        return configStore.get(where.userId) ?? null;
      }),
      findMany: jest.fn().mockImplementation(async () => Array.from(configStore.values())),
      upsert: jest.fn().mockImplementation(async ({ where, create, update }: any) => {
        const existing = configStore.get(where.userId);
        const now = new Date('2026-12-26T14:00:00.000Z');
        const row = existing
          ? { ...existing, ...update, updatedAt: now }
          : {
              id: '22222222-2222-4222-8222-222222222222',
              ...create,
              lastRunAt: create.lastRunAt ?? null,
              updatedAt: now,
            };
        row.volatilityAlertThresholdPct = new Decimal(row.volatilityAlertThresholdPct);
        configStore.set(where.userId, row);
        return row;
      }),
    },
    marketSyncRun: {
      findMany: jest.fn().mockImplementation(async () => [...runStore].reverse()),
      create: jest.fn().mockImplementation(async ({ data }: any) => {
        const row = {
          id: `33333333-3333-4333-8333-${String(runStore.length + 1).padStart(12, '0')}`,
          ...data,
        };
        runStore.push(row);
        return row;
      }),
    },
    marketCandle: {
      count: jest.fn().mockImplementation(async () => candleStore.size),
      upsert: jest.fn().mockImplementation(async ({ where, create, update }: any) => {
        const key = `${where.symbol_candleDate.symbol}:${where.symbol_candleDate.candleDate.toISOString().slice(0, 10)}`;
        const existing = candleStore.get(key);
        const raw = existing ? { ...existing, ...update } : { id: `c-${candleStore.size + 1}`, ...create };
        const normalized = {
          ...raw,
          open: new Decimal(raw.open),
          high: new Decimal(raw.high),
          low: new Decimal(raw.low),
          close: new Decimal(raw.close),
          volume: new Decimal(raw.volume),
        };
        candleStore.set(key, normalized);
        return normalized;
      }),
      findMany: jest.fn().mockImplementation(async () => {
        return Array.from(candleStore.values()).sort((a, b) => {
          const s = a.symbol.localeCompare(b.symbol);
          return s !== 0 ? s : a.candleDate.getTime() - b.candleDate.getTime();
        });
      }),
    },
    marketDailyDigest: {
      upsert: jest.fn().mockImplementation(async ({ where, create, update }: any) => {
        const key = where.digestDate.toISOString().slice(0, 10);
        const row = digestStore.has(key) ? { ...digestStore.get(key), ...update } : { ...create };
        digestStore.set(key, row);
        return row;
      }),
    },
    fxRate: {
      findFirst: jest.fn().mockImplementation(async ({ where }: any) => {
        return (
          fxStore.find(
            (r) =>
              r.userId === where.userId &&
              r.baseCurrency === where.baseCurrency &&
              r.quoteCurrency === where.quoteCurrency &&
              r.effectiveDate.getTime() === where.effectiveDate.getTime(),
          ) ?? null
        );
      }),
      create: jest.fn().mockImplementation(async ({ data }: any) => {
        const row = { id: `fx-${fxStore.length + 1}`, ...data };
        fxStore.push(row);
        return row;
      }),
      update: jest.fn().mockImplementation(async ({ where, data }: any) => {
        const idx = fxStore.findIndex((r) => r.id === where.id);
        fxStore[idx] = { ...fxStore[idx], ...data };
        return fxStore[idx];
      }),
    },
    auditLog: {
      create: jest.fn().mockImplementation(async ({ data }: any) => {
        auditLogs.push(data);
        return { id: `audit-${auditLogs.length}`, ...data };
      }),
    },
  };

  const fallbackMarketProvider: MarketDataProvider = {
    getWatchlist: () => DEFAULT_WATCHLIST,
    fetchCandles: async (symbol: string, days = 60) => {
      const instrument = DEFAULT_WATCHLIST.find((w) => w.symbol === symbol.toUpperCase())!;
      return {
        instrument,
        candles: generateDeterministicFallbackCandles(instrument, days),
        source: 'LOCAL_FALLBACK',
        isFallback: true,
        asOf: '2026-12-26T14:00:00.000Z',
      };
    },
  };

  const fallbackFxProvider: FxRateProvider = {
    fetchQuotes: async () => ({
      source: 'LOCAL_FALLBACK',
      isFallback: true,
      asOf: '2026-12-26T14:00:00.000Z',
      quotes: [
        { baseCurrency: 'USD', quoteCurrency: 'VND', rate: '25400.00000000', effectiveDate: '2026-12-26' },
        { baseCurrency: 'EUR', quoteCurrency: 'VND', rate: '27459.45945946', effectiveDate: '2026-12-26' },
      ],
    }),
  };

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    process.env.MARKET_SYNC_CRON_ENABLED = 'false';

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => ({ JWT_ACCESS_SECRET: SECRET })],
        }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
        PrismaModule,
        AuditModule,
        AuthModule,
        MarketModule,
      ],
      providers: [
        { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(MARKET_DATA_PROVIDER)
      .useValue(fallbackMarketProvider)
      .overrideProvider(FX_RATE_PROVIDER)
      .useValue(fallbackFxProvider)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    configStore.clear();
    runStore.length = 0;
    candleStore.clear();
    digestStore.clear();
    fxStore.length = 0;
    auditLogs.length = 0;
  });

  it('rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/market-sync/status').expect(401);
    await request(app.getHttpServer()).put('/api/v1/market-sync/config').send({}).expect(401);
    await request(app.getHttpServer()).post('/api/v1/market-sync/run').send({}).expect(401);
  });

  it('saves config, runs market + system FX sync, computes volatility alerts, and audits with UUID entityId', async () => {
    const putRes = await request(app.getHttpServer())
      .put('/api/v1/market-sync/config')
      .set('Cookie', [signCookie(USER_A)])
      .send({
        isEnabled: true,
        intervalMinutes: 60,
        syncMarketPrices: true,
        syncFxRates: true,
        volatilityAlertThresholdPct: '0.5',
      })
      .expect(200);

    expect(putRes.body.data.isEnabled).toBe(true);
    expect(putRes.body.data.volatilityAlertThresholdPct).toBe('0.5');
    expect(auditLogs[0].action).toBe('MARKET_SYNC_CONFIG_UPDATED');

    const runRes = await request(app.getHttpServer())
      .post('/api/v1/market-sync/run')
      .set('Cookie', [signCookie(USER_A)])
      .send({})
      .expect(201);

    expect(runRes.body.data.status).toBe('SUCCESS');
    expect(runRes.body.data.triggerType).toBe('MANUAL');
    expect(runRes.body.data.marketSymbolsSynced).toBe(DEFAULT_WATCHLIST.length);
    expect(runRes.body.data.fxRatesSynced).toBe(2);
    expect(runRes.body.data.marketSource).toBe('LOCAL_FALLBACK');
    expect(runRes.body.data.fxSource).toBe('LOCAL_FALLBACK');
    expect(runRes.body.data.volatilityAlerts.length).toBeGreaterThan(0);

    // Ensure system FX rates are stored with userId = null (never overwriting user manual rates)
    expect(fxStore.every((r) => r.userId === null)).toBe(true);
    expect(auditLogs[1].action).toBe('MARKET_FX_SYNC_RUN');
    expect(auditLogs[1].entityId).toBe(runRes.body.data.id);

    const statusRes = await request(app.getHttpServer())
      .get('/api/v1/market-sync/status')
      .set('Cookie', [signCookie(USER_A)])
      .expect(200);
    expect(statusRes.body.data.runs).toHaveLength(1);
    expect(statusRes.body.data.latestVolatilityAlerts.length).toBeGreaterThan(0);
  });
});
