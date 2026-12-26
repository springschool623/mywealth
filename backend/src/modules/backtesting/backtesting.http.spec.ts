import { BACKTESTING_HYPOTHETICAL_DISCLAIMER } from '@mywealth/shared';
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
import { MarketService } from '../market/market.service';
import { BacktestingModule } from './backtesting.module';

describe('Backtesting HTTP Integration', () => {
  let app: INestApplication;
  const SECRET = 'backtest-test-access-secret-32!!!!';
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const runs: any[] = [];
  const auditLogs: any[] = [];

  const signCookie = (userId: string) => {
    const token = jwt.sign(
      { sub: userId, email: 'a@example.com', role: 'USER', type: 'access' },
      SECRET,
      { expiresIn: '15m' },
    );
    return `${ACCESS_TOKEN_COOKIE}=${token}`;
  };

  const mockMarketService = {
    getCandles: jest.fn().mockResolvedValue({
      symbol: 'FPT',
      displayName: 'FPT Corporation',
      market: 'VN',
      currencyCode: 'VND',
      source: 'LOCAL_FALLBACK',
      asOf: '2026-12-26T00:00:00.000Z',
      isFallback: true,
      disclaimer: 'info',
      candles: [
        '100', '100', '100', '100', '100',
        '96', '94', '92', '95', '102',
        '108', '114', '118', '112', '105',
        '98', '95', '99', '103', '106',
      ].map((c, i) => ({
        date: `2026-12-${String(i + 1).padStart(2, '0')}`,
        open: c,
        high: c,
        low: c,
        close: c,
        volume: '1000',
        sma5: null,
        sma20: null,
      })),
    }),
  };

  const mockPrisma = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    backtestRun: {
      findMany: jest.fn().mockImplementation(async () => [...runs].reverse()),
      create: jest.fn().mockImplementation(async ({ data }: any) => {
        const row = {
          id: `44444444-4444-4444-8444-${String(runs.length + 1).padStart(12, '0')}`,
          ...data,
          initialCapital: new Decimal(data.initialCapital),
          finalEquity: new Decimal(data.finalEquity),
          totalReturnPct: new Decimal(data.totalReturnPct),
          maxDrawdownPct: new Decimal(data.maxDrawdownPct),
          winRatePct: new Decimal(data.winRatePct),
          profitFactor: data.profitFactor ? new Decimal(data.profitFactor) : null,
          createdAt: new Date('2026-12-26T14:00:00.000Z'),
        };
        runs.push(row);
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

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    process.env.FEATURE_BACKTESTING_ENABLED = 'true';
    process.env.BACKTESTING_SERVICE_DISABLED = 'true';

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
        BacktestingModule,
      ],
      providers: [
        { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(MarketService)
      .useValue(mockMarketService)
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
    runs.length = 0;
    auditLogs.length = 0;
  });

  it('rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/backtesting/runs').expect(401);
    await request(app.getHttpServer()).post('/api/v1/backtesting/run').send({}).expect(401);
  });

  it('runs fallback backtest, saves run, audits UUID entityId, and attaches HYPOTHETICAL disclaimer', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/backtesting/run')
      .set('Cookie', [signCookie(USER_A)])
      .send({
        symbol: 'FPT',
        strategyType: 'SMA_CROSSOVER',
        days: 20,
        initialCapital: '10000000',
        fastWindow: 2,
        slowWindow: 5,
      })
      .expect(201);

    expect(res.body.data.engineSource).toBe('TS_FALLBACK');
    expect(res.body.data.disclaimer).toBe(BACKTESTING_HYPOTHETICAL_DISCLAIMER);
    expect(typeof res.body.data.finalEquity).toBe('string');
    expect(res.body.data.equityCurve).toHaveLength(20);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('BACKTEST_RUN');
    expect(auditLogs[0].entityId).toBe(res.body.data.id);

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/backtesting/runs')
      .set('Cookie', [signCookie(USER_A)])
      .expect(200);
    expect(listRes.body.data).toHaveLength(1);
  });

  it('returns 404 FEATURE_DISABLED when FEATURE_BACKTESTING_ENABLED is false', async () => {
    process.env.FEATURE_BACKTESTING_ENABLED = 'false';
    try {
      const res = await request(app.getHttpServer())
        .get('/api/v1/backtesting/runs')
        .set('Cookie', [signCookie(USER_A)])
        .expect(404);
      expect(res.body.error.code).toBe('FEATURE_DISABLED');
    } finally {
      process.env.FEATURE_BACKTESTING_ENABLED = 'true';
    }
  });
});
