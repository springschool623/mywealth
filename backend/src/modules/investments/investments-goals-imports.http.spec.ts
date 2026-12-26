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
import { GoalsModule } from '../goals/goals.module';
import { ReportsModule } from '../reports/reports.module';
import { InvestmentsModule } from './investments.module';

describe('Investments, Goals & CSV Imports HTTP Integration', () => {
  let app: INestApplication;
  const SECRET = 'chang3-test-access-secret-32-chars';
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const ACC_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const NOW = new Date('2026-12-26T00:00:00.000Z');

  const signCookie = (userId: string) => {
    const token = jwt.sign({ sub: userId, email: 'a@example.com', role: 'USER', type: 'access' }, SECRET, {
      expiresIn: '15m',
    });
    return `${ACCESS_TOKEN_COOKIE}=${token}`;
  };

  const goals: Record<string, unknown>[] = [];
  const batches: Record<string, unknown>[] = [];
  const importedTxns: Record<string, unknown>[] = [];
  let seq = 1;
  const makeUuid = () => `66666666-6666-4666-8666-${String(seq++).padStart(12, '0')}`;

  const mockPrisma: Record<string, unknown> = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(async (cb: (tx: Record<string, unknown>) => Promise<unknown>) =>
      cb(mockPrisma),
    ),
    financialAccount: {
      findFirst: jest.fn(async ({ where }: { where: { id: string; userId: string } }) =>
        where.id === ACC_A && where.userId === USER_A
          ? { id: ACC_A, userId: USER_A, currencyCode: 'VND', deletedAt: null }
          : null,
      ),
    },
    financeTransaction: {
      findMany: jest.fn(async ({ where }: { where: { userId: string } }) =>
        importedTxns.filter((t) => t.userId === where.userId && t.deletedAt === null),
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: makeUuid(), ...data, deletedAt: null };
        importedTxns.push(row);
        return row;
      }),
      updateMany: jest.fn(async ({ where, data }: { where: { importBatchId: string }; data: Record<string, unknown> }) => {
        let count = 0;
        for (const t of importedTxns) {
          if (t.importBatchId === where.importBatchId && t.deletedAt === null) {
            Object.assign(t, data);
            count += 1;
          }
        }
        return { count };
      }),
    },
    importBatch: {
      findMany: jest.fn(async () => batches),
      findFirst: jest.fn(async ({ where }: { where: { id: string; userId: string } }) =>
        batches.find((b) => b.id === where.id && b.userId === where.userId) ?? null,
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
        batches.find((b) => b.id === where.id) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const b = { id: makeUuid(), ...data, importedRows: 0, createdAt: NOW };
        batches.push(b);
        return b;
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const b = batches.find((x) => x.id === where.id);
        if (!b) throw new Error('Not found');
        Object.assign(b, data);
        return b;
      }),
    },
    financialGoal: {
      findMany: jest.fn(async ({ where }: { where: { userId: string } }) =>
        goals.filter((g) => g.userId === where.userId),
      ),
      findFirst: jest.fn(async ({ where }: { where: { id: string; userId: string } }) =>
        goals.find((g) => g.id === where.id && g.userId === where.userId) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const g = { id: makeUuid(), ...data };
        goals.push(g);
        return g;
      }),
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
        InvestmentsModule,
        GoalsModule,
        ReportsModule,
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

  it('always flags goal simulations as hypothetical: true', async () => {
    const cookieA = signCookie(USER_A);
    const goalRes = await request(app.getHttpServer())
      .post('/api/v1/goals')
      .set('Cookie', cookieA)
      .send({
        name: 'Quỹ hưu trí',
        goalType: 'RETIREMENT',
        targetAmount: '1000000000',
        currentAmount: '100000000',
        currencyCode: 'VND',
        targetDate: '2040-12-31',
      })
      .expect(201);

    const simRes = await request(app.getHttpServer())
      .post(`/api/v1/goals/${goalRes.body.data.id}/simulate`)
      .set('Cookie', cookieA)
      .send({
        monthlyContribution: '5000000',
        annualReturnAssumptionPct: '8',
        inflationAssumptionPct: '3.5',
        months: 120,
      })
      .expect(200);

    expect(simRes.body.data.hypothetical).toBe(true);
    expect(simRes.body.data.months).toBe(120);
  });

  it('previews CSV with fingerprint dedup, commits, and rolls back cleanly', async () => {
    const cookieA = signCookie(USER_A);
    const csv = [
      'transactionDate,type,amount,feeAmount,note',
      '2026-12-01,EXPENSE,50000,0,Cafe',
      '2026-12-01,EXPENSE,50000,0,Cafe',
      '2026-12-02,INCOME,1000000,0,Bonus',
    ].join('\n');

    const prevRes = await request(app.getHttpServer())
      .post('/api/v1/imports/preview')
      .set('Cookie', cookieA)
      .send({ accountId: ACC_A, filename: 'test.csv', csvContent: csv })
      .expect(201);

    expect(prevRes.body.data.totalRows).toBe(3);
    expect(prevRes.body.data.skippedRows).toBe(1); // Duplicate row detected!

    const batchId = prevRes.body.data.id as string;
    const commitRes = await request(app.getHttpServer())
      .post(`/api/v1/imports/${batchId}/commit`)
      .set('Cookie', cookieA)
      .expect(200);
    expect(commitRes.body.data.importedRows).toBe(2);
    expect(commitRes.body.data.status).toBe('COMMITTED');

    const rbRes = await request(app.getHttpServer())
      .post(`/api/v1/imports/${batchId}/rollback`)
      .set('Cookie', cookieA)
      .expect(200);
    expect(rbRes.body.data.status).toBe('ROLLED_BACK');
    expect(importedTxns.every((t) => t.deletedAt !== null)).toBe(true);
  });
});
