import type { AuditService } from '../../common/audit/audit.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from './users.service';

const NOW = new Date('2026-12-26T00:00:00.000Z');

describe('UsersService', () => {
  it('updates settings scoped to userId and records beforeState/afterState audit log', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const prisma: {
      userSetting: { findUnique: jest.Mock; upsert: jest.Mock };
      $transaction: jest.Mock;
    } = {
      userSetting: {
        findUnique: jest.fn().mockResolvedValue({
          userId,
          reportingCurrency: 'VND',
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'vi-VN',
          theme: 'dark',
          updatedAt: NOW,
        }),
        upsert: jest.fn().mockResolvedValue({
          userId,
          reportingCurrency: 'USD',
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'vi-VN',
          theme: 'light',
          updatedAt: NOW,
        }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    const audit = {
      record: jest.fn().mockResolvedValue(undefined),
    };

    const service = new UsersService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    );

    const updated = await service.updateSettings(
      userId,
      { reportingCurrency: 'USD', theme: 'light' },
      '127.0.0.1',
    );

    expect(prisma.userSetting.findUnique).toHaveBeenCalledWith({ where: { userId } });
    expect(prisma.userSetting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId },
      }),
    );
    expect(updated.reportingCurrency).toBe('USD');
    expect(updated.theme).toBe('light');

    expect(audit.record).toHaveBeenCalledWith(
      {
        userId,
        entityType: 'USER_SETTING',
        entityId: userId,
        action: 'USER_SETTINGS_UPDATED',
        beforeState: {
          reportingCurrency: 'VND',
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'vi-VN',
          theme: 'dark',
        },
        afterState: {
          reportingCurrency: 'USD',
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'vi-VN',
          theme: 'light',
        },
        ipAddress: '127.0.0.1',
      },
      prisma,
    );
  });
});
