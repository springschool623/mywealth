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
import { UsersModule } from '../users/users.module';
import { AssetsModule } from './assets.module';

describe('Assets, Liabilities, FX & AuditLogs HTTP Integration', () => {
  let app: INestApplication;
  const SECRET = 'assets-test-access-secret-32-chars';
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const NOW = new Date('2026-12-26T00:00:00.000Z');

  const signCookie = (userId: string, email: string) => {
    const token = jwt.sign({ sub: userId, email, role: 'USER', type: 'access' }, SECRET, {
      expiresIn: '15m',
    });
    return `${ACCESS_TOKEN_COOKIE}=${token}`;
  };

  interface StoredAsset {
    id: string;
    userId: string;
    name: string;
    assetType: string;
    currencyCode: string;
    acquisitionCost: string | null;
    acquiredDate: Date | null;
    liquidityNote: string | null;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }

  interface StoredValuation {
    id: string;
    userId: string;
    assetId: string;
    valuationDate: Date;
    value: string;
    currencyCode: string;
    source: string;
    note: string | null;
    createdAt: Date;
  }

  interface StoredLiability {
    id: string;
    userId: string;
    name: string;
    liabilityType: string;
    currencyCode: string;
    currentBalance: string;
    interestRatePct: string | null;
    dueDate: Date | null;
    asOfDate: Date;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }

  const assets: StoredAsset[] = [];
  const valuations: StoredValuation[] = [];
  const liabilities: StoredLiability[] = [];
  const auditLogs: Record<string, unknown>[] = [];
  let seq = 1;
  const makeUuid = () => `88888888-8888-4888-8888-${String(seq++).padStart(12, '0')}`;

  const mockPrisma: Record<string, unknown> = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(async (cb: (tx: Record<string, unknown>) => Promise<unknown>) =>
      cb(mockPrisma),
    ),
    asset: {
      findMany: jest.fn(async ({ where }: { where: { userId: string; deletedAt: null } }) =>
        assets
          .filter((a) => a.userId === where.userId && a.deletedAt === null)
          .map((a) => ({
            ...a,
            valuations: valuations.filter((v) => v.assetId === a.id),
          })),
      ),
      findFirst: jest.fn(
        async ({ where }: { where: { id: string; userId: string; deletedAt: null } }) =>
          assets.find((a) => a.id === where.id && a.userId === where.userId && a.deletedAt === null) ??
          null,
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const a = assets.find((x) => x.id === where.id);
        if (!a) return null;
        return { ...a, valuations: valuations.filter((v) => v.assetId === a.id) };
      }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const id = makeUuid();
        const row: StoredAsset = {
          id,
          userId: data.userId as string,
          name: data.name as string,
          assetType: data.assetType as string,
          currencyCode: data.currencyCode as string,
          acquisitionCost: (data.acquisitionCost as string | null) ?? null,
          acquiredDate: (data.acquiredDate as Date | null) ?? null,
          liquidityNote: (data.liquidityNote as string | null) ?? null,
          deletedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
        };
        assets.push(row);
        const init = (data.valuations as { create?: Record<string, unknown> } | undefined)?.create;
        if (init) {
          valuations.push({
            id: makeUuid(),
            userId: init.userId as string,
            assetId: id,
            valuationDate: init.valuationDate as Date,
            value: String(init.value),
            currencyCode: init.currencyCode as string,
            source: 'MANUAL',
            note: (init.note as string | null) ?? null,
            createdAt: NOW,
          });
        }
        return { ...row, valuations: valuations.filter((v) => v.assetId === id) };
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const a = assets.find((x) => x.id === where.id);
        if (!a) throw new Error('Not found');
        Object.assign(a, data, { updatedAt: NOW });
        return a;
      }),
    },
    assetValuation: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const v: StoredValuation = {
          id: makeUuid(),
          userId: data.userId as string,
          assetId: data.assetId as string,
          valuationDate: data.valuationDate as Date,
          value: String(data.value),
          currencyCode: data.currencyCode as string,
          source: 'MANUAL',
          note: (data.note as string | null) ?? null,
          createdAt: new Date(NOW.getTime() + seq * 1000),
        };
        valuations.push(v);
        return v;
      }),
    },
    liability: {
      findMany: jest.fn(async ({ where }: { where: { userId: string; deletedAt: null } }) =>
        liabilities.filter((l) => l.userId === where.userId && l.deletedAt === null),
      ),
      findFirst: jest.fn(
        async ({ where }: { where: { id: string; userId: string; deletedAt: null } }) =>
          liabilities.find(
            (l) => l.id === where.id && l.userId === where.userId && l.deletedAt === null,
          ) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row: StoredLiability = {
          id: makeUuid(),
          userId: data.userId as string,
          name: data.name as string,
          liabilityType: data.liabilityType as string,
          currencyCode: data.currencyCode as string,
          currentBalance: String(data.currentBalance),
          interestRatePct: (data.interestRatePct as string | null) ?? null,
          dueDate: (data.dueDate as Date | null) ?? null,
          asOfDate: data.asOfDate as Date,
          deletedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
        };
        liabilities.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const l = liabilities.find((x) => x.id === where.id);
        if (!l) throw new Error('Not found');
        Object.assign(l, data, { updatedAt: NOW });
        return l;
      }),
    },
    fxRate: {
      findMany: jest.fn(async () => []),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: makeUuid(),
        ...data,
        createdAt: NOW,
      })),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: makeUuid(), ...data, createdAt: NOW };
        auditLogs.push(row);
        return row;
      }),
      findMany: jest.fn(async ({ where }: { where: { userId: string } }) =>
        auditLogs.filter((l) => l.userId === where.userId),
      ),
    },
  };

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = SECRET;
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
        PrismaModule,
        AuditModule,
        AuthModule,
        UsersModule,
        AssetsModule,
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

  it('rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/assets').expect(401);
    await request(app.getHttpServer()).get('/api/v1/liabilities').expect(401);
    await request(app.getHttpServer()).get('/api/v1/fx-rates').expect(401);
    await request(app.getHttpServer()).get('/api/v1/audit-logs').expect(401);
  });

  it('rejects CASH and BANK in /assets (SSOT invariant)', async () => {
    const cookieA = signCookie(USER_A, 'a@example.com');
    await request(app.getHttpServer())
      .post('/api/v1/assets')
      .set('Cookie', cookieA)
      .send({ name: 'Cash', assetType: 'CASH', currencyCode: 'VND' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/assets')
      .set('Cookie', cookieA)
      .send({ name: 'Bank', assetType: 'BANK', currencyCode: 'VND' })
      .expect(400);
  });

  it('manages assets, valuations, liabilities, ownership isolation, and audit logs', async () => {
    const cookieA = signCookie(USER_A, 'a@example.com');
    const cookieB = signCookie(USER_B, 'b@example.com');

    const assetRes = await request(app.getHttpServer())
      .post('/api/v1/assets')
      .set('Cookie', cookieA)
      .send({
        name: 'Vàng SJC',
        assetType: 'GOLD_COMMODITY',
        currencyCode: 'VND',
        initialValuation: {
          value: '18000000',
          valuationDate: '2026-12-01',
        },
      })
      .expect(201);

    const assetId = assetRes.body.data.id as string;
    expect(assetRes.body.data.latestValuation).toBe('18000000');

    // User B cannot add valuation or delete User A's asset
    await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/valuations`)
      .set('Cookie', cookieB)
      .send({ valuationDate: '2026-12-25', value: '999' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/assets/${assetId}`)
      .set('Cookie', cookieB)
      .expect(404);

    // User A adds newer valuation
    const valRes = await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/valuations`)
      .set('Cookie', cookieA)
      .send({ valuationDate: '2026-12-25', value: '20000000', note: 'Giá cuối tháng' })
      .expect(201);

    expect(valRes.body.data.latestValuation).toBe('20000000');
    expect(valRes.body.data.latestValuationDate).toBe('2026-12-25');

    // Liability create + update + audit check
    const liabRes = await request(app.getHttpServer())
      .post('/api/v1/liabilities')
      .set('Cookie', cookieA)
      .send({
        name: 'Thẻ tín dụng',
        liabilityType: 'CREDIT_CARD',
        currencyCode: 'VND',
        currentBalance: '5000000',
        asOfDate: '2026-12-20',
      })
      .expect(201);

    const liabId = liabRes.body.data.id as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/liabilities/${liabId}`)
      .set('Cookie', cookieB)
      .send({ currentBalance: '0' })
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/liabilities/${liabId}`)
      .set('Cookie', cookieA)
      .send({ currentBalance: '4500000', asOfDate: '2026-12-26' })
      .expect(200);

    const logsRes = await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Cookie', cookieA)
      .expect(200);

    const logs = logsRes.body.data as { action: string }[];
    expect(logs.some((l) => l.action === 'ASSET_CREATED')).toBe(true);
    expect(logs.some((l) => l.action === 'ASSET_VALUATION_ADDED')).toBe(true);
    expect(logs.some((l) => l.action === 'LIABILITY_UPDATED')).toBe(true);
  });
});
