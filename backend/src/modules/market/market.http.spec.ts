import { MARKET_EDUCATIONAL_DISCLAIMER } from '@mywealth/shared';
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
import {
  DEFAULT_WATCHLIST,
  MARKET_DATA_PROVIDER,
  generateDeterministicFallbackCandles,
  type MarketDataProvider,
} from './market-data.provider';
import { MarketModule } from './market.module';

describe('Market Trends & Daily Digest HTTP Integration', () => {
  let app: INestApplication;
  const SECRET = 'market-test-access-secret-32-chars!!';
  const USER_A = '11111111-1111-4111-8111-111111111111';

  const candleStore = new Map<string, any>();
  const digestStore = new Map<string, any>();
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
      findMany: jest.fn().mockImplementation(async ({ where }: any = {}) => {
        let rows = Array.from(candleStore.values());
        if (where?.symbol) {
          rows = rows.filter((r) => r.symbol === where.symbol);
        }
        return rows.sort((a, b) => {
          const s = a.symbol.localeCompare(b.symbol);
          if (s !== 0) return s;
          return a.candleDate.getTime() - b.candleDate.getTime();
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
    auditLog: {
      create: jest.fn().mockImplementation(async ({ data }: any) => {
        auditLogs.push(data);
        return { id: `audit-${auditLogs.length}`, ...data };
      }),
    },
  };

  const fallbackProvider: MarketDataProvider = {
    getWatchlist: () => DEFAULT_WATCHLIST,
    fetchCandles: async (symbol: string, days = 60) => {
      const upper = symbol.trim().toUpperCase();
      const instrument = DEFAULT_WATCHLIST.find((w) => w.symbol === upper);
      if (!instrument) {
        throw new Error(`UNKNOWN_SYMBOL:${upper}`);
      }
      return {
        instrument,
        candles: generateDeterministicFallbackCandles(instrument, days),
        source: 'LOCAL_FALLBACK',
        isFallback: true,
        asOf: '2026-12-26T12:00:00.000Z',
      };
    },
  };

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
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
      .useValue(fallbackProvider)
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
    candleStore.clear();
    digestStore.clear();
    auditLogs.length = 0;
  });

  it('rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/market/trends').expect(401);
    await request(app.getHttpServer()).get('/api/v1/market/daily-digest').expect(401);
    await request(app.getHttpServer()).post('/api/v1/market/sync').send({}).expect(401);
  });

  it('returns seeded trends, filters by market/search, and preserves decimal strings + disclaimer', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/market/trends?market=VN')
      .set('Cookie', [signCookie(USER_A)])
      .expect(200);

    const data = res.body.data;
    expect(data.source).toBe('LOCAL_FALLBACK');
    expect(data.isFallback).toBe(true);
    expect(data.disclaimer).toBe(MARKET_EDUCATIONAL_DISCLAIMER);
    expect(data.items.length).toBeGreaterThanOrEqual(4);
    for (const item of data.items) {
      expect(item.market).toBe('VN');
      expect(typeof item.latestClose).toBe('string');
      expect(typeof item.changePct).toBe('string');
      expect(typeof item.volatilityPct).toBe('string');
      expect(item.source).toBe('LOCAL_FALLBACK');
    }

    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/market/trends?search=fpt')
      .set('Cookie', [signCookie(USER_A)])
      .expect(200);
    expect(searchRes.body.data.items).toHaveLength(1);
    expect(searchRes.body.data.items[0].symbol).toBe('FPT');
  });

  it('returns candles with SMA5/SMA20 and 404 for unknown symbol', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/market/instruments/FPT/candles?days=30')
      .set('Cookie', [signCookie(USER_A)])
      .expect(200);

    const data = res.body.data;
    expect(data.symbol).toBe('FPT');
    expect(data.candles).toHaveLength(30);
    expect(data.disclaimer).toBe(MARKET_EDUCATIONAL_DISCLAIMER);
    expect(typeof data.candles[0].close).toBe('string');
    expect(typeof data.candles[29].sma5).toBe('string');
    expect(typeof data.candles[29].sma20).toBe('string');

    const missing = await request(app.getHttpServer())
      .get('/api/v1/market/instruments/NOPE/candles')
      .set('Cookie', [signCookie(USER_A)])
      .expect(404);
    expect(missing.body.error.code).toBe('MARKET_SYMBOL_NOT_FOUND');
  });

  it('generates daily digest and records audit_logs on POST /market/sync', async () => {
    const digestRes = await request(app.getHttpServer())
      .get('/api/v1/market/daily-digest')
      .set('Cookie', [signCookie(USER_A)])
      .expect(200);

    const digest = digestRes.body.data;
    expect(digest.marketBreadth.total).toBe(DEFAULT_WATCHLIST.length);
    expect(typeof digest.avgChangePct).toBe('string');
    expect(digest.disclaimer).toBe(MARKET_EDUCATIONAL_DISCLAIMER);
    expect(digestStore.size).toBe(1);

    const syncRes = await request(app.getHttpServer())
      .post('/api/v1/market/sync')
      .set('Cookie', [signCookie(USER_A)])
      .send({ symbols: ['FPT', 'VNINDEX'] })
      .expect(201);

    expect(syncRes.body.data.syncedSymbols).toEqual(['FPT', 'VNINDEX']);
    expect(syncRes.body.data.candlesUpserted).toBe(120);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('MARKET_SYNC');
    expect(auditLogs[0].userId).toBe(USER_A);
  });
});
