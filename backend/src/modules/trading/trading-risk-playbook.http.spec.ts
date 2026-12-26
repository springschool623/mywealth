import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { AuditModule } from '../../common/audit/audit.module';
import { AllExceptionsFilter } from '../../common/filters/all-exceptions.filter';
import { ResponseEnvelopeInterceptor } from '../../common/interceptors/response-envelope.interceptor';
import { PrismaModule } from '../../prisma/prisma.module';
import { PrismaService } from '../../prisma/prisma.service';
import { ACCESS_TOKEN_COOKIE } from '../auth/auth.constants';
import { AuthModule } from '../auth/auth.module';
import { PlaybookModule } from '../playbook/playbook.module';
import { RiskModule } from '../risk/risk.module';
import { TradingModule } from './trading.module';

describe('Trading, Risk & Playbook HTTP Integration (PAPER vs REAL Isolation)', () => {
  let app: INestApplication;
  const SECRET = 'trading-test-access-secret-32-chars';
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const NOW = new Date('2026-12-26T00:00:00.000Z');

  const signCookie = (userId: string) => {
    const token = jwt.sign({ sub: userId, email: 'a@example.com', role: 'USER', type: 'access' }, SECRET, {
      expiresIn: '15m',
    });
    return `${ACCESS_TOKEN_COOKIE}=${token}`;
  };

  const trades: Record<string, unknown>[] = [];
  const alerts: Record<string, unknown>[] = [];
  let seq = 1;
  const makeUuid = () => `77777777-7777-4777-8777-${String(seq++).padStart(12, '0')}`;

  const mockPrisma = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    riskProfile: {
      findUnique: jest.fn().mockResolvedValue({
        userId: USER_A,
        maxTradingAllocationPct: '10',
        maxRiskPerTradePct: '0.5',
        maxPortfolioDrawdownPct: '10',
        maxDailyLossPct: '2',
        maxConsecutiveLosses: 3,
        defaultPaperCapital: '100000000',
        updatedAt: NOW,
      }),
      create: jest.fn(),
      upsert: jest.fn(),
    },
    riskRule: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'rule-1',
          userId: USER_A,
          ruleType: 'MISSING_STOP_LOSS',
          thresholdValue: '1',
          scope: 'REAL',
          isEnabled: true,
          description: 'No SL alert',
          updatedAt: NOW,
        },
      ]),
      createMany: jest.fn(),
    },
    riskAlert: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const a = { id: makeUuid(), ...data, acknowledgedAt: null, createdAt: NOW };
        alerts.push(a);
        return a;
      }),
      findMany: jest.fn(async ({ where }: { where: { userId: string } }) =>
        alerts.filter((a) => a.userId === where.userId),
      ),
    },
    trade: {
      findMany: jest.fn(async ({ where }: { where: { userId: string; mode?: string; status?: string; id?: { in: string[] } } }) =>
        trades.filter((t) => {
          if (t.userId !== where.userId) return false;
          if (where.mode && t.mode !== where.mode) return false;
          if (where.status && t.status !== where.status) return false;
          if (where.id?.in && !where.id.in.includes(t.id as string)) return false;
          return true;
        }),
      ),
      findFirst: jest.fn(async ({ where }: { where: { id: string; userId: string } }) =>
        trades.find((t) => t.id === where.id && t.userId === where.userId) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: makeUuid(),
          ...data,
          exitPrice: null,
          netPnl: null,
          rMultiple: null,
          closedAt: null,
          exitReason: null,
          deletedAt: null,
          strategy: null,
          review: null,
          mistakeTags: [],
        };
        trades.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const t = trades.find((x) => x.id === where.id);
        if (!t) throw new Error('Not found');
        Object.assign(t, data);
        return t;
      }),
    },
    playbookNote: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: makeUuid(),
        ...data,
        strategy: null,
        tradeLinks: [],
        createdAt: NOW,
        updatedAt: NOW,
      })),
    },
    auditLog: {
      create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    },
  };

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
        PrismaModule,
        AuditModule,
        AuthModule,
        RiskModule,
        TradingModule,
        PlaybookModule,
      ],
      providers: [
        { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects missing mode on /trading/trades and blocks PAPER trade linking real account', async () => {
    const cookieA = signCookie(USER_A);
    await request(app.getHttpServer()).get('/api/v1/trading/trades').set('Cookie', cookieA).expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/trading/trades')
      .set('Cookie', cookieA)
      .send({
        mode: 'PAPER',
        accountId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        symbol: 'VCB',
        market: 'VN_STOCK',
        direction: 'LONG',
        currencyCode: 'VND',
        quantity: '100',
        entryPrice: '90000',
      })
      .expect(400);
  });

  it('creates risk alert on REAL trade without Stop Loss, isolates PAPER analytics, and blocks User B', async () => {
    const cookieA = signCookie(USER_A);
    const cookieB = signCookie(USER_B);

    const realRes = await request(app.getHttpServer())
      .post('/api/v1/trading/trades')
      .set('Cookie', cookieA)
      .send({
        mode: 'REAL',
        symbol: 'FPT',
        market: 'VN_STOCK',
        direction: 'LONG',
        currencyCode: 'VND',
        quantity: '100',
        entryPrice: '100000',
      })
      .expect(201);

    const realTradeId = realRes.body.data.id as string;
    expect(alerts.some((a) => a.alertType === 'MISSING_STOP_LOSS' && a.tradeId === realTradeId)).toBe(true);

    // User B cannot close User A's trade
    await request(app.getHttpServer())
      .post(`/api/v1/trading/trades/${realTradeId}/close`)
      .set('Cookie', cookieB)
      .send({ exitPrice: '110000' })
      .expect(404);

    // Close REAL trade with profit
    const closeRes = await request(app.getHttpServer())
      .post(`/api/v1/trading/trades/${realTradeId}/close`)
      .set('Cookie', cookieA)
      .send({ exitPrice: '110000', fees: '50000' })
      .expect(200);
    expect(closeRes.body.data.netPnl).toBe('950000');

    // PAPER analytics must remain 0 trades (never mixed with REAL)
    const paperAnalytics = await request(app.getHttpServer())
      .get('/api/v1/trading/analytics?mode=PAPER')
      .set('Cookie', cookieA)
      .expect(200);
    expect(paperAnalytics.body.data.totalTrades).toBe(0);

    // REAL analytics shows 1 trade
    const realAnalytics = await request(app.getHttpServer())
      .get('/api/v1/trading/analytics?mode=REAL')
      .set('Cookie', cookieA)
      .expect(200);
    expect(realAnalytics.body.data.totalTrades).toBe(1);
    expect(realAnalytics.body.data.totalNetPnl).toBe('950000');
  });
});
