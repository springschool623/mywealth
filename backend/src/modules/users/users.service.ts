import { Injectable } from '@nestjs/common';
import type {
  ThemeMode,
  UpdateUserSettingsRequest,
  UserSettingsDto,
} from '@mywealth/shared';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async updateSettings(
    userId: string,
    dto: UpdateUserSettingsRequest,
    ipAddress?: string,
  ): Promise<UserSettingsDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.userSetting.findUnique({
        where: { userId },
      });

      const beforeState = existing
        ? {
            reportingCurrency: existing.reportingCurrency.trim(),
            timezone: existing.timezone,
            locale: existing.locale,
            theme: existing.theme,
          }
        : null;

      const updated = await tx.userSetting.upsert({
        where: { userId },
        create: {
          userId,
          reportingCurrency: dto.reportingCurrency ?? 'VND',
          timezone: dto.timezone ?? 'Asia/Ho_Chi_Minh',
          locale: dto.locale ?? 'vi-VN',
          theme: dto.theme ?? 'dark',
        },
        update: {
          ...(dto.reportingCurrency !== undefined
            ? { reportingCurrency: dto.reportingCurrency }
            : {}),
          ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
          ...(dto.locale !== undefined ? { locale: dto.locale } : {}),
          ...(dto.theme !== undefined ? { theme: dto.theme } : {}),
        },
      });

      const afterState = {
        reportingCurrency: updated.reportingCurrency.trim(),
        timezone: updated.timezone,
        locale: updated.locale,
        theme: updated.theme,
      };

      await this.audit.record(
        {
          userId,
          entityType: 'USER_SETTING',
          entityId: userId,
          action: 'USER_SETTINGS_UPDATED',
          beforeState,
          afterState,
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return {
        reportingCurrency: afterState.reportingCurrency,
        timezone: afterState.timezone,
        locale: afterState.locale,
        theme: (afterState.theme === 'light' ? 'light' : 'dark') as ThemeMode,
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }
}
