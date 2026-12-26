import { AI_ASSISTANT_DISCLAIMER } from '@mywealth/shared';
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
import { DashboardService } from '../dashboard/dashboard.service';
import { RiskService } from '../risk/risk.service';
import { TradingService } from '../trading/trading.service';
import { AiAssistantModule } from './ai-assistant.module';

describe('AI Financial Assistant HTTP Integration', () => {
  let app: INestApplication;
  const SECRET = 'ai-assistant-test-access-secret-32!';
  const USER_A = '11111111-1111-4111-8111-111111111111';

  const consentStore = new Map<string, any>();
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
    aiAssistantConsent: {
      findUnique: jest.fn().mockImplementation(async ({ where }: any) => {
        return consentStore.get(where.userId) ?? null;
      }),
      upsert: jest.fn().mockImplementation(async ({ where, create, update }: any) => {
        const existing = consentStore.get(where.userId);
        const now = new Date('2026-12-26T12:00:00.000Z');
        const row = existing
          ? { ...existing, ...update, updatedAt: now }
          : { id: 'consent-1', ...create, updatedAt: now };
        consentStore.set(where.userId, row);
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

  const mockDashboardService = {
    getSummary: jest.fn().mockResolvedValue({
      reportingCurrency: 'VND',
      asOfDate: '2026-12-26',
      netWorth: '120000000',
      totalAssets: '130000000',
      totalLiabilities: '10000000',
      breakdown: {
        cashTotal: '80000000',
        manualAssetsTotal: '50000000',
        portfolioTotal: '0',
      },
      capitalBuckets: {
        EMERGENCY_SPENDING: { amount: '50000000', sharePct: '62.50' },
        LONG_TERM_INVESTMENT: { amount: '24000000', sharePct: '30.00' },
        TRADING: { amount: '6000000', sharePct: '7.50' },
      },
      monthlyCashFlow: {
        month: '2026-12',
        income: '25000000',
        expense: '15000000',
        savingsRatePct: '40.00',
      },
      emergencyFundMonths: '3.3',
      warnings: [],
      source: 'CALCULATED',
    }),
  };

  const mockRiskService = {
    getProfile: jest.fn().mockResolvedValue({
      maxTradingAllocationPct: '10.0000',
      maxRiskPerTradePct: '0.5000',
      maxPortfolioDrawdownPct: '10.0000',
      maxDailyLossPct: '2.0000',
      maxConsecutiveLosses: 3,
      defaultPaperCapital: '100000000',
      updatedAt: '2026-12-26T00:00:00.000Z',
      isLearningExample: true,
    }),
    getAlerts: jest.fn().mockResolvedValue([]),
  };

  const mockTradingService = {
    getAnalytics: jest.fn().mockImplementation(async (_userId: string, query: any) => ({
      mode: query.mode,
      initialCapital: '100000000',
      totalTrades: 2,
      winningTrades: 1,
      losingTrades: 1,
      breakevenTrades: 0,
      winRatePct: '50.00',
      totalNetPnl: '200000',
      grossProfit: '500000',
      grossLossAbs: '300000',
      avgWin: '500000',
      avgLoss: '300000',
      profitFactor: '1.67',
      expectancy: '100000',
      maxDrawdownAbs: '300000',
      maxDrawdownPct: '0.30',
      equityCurve: [],
      mistakeTagStats: [],
      followedPlanStats: {
        followedCount: 2,
        followedNetPnl: '200000',
        brokenCount: 0,
        brokenNetPnl: '0',
      },
    })),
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
        AiAssistantModule,
      ],
      providers: [
        { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(DashboardService)
      .useValue(mockDashboardService)
      .overrideProvider(RiskService)
      .useValue(mockRiskService)
      .overrideProvider(TradingService)
      .useValue(mockTradingService)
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
    consentStore.clear();
    auditLogs.length = 0;
    jest.clearAllMocks();
  });

  it('rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/ai-assistant/consent').expect(401);
    await request(app.getHttpServer()).get('/api/v1/ai-assistant/insights').expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/ai-assistant/ask')
      .send({ question: 'Net Worth?' })
      .expect(401);
  });

  it('blocks insights and ask with 403 AI_CONSENT_REQUIRED before consent', async () => {
    const res1 = await request(app.getHttpServer())
      .get('/api/v1/ai-assistant/insights')
      .set('Cookie', [signCookie(USER_A)])
      .expect(403);
    expect(res1.body.error.code).toBe('AI_CONSENT_REQUIRED');

    const res2 = await request(app.getHttpServer())
      .post('/api/v1/ai-assistant/ask')
      .set('Cookie', [signCookie(USER_A)])
      .send({ question: 'Net Worth?' })
      .expect(403);
    expect(res2.body.error.code).toBe('AI_CONSENT_REQUIRED');
  });

  it('saves consent with audit_logs, respects scopes, isolates PAPER/REAL, and refuses buy/sell', async () => {
    const putRes = await request(app.getHttpServer())
      .put('/api/v1/ai-assistant/consent')
      .set('Cookie', [signCookie(USER_A)])
      .send({
        isEnabled: true,
        allowCashFlow: true,
        allowRisk: false,
        allowTrading: true,
      })
      .expect(200);
    expect(putRes.body.data.isEnabled).toBe(true);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('AI_CONSENT_UPDATED');

    const insightsRes = await request(app.getHttpServer())
      .get('/api/v1/ai-assistant/insights?tradingMode=REAL')
      .set('Cookie', [signCookie(USER_A)])
      .expect(200);

    expect(insightsRes.body.data.scopesUsed).toEqual(['CASH_FLOW', 'TRADING']);
    expect(insightsRes.body.data.tradingMode).toBe('REAL');
    expect(insightsRes.body.data.isExternal).toBe(false);
    expect(insightsRes.body.data.disclaimer).toBe(AI_ASSISTANT_DISCLAIMER);
    expect(mockDashboardService.getSummary).toHaveBeenCalledTimes(1);
    expect(mockRiskService.getProfile).not.toHaveBeenCalled();
    expect(mockTradingService.getAnalytics).toHaveBeenCalledWith(USER_A, { mode: 'REAL' });

    const refusedRes = await request(app.getHttpServer())
      .post('/api/v1/ai-assistant/ask')
      .set('Cookie', [signCookie(USER_A)])
      .send({ question: 'Hôm nay nên mua gì?', tradingMode: 'PAPER' })
      .expect(201);
    expect(refusedRes.body.data.refused).toBe(true);

    const askRes = await request(app.getHttpServer())
      .post('/api/v1/ai-assistant/ask')
      .set('Cookie', [signCookie(USER_A)])
      .send({ question: 'Net Worth hiện tại của tôi là bao nhiêu?', tradingMode: 'PAPER' })
      .expect(201);
    expect(askRes.body.data.refused).toBe(false);
    expect(askRes.body.data.scopesUsed).toEqual(['CASH_FLOW']);
    expect(askRes.body.data.citations.length).toBeGreaterThan(0);

    // Revoke consent
    await request(app.getHttpServer())
      .put('/api/v1/ai-assistant/consent')
      .set('Cookie', [signCookie(USER_A)])
      .send({
        isEnabled: false,
        allowCashFlow: false,
        allowRisk: false,
        allowTrading: false,
      })
      .expect(200);
    expect(auditLogs[1].action).toBe('AI_CONSENT_REVOKED');

    await request(app.getHttpServer())
      .get('/api/v1/ai-assistant/insights')
      .set('Cookie', [signCookie(USER_A)])
      .expect(403);
  });
});
