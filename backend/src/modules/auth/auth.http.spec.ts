import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AuditModule } from '../../common/audit/audit.module';
import { AllExceptionsFilter } from '../../common/filters/all-exceptions.filter';
import { ResponseEnvelopeInterceptor } from '../../common/interceptors/response-envelope.interceptor';
import { PrismaModule } from '../../prisma/prisma.module';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersModule } from '../users/users.module';
import { AuthModule } from './auth.module';

const NOW = new Date('2026-12-26T00:00:00.000Z');
const USER_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('Auth & Users HTTP Integration', () => {
  let app: INestApplication;
  const usersByEmail = new Map<string, {
    id: string;
    email: string;
    passwordHash: string;
    fullName: string | null;
    role: string;
    createdAt: Date;
    updatedAt: Date;
    settings: {
      userId: string;
      reportingCurrency: string;
      timezone: string;
      locale: string;
      theme: string;
      updatedAt: Date;
    };
  }>();
  const usersById = new Map<string, ReturnType<typeof usersByEmail.get>>();
  const tokensByHash = new Map<string, { id: string; userId: string; tokenHash: string; expiresAt: Date; revokedAt: Date | null }>();

  const userSettingUpsert = jest.fn(async ({ where, update }: { where: { userId: string }; update: Partial<{ reportingCurrency: string; timezone: string; locale: string; theme: string }> }) => {
        const user = usersById.get(where.userId);
        if (!user) {
          throw new Error('User not found in mock');
        }
        user.settings = {
          ...user.settings,
          ...update,
          updatedAt: NOW,
        };
        return user.settings;
      });
  const mockPrisma: Record<string, unknown> = {
    user: {
      findUnique: jest.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
        if (where.email) {
          return usersByEmail.get(where.email) ?? null;
        }
        if (where.id) {
          return usersById.get(where.id) ?? null;
        }
        return null;
      }),
      create: jest.fn(async ({ data }: { data: { email: string; passwordHash: string; fullName: string | null; role: string } }) => {
        const user = {
          id: USER_A_ID,
          email: data.email,
          passwordHash: data.passwordHash,
          fullName: data.fullName,
          role: data.role,
          createdAt: NOW,
          updatedAt: NOW,
          settings: {
            userId: USER_A_ID,
            reportingCurrency: 'VND',
            timezone: 'Asia/Ho_Chi_Minh',
            locale: 'vi-VN',
            theme: 'dark',
            updatedAt: NOW,
          },
        };
        usersByEmail.set(user.email, user);
        usersById.set(user.id, user);
        return user;
      }),
    },
    userSetting: {
      findUnique: jest.fn(async ({ where }: { where: { userId: string } }) => {
        return usersById.get(where.userId)?.settings ?? null;
      }),
      upsert: userSettingUpsert,
    },
    refreshToken: {
      create: jest.fn(async ({ data }: { data: { userId: string; tokenHash: string; expiresAt: Date } }) => {
        const row = {
          id: `rt-${tokensByHash.size + 1}`,
          userId: data.userId,
          tokenHash: data.tokenHash,
          expiresAt: data.expiresAt,
          revokedAt: null,
        };
        tokensByHash.set(row.tokenHash, row);
        return row;
      }),
      findUnique: jest.fn(async ({ where }: { where: { tokenHash: string } }) => {
        const row = tokensByHash.get(where.tokenHash);
        if (!row) return null;
        return { ...row, user: usersById.get(row.userId) };
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: { revokedAt: Date } }) => {
        for (const row of tokensByHash.values()) {
          if (row.id === where.id) {
            row.revokedAt = data.revokedAt;
            return row;
          }
        }
        return null;
      }),
      updateMany: jest.fn(async ({ where, data }: { where: { tokenHash?: string; userId?: string; revokedAt: null }; data: { revokedAt: Date } }) => {
        for (const row of tokensByHash.values()) {
          if (where.tokenHash && row.tokenHash === where.tokenHash && row.revokedAt === null) {
            row.revokedAt = data.revokedAt;
          }
          if (where.userId && row.userId === where.userId && row.revokedAt === null) {
            row.revokedAt = data.revokedAt;
          }
        }
        return { count: 1 };
      }),
    },
    auditLog: {
      create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    },
    $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockPrisma)),
    $connect: jest.fn(),
    $disconnect: jest.fn(),
  };

  beforeAll(async () => {
    process.env.APP_REGISTRATION_ENABLED = 'true';
    process.env.JWT_ACCESS_SECRET = 'integration-test-access-secret-32-chars';
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
        PrismaModule,
        AuditModule,
        AuthModule,
        UsersModule,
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

  it('rejects unauthenticated /auth/me and /users/settings with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    await request(app.getHttpServer())
      .patch('/api/v1/users/settings')
      .send({ reportingCurrency: 'USD' })
      .expect(401);
  });

  it('sets HttpOnly SameSite=Lax cookies on register, never leaks tokens or passwordHash, and ignores injected userId on settings update', async () => {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'usera@example.com',
        password: 'secure-password-123',
        fullName: 'User A',
      })
      .expect(201);

    const setCookies = regRes.headers['set-cookie'] as unknown as string[];
    expect(Array.isArray(setCookies)).toBe(true);
    expect(setCookies.some((c) => c.startsWith('mw_access_token=') && c.includes('HttpOnly') && c.includes('SameSite=Lax'))).toBe(true);
    expect(setCookies.some((c) => c.startsWith('mw_refresh_token=') && c.includes('HttpOnly') && c.includes('SameSite=Lax'))).toBe(true);

    expect(regRes.body.data.user.email).toBe('usera@example.com');
    expect(regRes.body.data.accessToken).toBeUndefined();
    expect(regRes.body.data.refreshToken).toBeUndefined();
    expect(regRes.body.data.user.passwordHash).toBeUndefined();

    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');

    // Injecting foreign USER_B_ID into body must be ignored; only USER_A_ID is updated
    const patchRes = await request(app.getHttpServer())
      .patch('/api/v1/users/settings')
      .set('Cookie', cookieHeader)
      .send({ userId: USER_B_ID, reportingCurrency: 'USD', theme: 'light' })
      .expect(200);

    expect(patchRes.body.data.reportingCurrency).toBe('USD');
    expect(patchRes.body.data.theme).toBe('light');
    expect(userSettingUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_A_ID },
      }),
    );

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookieHeader)
      .expect(200);
    expect(meRes.body.data.id).toBe(USER_A_ID);
    expect(meRes.body.data.settings.reportingCurrency).toBe('USD');
  });
});
