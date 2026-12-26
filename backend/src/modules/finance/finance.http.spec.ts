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
import { FinanceModule } from './finance.module';

describe('Finance HTTP Integration (Accounts & Categories)', () => {
  let app: INestApplication;
  const SECRET = 'finance-test-access-secret-32-chars';
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const NOW = new Date('2026-12-26T00:00:00.000Z');

  const signCookie = (userId: string, email: string) => {
    const token = jwt.sign({ sub: userId, email, role: 'USER', type: 'access' }, SECRET, {
      expiresIn: '15m',
    });
    return `${ACCESS_TOKEN_COOKIE}=${token}`;
  };

  interface StoredAccount {
    id: string;
    userId: string;
    name: string;
    accountType: string;
    capitalBucket: string;
    currencyCode: string;
    openingBalance: { toString(): string };
    openingBalanceDate: Date;
    institutionName: string | null;
    isActive: boolean;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }

  interface StoredTxn {
    id: string;
    userId: string;
    accountId: string;
    type: string;
    direction: string | null;
    amount: { toString(): string };
    feeAmount: { toString(): string };
    currencyCode: string;
    transactionDate: Date;
    note: string | null;
    source: string;
    deletedAt: Date | null;
  }

  interface StoredCategory {
    id: string;
    userId: string;
    parentId: string | null;
    name: string;
    kind: string;
    icon: string | null;
    color: string | null;
    isSystem: boolean;
    createdAt: Date;
  }

  const accounts: StoredAccount[] = [];
  const txns: StoredTxn[] = [];
  const categories: StoredCategory[] = [];
  const auditLogs: Record<string, unknown>[] = [];
  let seq = 1;

  const makeUuid = () =>
    `00000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;

  const mockPrisma: Record<string, unknown> = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(async (cb: (tx: Record<string, unknown>) => Promise<unknown>) =>
      cb(mockPrisma),
    ),
    financialAccount: {
      findMany: jest.fn(async ({ where }: { where: { userId: string; deletedAt: null } }) =>
        accounts
          .filter((a) => a.userId === where.userId && a.deletedAt === null)
          .map((a) => ({
            ...a,
            transactions: txns.filter((t) => t.accountId === a.id && t.deletedAt === null),
          })),
      ),
      findFirst: jest.fn(
        async ({ where }: { where: { id: string; userId: string; deletedAt: null } }) => {
          const found = accounts.find(
            (a) => a.id === where.id && a.userId === where.userId && a.deletedAt === null,
          );
          if (!found) return null;
          return {
            ...found,
            transactions: txns.filter((t) => t.accountId === found.id && t.deletedAt === null),
          };
        },
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created: StoredAccount = {
          id: makeUuid(),
          userId: data.userId as string,
          name: data.name as string,
          accountType: data.accountType as string,
          capitalBucket: data.capitalBucket as string,
          currencyCode: data.currencyCode as string,
          openingBalance: String(data.openingBalance),
          openingBalanceDate: data.openingBalanceDate as Date,
          institutionName: (data.institutionName as string | null) ?? null,
          isActive: true,
          deletedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
        };
        accounts.push(created);
        return { ...created, transactions: [] };
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const target = accounts.find((a) => a.id === where.id);
          if (!target) throw new Error('Account not found');
          Object.assign(target, data, { updatedAt: NOW });
          return {
            ...target,
            transactions: txns.filter((t) => t.accountId === target.id && t.deletedAt === null),
          };
        },
      ),
    },
    financeTransaction: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created: StoredTxn = {
          id: makeUuid(),
          userId: data.userId as string,
          accountId: data.accountId as string,
          type: data.type as string,
          direction: (data.direction as string | null) ?? null,
          amount: String(data.amount),
          feeAmount: String(data.feeAmount ?? '0'),
          currencyCode: data.currencyCode as string,
          transactionDate: data.transactionDate as Date,
          note: (data.note as string | null) ?? null,
          source: data.source as string,
          deletedAt: null,
        };
        txns.push(created);
        return created;
      }),
    },
    transactionCategory: {
      findMany: jest.fn(async ({ where }: { where: { userId: string } }) =>
        categories.filter((c) => c.userId === where.userId),
      ),
      findFirst: jest.fn(
        async ({ where }: { where: { id: string; userId: string } }) =>
          categories.find((c) => c.id === where.id && c.userId === where.userId) ?? null,
      ),
      createMany: jest.fn(async ({ data }: { data: Record<string, unknown>[] }) => {
        for (const item of data) {
          categories.push({
            id: makeUuid(),
            userId: item.userId as string,
            parentId: null,
            name: item.name as string,
            kind: item.kind as string,
            icon: null,
            color: null,
            isSystem: Boolean(item.isSystem),
            createdAt: NOW,
          });
        }
        return { count: data.length };
      }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created: StoredCategory = {
          id: makeUuid(),
          userId: data.userId as string,
          parentId: (data.parentId as string | null) ?? null,
          name: data.name as string,
          kind: data.kind as string,
          icon: (data.icon as string | null) ?? null,
          color: (data.color as string | null) ?? null,
          isSystem: Boolean(data.isSystem),
          createdAt: NOW,
        };
        categories.push(created);
        return created;
      }),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        auditLogs.push(data);
        return { id: makeUuid() };
      }),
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
        FinanceModule,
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
    await request(app.getHttpServer()).get('/api/v1/financial-accounts').expect(401);
    await request(app.getHttpServer()).get('/api/v1/categories').expect(401);
  });

  it('creates account, reconciles balance with ADJUSTMENT + audit_logs, and blocks User B access', async () => {
    const cookieA = signCookie(USER_A, 'a@example.com');
    const cookieB = signCookie(USER_B, 'b@example.com');

    const createRes = await request(app.getHttpServer())
      .post('/api/v1/financial-accounts')
      .set('Cookie', cookieA)
      .send({
        name: 'VCB Khẩn cấp',
        accountType: 'BANK',
        capitalBucket: 'EMERGENCY_SPENDING',
        currencyCode: 'VND',
        openingBalance: '10000000',
        openingBalanceDate: '2026-12-01',
      })
      .expect(201);

    const accountId = createRes.body.data.id as string;
    expect(createRes.body.data.currentBalance).toBe('10000000');

    // User B cannot update or reconcile User A's account
    await request(app.getHttpServer())
      .patch(`/api/v1/financial-accounts/${accountId}`)
      .set('Cookie', cookieB)
      .send({ name: 'Hacked' })
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/v1/financial-accounts/${accountId}/reconcile`)
      .set('Cookie', cookieB)
      .send({ actualBalance: '999' })
      .expect(404);

    // User A reconciles down by 50,000 VND
    const recRes = await request(app.getHttpServer())
      .post(`/api/v1/financial-accounts/${accountId}/reconcile`)
      .set('Cookie', cookieA)
      .send({
        actualBalance: '9950000',
        asOfDate: '2026-12-26',
        note: 'Chênh lệch thực tế',
      })
      .expect(200);

    expect(recRes.body.data.difference).toBe('-50000');
    expect(recRes.body.data.account.currentBalance).toBe('9950000');
    expect(recRes.body.data.adjustmentTransactionId).toBeTruthy();
    expect(auditLogs.some((a) => a.action === 'FINANCIAL_ACCOUNT_RECONCILED')).toBe(true);
  });

  it('seeds default categories, validates parent ownership and matching kind', async () => {
    const cookieA = signCookie(USER_A, 'a@example.com');
    const cookieB = signCookie(USER_B, 'b@example.com');

    const treeRes = await request(app.getHttpServer())
      .get('/api/v1/categories')
      .set('Cookie', cookieA)
      .expect(200);

    const seeded = treeRes.body.data as { id: string; kind: string; name: string }[];
    expect(seeded.length).toBeGreaterThanOrEqual(10);
    const expenseParent = seeded.find((c) => c.kind === 'EXPENSE');
    expect(expenseParent).toBeDefined();

    // User B cannot attach child to User A's parent category
    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Cookie', cookieB)
      .send({
        name: 'Cross User Child',
        kind: 'EXPENSE',
        parentId: expenseParent?.id,
      })
      .expect(404);

    // Mismatched kind (INCOME child under EXPENSE parent) rejected
    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Cookie', cookieA)
      .send({
        name: 'Wrong Kind',
        kind: 'INCOME',
        parentId: expenseParent?.id,
      })
      .expect(400);

    // Valid child category succeeds
    const childRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Cookie', cookieA)
      .send({
        name: 'Cà phê sáng',
        kind: 'EXPENSE',
        parentId: expenseParent?.id,
      })
      .expect(201);

    expect(childRes.body.data.parentId).toBe(expenseParent?.id);
  });
});
