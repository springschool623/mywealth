import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import type { AuditService } from '../../common/audit/audit.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuthService, hashRefreshToken, parseDurationMs } from './auth.service';

const NOW = new Date('2026-12-26T00:00:00.000Z');

function createMockConfig(overrides: Record<string, string> = {}): ConfigService {
  const values: Record<string, string> = {
    APP_REGISTRATION_ENABLED: 'true',
    JWT_ACCESS_SECRET: 'test-access-secret-key-at-least-32-chars',
    JWT_ACCESS_EXPIRES_IN: '15m',
    JWT_REFRESH_EXPIRES_IN: '7d',
    ...overrides,
  };
  return {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

describe('AuthService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';

  const makePrismaMock = () => {
    const prisma: {
      user: { findUnique: jest.Mock; create: jest.Mock };
      userSetting: { create: jest.Mock };
      refreshToken: {
        create: jest.Mock;
        findUnique: jest.Mock;
        update: jest.Mock;
        updateMany: jest.Mock;
      };
      $transaction: jest.Mock;
    } = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      userSetting: {
        create: jest.fn(),
      },
      refreshToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    return prisma;
  };

  const makeAuditMock = (): AuditService =>
    ({
      record: jest.fn().mockResolvedValue(undefined),
    }) as unknown as AuditService;

  it('parses duration strings accurately', () => {
    expect(parseDurationMs('15m', 1000)).toBe(15 * 60 * 1000);
    expect(parseDurationMs('7d', 1000)).toBe(7 * 24 * 60 * 60 * 1000);
    expect(parseDurationMs('30s', 1000)).toBe(30 * 1000);
    expect(parseDurationMs('invalid', 1234)).toBe(1234);
  });

  it('rejects register with 403 REGISTRATION_DISABLED when disabled', async () => {
    const prisma = makePrismaMock();
    const audit = makeAuditMock();
    const service = new AuthService(
      prisma as unknown as PrismaService,
      createMockConfig({ APP_REGISTRATION_ENABLED: 'false' }),
      audit,
    );

    await expect(
      service.register({ email: 'user@example.com', password: 'strong-password' }),
    ).rejects.toThrow(ForbiddenException);

    try {
      await service.register({ email: 'user@example.com', password: 'strong-password' });
    } catch (err) {
      const response = (err as ForbiddenException).getResponse() as { code: string };
      expect(response.code).toBe('REGISTRATION_DISABLED');
    }
  });

  it('registers a user, hashes password & refresh token (SHA-256), and records audit log', async () => {
    const prisma = makePrismaMock();
    const audit = makeAuditMock();
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockImplementation(async ({ data }: { data: { email: string; passwordHash: string; fullName: string | null } }) => ({
      id: userId,
      email: data.email,
      passwordHash: data.passwordHash,
      fullName: data.fullName,
      role: 'USER',
      createdAt: NOW,
      updatedAt: NOW,
      settings: {
        userId,
        reportingCurrency: 'VND',
        timezone: 'Asia/Ho_Chi_Minh',
        locale: 'vi-VN',
        theme: 'dark',
        updatedAt: NOW,
      },
    }));
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    const service = new AuthService(
      prisma as unknown as PrismaService,
      createMockConfig(),
      audit,
    );

    const session = await service.register(
      { email: 'alice@example.com', password: 'strong-password', fullName: 'Alice' },
      '127.0.0.1',
    );

    expect(session.user.email).toBe('alice@example.com');
    expect(session.user.settings.reportingCurrency).toBe('VND');
    expect(session.refreshToken.length).toBeGreaterThan(32);

    const storedPasswordHash = prisma.user.create.mock.calls[0][0].data.passwordHash as string;
    expect(storedPasswordHash).not.toBe('strong-password');
    expect(await bcrypt.compare('strong-password', storedPasswordHash)).toBe(true);

    const storedTokenHash = prisma.refreshToken.create.mock.calls[0][0].data.tokenHash as string;
    expect(storedTokenHash).toBe(hashRefreshToken(session.refreshToken));
    expect(storedTokenHash).not.toBe(session.refreshToken);

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        entityType: 'USER',
        action: 'USER_REGISTERED',
        ipAddress: '127.0.0.1',
      }),
      prisma,
    );
  });

  it('rejects duplicate email registration with ConflictException', async () => {
    const prisma = makePrismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: userId });
    const service = new AuthService(
      prisma as unknown as PrismaService,
      createMockConfig(),
      makeAuditMock(),
    );

    await expect(
      service.register({ email: 'alice@example.com', password: 'strong-password' }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects login with invalid password and succeeds with valid password', async () => {
    const prisma = makePrismaMock();
    const audit = makeAuditMock();
    const hash = await bcrypt.hash('correct-password', 4);
    prisma.user.findUnique.mockResolvedValue({
      id: userId,
      email: 'alice@example.com',
      passwordHash: hash,
      fullName: 'Alice',
      role: 'USER',
      createdAt: NOW,
      updatedAt: NOW,
      settings: {
        userId,
        reportingCurrency: 'VND',
        timezone: 'Asia/Ho_Chi_Minh',
        locale: 'vi-VN',
        theme: 'dark',
        updatedAt: NOW,
      },
    });
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-login' });

    const service = new AuthService(
      prisma as unknown as PrismaService,
      createMockConfig(),
      audit,
    );

    await expect(
      service.login({ email: 'alice@example.com', password: 'wrong-password' }),
    ).rejects.toThrow(UnauthorizedException);

    const session = await service.login({ email: 'alice@example.com', password: 'correct-password' });
    expect(session.user.id).toBe(userId);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        action: 'USER_LOGGED_IN',
      }),
      prisma,
    );
  });

  it('rotates refresh token atomically', async () => {
    const prisma = makePrismaMock();
    const rawOld = 'old-raw-refresh-token';
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-old',
      userId,
      tokenHash: hashRefreshToken(rawOld),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: userId,
        email: 'alice@example.com',
        passwordHash: 'hidden',
        fullName: 'Alice',
        role: 'USER',
        createdAt: NOW,
        updatedAt: NOW,
        settings: {
          userId,
          reportingCurrency: 'VND',
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'vi-VN',
          theme: 'dark',
          updatedAt: NOW,
        },
      },
    });
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-new' });

    const service = new AuthService(
      prisma as unknown as PrismaService,
      createMockConfig(),
      makeAuditMock(),
    );

    const session = await service.refresh(rawOld);
    expect(session.refreshToken).not.toBe(rawOld);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'rt-old', revokedAt: null } }),
    );
    expect(prisma.refreshToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId,
          tokenHash: hashRefreshToken(session.refreshToken),
        }),
      }),
    );
  });

  it('revokes all active user refresh tokens when a revoked token is reused', async () => {
    const prisma = makePrismaMock();
    const rawReused = 'reused-raw-refresh-token';
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-revoked',
      userId,
      tokenHash: hashRefreshToken(rawReused),
      revokedAt: NOW,
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: userId,
        email: 'alice@example.com',
        passwordHash: 'hidden',
        fullName: 'Alice',
        role: 'USER',
        createdAt: NOW,
        updatedAt: NOW,
        settings: null,
      },
    });

    const service = new AuthService(
      prisma as unknown as PrismaService,
      createMockConfig(),
      makeAuditMock(),
    );

    try {
      await service.refresh(rawReused);
      fail('Expected REFRESH_TOKEN_REUSED');
    } catch (err) {
      expect(err).toBeInstanceOf(UnauthorizedException);
      const response = (err as UnauthorizedException).getResponse() as { code: string };
      expect(response.code).toBe('REFRESH_TOKEN_REUSED');
    }

    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
