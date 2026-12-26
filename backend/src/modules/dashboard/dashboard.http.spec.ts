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
import { DashboardModule } from './dashboard.module';

describe('Dashboard & Exports HTTP Integration', () => {
  let app: INestApplication;
  const SECRET = 'dashboard-test-access-secret-32-chars';
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const NOW = new Date('2026-12-26T00:00:00.000Z');

  const signCookie = (userId: string) => {
    const token = jwt.sign({ sub: userId, email: 'a@example.com', role: 'USER', type: 'access' }, SECRET, {
      expiresIn: '15m',
    });
    return `${ACCESS_TOKEN_COOKIE}=${token}`;
  };

  const mockPrisma = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    userSetting: {
      findUnique: jest.fn().mockResolvedValue({ reportingCurrency: 'VND' }),
    },
    financialAccount: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'acc-1',
          userId: USER_A,
          name: 'Emergency',
          accountType: 'BANK',
          capitalBucket: 'EMERGENCY_SPENDING',
          currencyCode: 'VND',
          openingBalance: '30000000',
          openingBalanceDate: new Date('2026-12-01'),
          institutionName: null,
          isActive: true,
          deletedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          transactions: [],
        },
        {
          id: 'acc-2',
          userId: USER_A,
          name: 'USD Missing FX',
          accountType: 'BANK',
          capitalBucket: 'TRADING',
          currencyCode: 'USD',
          openingBalance: '100',
          openingBalanceDate: new Date('2026-12-01'),
          institutionName: null,
          isActive: true,
          deletedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          transactions: [],
        },
      ]),
    },
    asset: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'asset-1',
          userId: USER_A,
          name: 'Gold',
          assetType: 'GOLD_COMMODITY',
          currencyCode: 'VND',
          acquisitionCost: null,
          acquiredDate: null,
          liquidityNote: null,
          deletedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
          valuations: [
            {
              id: 'val-1',
              userId: USER_A,
              assetId: 'asset-1',
              valuationDate: new Date('2026-12-25'),
              value: '20000000',
              currencyCode: 'VND',
              source: 'MANUAL',
              note: null,
              createdAt: NOW,
            },
          ],
        },
      ]),
    },
    liability: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'liab-1',
          userId: USER_A,
          name: 'Card',
          liabilityType: 'CREDIT_CARD',
          currencyCode: 'VND',
          currentBalance: '5000000',
          interestRatePct: null,
          dueDate: null,
          asOfDate: new Date('2026-12-25'),
          deletedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ]),
    },
    fxRate: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    financeTransaction: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    netWorthSnapshot: {
      upsert: jest.fn().mockResolvedValue({}),
      findMany: jest.fn().mockResolvedValue([]),
    },
    holdingsSnapshot: {
      findMany: jest.fn().mockResolvedValue([]),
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
        DashboardModule,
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

  it('requires auth for /dashboard/summary and /exports/csv', async () => {
    await request(app.getHttpServer()).get('/api/v1/dashboard/summary').expect(401);
    await request(app.getHttpServer()).get('/api/v1/exports/csv?module=accounts').expect(401);
  });

  it('computes Net Worth SSOT and emits MISSING_FX_RATE warning instead of assuming rate=1', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary?currency=VND')
      .set('Cookie', signCookie(USER_A))
      .expect(200);

    expect(res.body.data.netWorth).toBe('45000000');
    expect(res.body.data.breakdown.cashTotal).toBe('30000000');
    expect(res.body.data.breakdown.manualAssetsTotal).toBe('20000000');
    expect(res.body.data.totalLiabilities).toBe('5000000');
    expect(
      (res.body.data.warnings as { code: string }[]).some((w) => w.code === 'MISSING_FX_RATE'),
    ).toBe(true);
  });

  it('exports accounts as CSV', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/exports/csv?module=accounts')
      .set('Cookie', signCookie(USER_A))
      .expect(200);

    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('Emergency');
  });
});
