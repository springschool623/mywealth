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

describe('Transactions, Transfers & Budgets HTTP Integration', () => {
  let app: INestApplication;
  const SECRET = 'txns-budgets-test-secret-32-chars';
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
    currencyCode: string;
    deletedAt: Date | null;
  }

  interface StoredCategory {
    id: string;
    userId: string;
    parentId: string | null;
    name: string;
    kind: string;
  }

  interface StoredTxn {
    id: string;
    userId: string;
    accountId: string;
    categoryId: string | null;
    type: string;
    direction: string | null;
    amount: string;
    feeAmount: string;
    currencyCode: string;
    fxRateSnapshot: string | null;
    fxRateDate: Date | null;
    transactionDate: Date;
    note: string | null;
    transferGroupId: string | null;
    source: string;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }

  interface StoredBudget {
    id: string;
    userId: string;
    categoryId: string;
    periodMonth: Date;
    limitAmount: string;
    currencyCode: string;
    updatedAt: Date;
  }

  const accounts: StoredAccount[] = [
    { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', userId: USER_A, name: 'Acc A', currencyCode: 'VND', deletedAt: null },
    { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', userId: USER_A, name: 'Acc B', currencyCode: 'VND', deletedAt: null },
  ];
  const categories: StoredCategory[] = [
    { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', userId: USER_A, parentId: null, name: 'Lương', kind: 'INCOME' },
    { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', userId: USER_A, parentId: null, name: 'Ăn uống', kind: 'EXPENSE' },
    { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3', userId: USER_A, parentId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', name: 'Cà phê', kind: 'EXPENSE' },
  ];
  const txns: StoredTxn[] = [];
  const budgets: StoredBudget[] = [];
  let seq = 1;
  const makeUuid = () => `99999999-9999-4999-8999-${String(seq++).padStart(12, '0')}`;

  const hydrateTxn = (t: StoredTxn) => ({
    ...t,
    account: { name: accounts.find((a) => a.id === t.accountId)?.name ?? '' },
    category: t.categoryId
      ? { name: categories.find((c) => c.id === t.categoryId)?.name ?? '' }
      : null,
  });

  const filterTxns = (where: Record<string, unknown>) =>
    txns.filter((t) => {
      if (where.userId && t.userId !== where.userId) return false;
      if (where.deletedAt === null && t.deletedAt !== null) return false;
      if (where.accountId && t.accountId !== where.accountId) return false;
      if (where.type && t.type !== where.type) return false;
      if (where.transferGroupId && t.transferGroupId !== where.transferGroupId) return false;
      const catFilter = where.categoryId as { not?: null } | string | undefined;
      if (typeof catFilter === 'string' && t.categoryId !== catFilter) return false;
      if (typeof catFilter === 'object' && catFilter?.not === null && t.categoryId === null) {
        return false;
      }
      const dateFilter = where.transactionDate as { gte?: Date; lte?: Date; lt?: Date } | undefined;
      if (dateFilter) {
        if (dateFilter.gte && t.transactionDate < dateFilter.gte) return false;
        if (dateFilter.lte && t.transactionDate > dateFilter.lte) return false;
        if (dateFilter.lt && t.transactionDate >= dateFilter.lt) return false;
      }
      return true;
    });

  const mockPrisma: Record<string, unknown> = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(async (cb: (tx: Record<string, unknown>) => Promise<unknown>) =>
      cb(mockPrisma),
    ),
    financialAccount: {
      findFirst: jest.fn(async ({ where }: { where: { id: string; userId: string; deletedAt: null } }) =>
        accounts.find((a) => a.id === where.id && a.userId === where.userId && a.deletedAt === null) ?? null,
      ),
    },
    transactionCategory: {
      findFirst: jest.fn(async ({ where }: { where: { id: string; userId: string } }) =>
        categories.find((c) => c.id === where.id && c.userId === where.userId) ?? null,
      ),
      findMany: jest.fn(async ({ where }: { where: { userId: string } }) =>
        categories.filter((c) => c.userId === where.userId),
      ),
    },
    financeTransaction: {
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
        filterTxns(where).map(hydrateTxn),
      ),
      count: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
        filterTxns(where).length,
      ),
      findFirst: jest.fn(async ({ where }: { where: { id: string; userId: string; deletedAt: null } }) => {
        const found = txns.find(
          (t) => t.id === where.id && t.userId === where.userId && t.deletedAt === null,
        );
        return found ? hydrateTxn(found) : null;
      }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created: StoredTxn = {
          id: makeUuid(),
          userId: data.userId as string,
          accountId: data.accountId as string,
          categoryId: (data.categoryId as string | null) ?? null,
          type: data.type as string,
          direction: (data.direction as string | null) ?? null,
          amount: String(data.amount),
          feeAmount: String(data.feeAmount ?? '0'),
          currencyCode: data.currencyCode as string,
          fxRateSnapshot: (data.fxRateSnapshot as string | null) ?? null,
          fxRateDate: (data.fxRateDate as Date | null) ?? null,
          transactionDate: data.transactionDate as Date,
          note: (data.note as string | null) ?? null,
          transferGroupId: (data.transferGroupId as string | null) ?? null,
          source: (data.source as string) ?? 'MANUAL',
          deletedAt: null,
          createdAt: NOW,
          updatedAt: NOW,
        };
        txns.push(created);
        return hydrateTxn(created);
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const target = txns.find((t) => t.id === where.id);
        if (!target) throw new Error('Not found');
        Object.assign(target, data, { updatedAt: NOW });
        return hydrateTxn(target);
      }),
      updateMany: jest.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const matches = filterTxns(where);
        for (const m of matches) {
          Object.assign(m, data, { updatedAt: NOW });
        }
        return { count: matches.length };
      }),
    },
    budget: {
      findMany: jest.fn(async ({ where }: { where: { userId: string; periodMonth: Date } }) =>
        budgets
          .filter(
            (b) =>
              b.userId === where.userId &&
              b.periodMonth.toISOString() === where.periodMonth.toISOString(),
          )
          .map((b) => ({
            ...b,
            category: {
              id: b.categoryId,
              name: categories.find((c) => c.id === b.categoryId)?.name ?? '',
            },
          })),
      ),
      findUnique: jest.fn(async () => null),
      upsert: jest.fn(async ({ create, update }: { create: Record<string, unknown>; update: Record<string, unknown> }) => {
        const existing = budgets.find(
          (b) =>
            b.userId === create.userId &&
            b.categoryId === create.categoryId &&
            b.periodMonth.toISOString() === (create.periodMonth as Date).toISOString(),
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: NOW });
          return existing;
        }
        const created: StoredBudget = {
          id: makeUuid(),
          userId: create.userId as string,
          categoryId: create.categoryId as string,
          periodMonth: create.periodMonth as Date,
          limitAmount: String(create.limitAmount),
          currencyCode: create.currencyCode as string,
          updatedAt: NOW,
        };
        budgets.push(created);
        return created;
      }),
    },
    auditLog: {
      create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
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
    await request(app.getHttpServer()).get('/api/v1/transactions').expect(401);
    await request(app.getHttpServer()).post('/api/v1/transfers').send({}).expect(401);
    await request(app.getHttpServer()).get('/api/v1/budgets?month=2026-12').expect(401);
  });

  it('handles GF-01 HTTP flow, excludes transfer principal, cascades soft-delete to both legs, and enforces ownership', async () => {
    const cookieA = signCookie(USER_A, 'a@example.com');
    const cookieB = signCookie(USER_B, 'b@example.com');

    // INCOME 15,000,000
    const incRes = await request(app.getHttpServer())
      .post('/api/v1/transactions')
      .set('Cookie', cookieA)
      .send({
        accountId: accounts[0]!.id,
        categoryId: categories[0]!.id,
        type: 'INCOME',
        amount: '15000000',
        transactionDate: '2026-12-05',
      })
      .expect(201);

    // EXPENSE 4,500,000 on child category Cà phê (rolls up into Ăn uống budget!)
    await request(app.getHttpServer())
      .post('/api/v1/transactions')
      .set('Cookie', cookieA)
      .send({
        accountId: accounts[0]!.id,
        categoryId: categories[2]!.id,
        type: 'EXPENSE',
        amount: '4500000',
        transactionDate: '2026-12-10',
      })
      .expect(201);

    // TRANSFER 3,000,000 with fee 11,000
    const trfRes = await request(app.getHttpServer())
      .post('/api/v1/transfers')
      .set('Cookie', cookieA)
      .send({
        fromAccountId: accounts[0]!.id,
        toAccountId: accounts[1]!.id,
        amount: '3000000',
        feeAmount: '11000',
        transactionDate: '2026-12-15',
      })
      .expect(201);

    expect(trfRes.body.data.transferGroupId).toBeTruthy();

    // GF-01 cash flow summary: income = 15,000,000; expense = 4,511,000 (transfer principal excluded!)
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/transactions?from=2026-12-01&to=2026-12-31')
      .set('Cookie', cookieA)
      .expect(200);

    expect(listRes.body.data.summary.incomeByCurrency.VND).toBe('15000000');
    expect(listRes.body.data.summary.expenseByCurrency.VND).toBe('4511000');

    // Ownership checks: User B cannot touch User A's transaction or accounts
    await request(app.getHttpServer())
      .patch(`/api/v1/transactions/${incRes.body.data.id}`)
      .set('Cookie', cookieB)
      .send({ note: 'hack' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/transactions/${incRes.body.data.id}`)
      .set('Cookie', cookieB)
      .expect(404);

    await request(app.getHttpServer())
      .post('/api/v1/transfers')
      .set('Cookie', cookieB)
      .send({
        fromAccountId: accounts[0]!.id,
        toAccountId: accounts[1]!.id,
        amount: '100',
        transactionDate: '2026-12-15',
      })
      .expect(404);

    // Budgets: reject INCOME category, accept EXPENSE parent category (rolls up child Cà phê = 4,500,000)
    await request(app.getHttpServer())
      .put('/api/v1/budgets')
      .set('Cookie', cookieA)
      .send({
        categoryId: categories[0]!.id,
        month: '2026-12',
        limitAmount: '3000000',
        currencyCode: 'VND',
      })
      .expect(400);

    const budgetRes = await request(app.getHttpServer())
      .put('/api/v1/budgets')
      .set('Cookie', cookieA)
      .send({
        categoryId: categories[1]!.id,
        month: '2026-12',
        limitAmount: '3000000',
        currencyCode: 'VND',
      })
      .expect(200);

    expect(budgetRes.body.data.spentAmount).toBe('4500000');
    expect(budgetRes.body.data.remainingAmount).toBe('-1500000');
    expect(budgetRes.body.data.usagePct).toBe('150.00');
    expect(budgetRes.body.data.isExceeded).toBe(true);

    // Deleting one transfer leg atomically soft-deletes BOTH legs
    const delRes = await request(app.getHttpServer())
      .delete(`/api/v1/transactions/${trfRes.body.data.outTransaction.id}`)
      .set('Cookie', cookieA)
      .expect(200);

    expect(delRes.body.data.deletedCount).toBe(2);
    expect(delRes.body.data.transferGroupId).toBe(trfRes.body.data.transferGroupId);
  });
});
