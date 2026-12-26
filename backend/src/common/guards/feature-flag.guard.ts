import {
  Injectable,
  NotFoundException,
  type CanActivate,
  type Type,
} from '@nestjs/common';

export function createFeatureFlagGuard(envKey: string, featureName: string): Type<CanActivate> {
  @Injectable()
  class FeatureFlagGuard implements CanActivate {
    canActivate(): boolean {
      const enabled = (process.env[envKey] ?? 'false').toLowerCase() === 'true';
      if (!enabled) {
        throw new NotFoundException({
          code: 'FEATURE_DISABLED',
          message: `Tính năng ${featureName} đang tắt ở chế độ cá nhân (Personal-First).`,
        });
      }
      return true;
    }
  }

  return FeatureFlagGuard;
}
