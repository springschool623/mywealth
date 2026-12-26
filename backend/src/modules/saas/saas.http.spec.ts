import { SAAS_SANDBOX_DISCLAIMER } from '@mywealth/shared';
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
import { SaasModule } from './saas.module';

describe('SaaS Plans & Compliance HTTP Integration', () => {
  let app: INestApplication;
  const SECRET = 'saas-test-access-secret-32-chars!!';
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const subStore = new Map<string, any>();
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
    userSubscription: {
      findUnique: jest.fn().mockImplementation(async ({ where }: any) => subStore.get(where.userId) ?? null),
      create: jest.fn().mockImplementation(async ({ data }: any) => {
        const now = new Date('2026-12-26T14:00:00.000Z');
        const row = { id: '55555555-5555-4555-8555-555555555555', ...data, startedAt: now, updatedAt: now };
        subStore.set(data.userId, row);
        return row;
      }),
      update: jest.fn().mockImplementation(async ({ where, data }: any) => {
        const existing = subStore.get(where.userId);
        const row = { ...existing, ...data, updatedAt: new Date('2026-12-26T14:05:00.000Z') };
        subStore.set(where.userId, row);
        return row;
      }),
    },
    financialAccount: { count: jest.fn().mockResolvedValue(3) },
    portfolio: { count: jest.fn().mockResolvedValue(1) },
    backtestRun: { count: jest.fn().mockResolvedValue(2) },
    auditLog: {
      create: jest.fn().mockImplementation(async ({ data }: any) => {
        auditLogs.push(data);
        return { id: `audit-${auditLogs.length}`, ...data };
      }),
    },
  };

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    process.env.FEATURE_SAAS_ENABLED = 'true';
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
        SaasModule,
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

  beforeEach(() => {
    subStore.clear();
    auditLogs.length = 0;
  });

  it('rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/saas/status').expect(401);
    await request(app.getHttpServer()).put('/api/v1/saas/plan').send({ planTier: 'PRO' }).expect(401);
  });

  it('returns default FREE plan with usage/legal checklist and switches plan in SANDBOX mode with audit_logs', async () => {
    const statusRes = await request(app.getHttpServer())
      .get('/api/v1/saas/status')
      .set('Cookie', [signCookie(USER_A)])
      .expect(200);

    expect(statusRes.body.data.subscription.planTier).toBe('FREE');
    expect(statusRes.body.data.usage).toEqual({ accountsUsed: 3, portfoliosUsed: 1, backtestsToday: 2 });
    expect(statusRes.body.data.catalog).toHaveLength(3);
    expect(statusRes.body.data.legalChecklist.length).toBeGreaterThanOrEqual(4);
    expect(statusRes.body.data.disclaimer).toBe(SAAS_SANDBOX_DISCLAIMER);

    const putRes = await request(app.getHttpServer())
      .put('/api/v1/saas/plan')
      .set('Cookie', [signCookie(USER_A)])
      .send({ planTier: 'PRO', billingCycle: 'YEARLY' })
      .expect(200);

    expect(putRes.body.data.planTier).toBe('PRO');
    expect(putRes.body.data.billingCycle).toBe('YEARLY');
    expect(putRes.body.data.maxBacktestsPerDay).toBe(100);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('SAAS_PLAN_CHANGED');
    expect(auditLogs[0].entityId).toBe(putRes.body.data.id);
  });

  it('returns 404 FEATURE_DISABLED when FEATURE_SAAS_ENABLED is false', async () => {
    process.env.FEATURE_SAAS_ENABLED = 'false';
    try {
      const res = await request(app.getHttpServer())
        .get('/api/v1/saas/status')
        .set('Cookie', [signCookie(USER_A)])
        .expect(404);
      expect(res.body.error.code).toBe('FEATURE_DISABLED');
    } finally {
      process.env.FEATURE_SAAS_ENABLED = 'true';
    }
  });
});
