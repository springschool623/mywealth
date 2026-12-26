import {
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type {
  AuthUserDto,
  LoginRequest,
  RegisterRequest,
  ThemeMode,
  UserRole,
  UserSettingsDto,
} from '@mywealth/shared';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  BCRYPT_COST,
  DEFAULT_ACCESS_EXPIRES_IN,
  DEFAULT_ACCESS_TTL_MS,
  DEFAULT_REFRESH_EXPIRES_IN,
  DEFAULT_REFRESH_TTL_MS,
} from './auth.constants';
import type { AccessTokenPayload } from './auth.types';

export interface AuthSessionResult {
  user: AuthUserDto;
  accessToken: string;
  refreshToken: string;
  accessMaxAgeMs: number;
  refreshMaxAgeMs: number;
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function parseDurationMs(expr: string | undefined, fallbackMs: number): number {
  if (!expr) {
    return fallbackMs;
  }
  const trimmed = expr.trim();
  const match = /^(\d+)(s|m|h|d)$/.exec(trimmed);
  if (!match || !match[1] || !match[2]) {
    return fallbackMs;
  }
  const amount = BigInt(match[1]);
  const unit = match[2];
  let unitMs = 1000n;
  if (unit === 'm') {
    unitMs = 60_000n;
  } else if (unit === 'h') {
    unitMs = 3_600_000n;
  } else if (unit === 'd') {
    unitMs = 86_400_000n;
  }
  const result = amount * unitMs;
  if (result <= 0n || result > 365n * 86_400_000n) {
    return fallbackMs;
  }
  return parseInt(result.toString(), 10);
}

interface UserWithSettingsRecord {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  createdAt: Date;
  settings: {
    reportingCurrency: string;
    timezone: string;
    locale: string;
    theme: string;
    updatedAt: Date;
  } | null;
}

export function mapUserToDto(user: UserWithSettingsRecord): AuthUserDto {
  const settings: UserSettingsDto = user.settings
    ? {
        reportingCurrency: user.settings.reportingCurrency.trim(),
        timezone: user.settings.timezone,
        locale: user.settings.locale,
        theme: user.settings.theme === 'light' ? 'light' : 'dark',
        updatedAt: user.settings.updatedAt.toISOString(),
      }
    : {
        reportingCurrency: 'VND',
        timezone: 'Asia/Ho_Chi_Minh',
        locale: 'vi-VN',
        theme: 'dark' as ThemeMode,
        updatedAt: user.createdAt.toISOString(),
      };

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role === 'ADMIN' ? 'ADMIN' : ('USER' as UserRole),
    createdAt: user.createdAt.toISOString(),
    settings,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  private getAccessSecret(): string {
    const secret = this.config.get<string>('JWT_ACCESS_SECRET');
    if (!secret) {
      throw new InternalServerErrorException({
        code: 'AUTH_CONFIG_ERROR',
        message: 'Thiếu cấu hình JWT_ACCESS_SECRET',
      });
    }
    return secret;
  }

  private getAccessExpiresIn(): string {
    return this.config.get<string>('JWT_ACCESS_EXPIRES_IN') ?? DEFAULT_ACCESS_EXPIRES_IN;
  }

  private getRefreshExpiresIn(): string {
    return this.config.get<string>('JWT_REFRESH_EXPIRES_IN') ?? DEFAULT_REFRESH_EXPIRES_IN;
  }

  getAccessMaxAgeMs(): number {
    return parseDurationMs(this.getAccessExpiresIn(), DEFAULT_ACCESS_TTL_MS);
  }

  getRefreshMaxAgeMs(): number {
    return parseDurationMs(this.getRefreshExpiresIn(), DEFAULT_REFRESH_TTL_MS);
  }

  private signAccessToken(user: { id: string; email: string; role: string }): string {
    const payload: AccessTokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    };
    const options: SignOptions = {
      expiresIn: this.getAccessExpiresIn() as SignOptions['expiresIn'],
    };
    return jwt.sign(payload, this.getAccessSecret(), options);
  }

  private generateRawRefreshToken(): string {
    return crypto.randomBytes(48).toString('hex');
  }

  async register(dto: RegisterRequest, ipAddress?: string): Promise<AuthSessionResult> {
    const registrationEnabled =
      (this.config.get<string>('APP_REGISTRATION_ENABLED') ?? 'false').toLowerCase() === 'true';

    if (!registrationEnabled) {
      throw new ForbiddenException({
        code: 'REGISTRATION_DISABLED',
        message: 'Đăng ký tài khoản mới hiện đang tạm khóa',
      });
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Email này đã được đăng ký',
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);
    const rawRefreshToken = this.generateRawRefreshToken();
    const refreshTokenHash = hashRefreshToken(rawRefreshToken);
    const refreshMaxAgeMs = this.getRefreshMaxAgeMs();
    const refreshExpiresAt = new Date(Date.now() + refreshMaxAgeMs);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          fullName: dto.fullName ?? null,
          role: 'USER',
          settings: {
            create: {
              reportingCurrency: 'VND',
              timezone: 'Asia/Ho_Chi_Minh',
              locale: 'vi-VN',
              theme: 'dark',
            },
          },
        },
        include: { settings: true },
      });

      await tx.refreshToken.create({
        data: {
          userId: created.id,
          tokenHash: refreshTokenHash,
          expiresAt: refreshExpiresAt,
        },
      });

      await this.audit.record(
        {
          userId: created.id,
          entityType: 'USER',
          entityId: created.id,
          action: 'USER_REGISTERED',
          afterState: {
            email: created.email,
            fullName: created.fullName,
            role: created.role,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return created;
    });

    const accessToken = this.signAccessToken(user);

    return {
      user: mapUserToDto(user),
      accessToken,
      refreshToken: rawRefreshToken,
      accessMaxAgeMs: this.getAccessMaxAgeMs(),
      refreshMaxAgeMs,
    };
  }

  async login(dto: LoginRequest, ipAddress?: string): Promise<AuthSessionResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { settings: true },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email hoặc mật khẩu không chính xác',
      });
    }

    const validPassword = await bcrypt.compare(dto.password, user.passwordHash);
    if (!validPassword) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email hoặc mật khẩu không chính xác',
      });
    }

    const rawRefreshToken = this.generateRawRefreshToken();
    const refreshTokenHash = hashRefreshToken(rawRefreshToken);
    const refreshMaxAgeMs = this.getRefreshMaxAgeMs();
    const refreshExpiresAt = new Date(Date.now() + refreshMaxAgeMs);

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: refreshTokenHash,
          expiresAt: refreshExpiresAt,
        },
      });

      await this.audit.record(
        {
          userId: user.id,
          entityType: 'USER',
          entityId: user.id,
          action: 'USER_LOGGED_IN',
          ipAddress: ipAddress ?? null,
        },
        tx,
      );
    });

    const accessToken = this.signAccessToken(user);

    return {
      user: mapUserToDto(user),
      accessToken,
      refreshToken: rawRefreshToken,
      accessMaxAgeMs: this.getAccessMaxAgeMs(),
      refreshMaxAgeMs,
    };
  }

  async refresh(rawRefreshToken: string | undefined, _ipAddress?: string): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Thiếu refresh token',
      });
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: { settings: true },
        },
      },
    });

    if (!stored || stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Refresh token không hợp lệ hoặc đã hết hạn',
      });
    }

    if (stored.revokedAt !== null) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Phát hiện tái sử dụng phiên đăng nhập, vui lòng đăng nhập lại',
      });
    }

    const nextRawRefreshToken = this.generateRawRefreshToken();
    const nextRefreshTokenHash = hashRefreshToken(nextRawRefreshToken);
    const refreshMaxAgeMs = this.getRefreshMaxAgeMs();
    const nextExpiresAt = new Date(Date.now() + refreshMaxAgeMs);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: now },
      });

      if (revoked.count === 0) {
        await tx.refreshToken.updateMany({
          where: { userId: stored.userId, revokedAt: null },
          data: { revokedAt: now },
        });
        throw new UnauthorizedException({
          code: 'REFRESH_TOKEN_REUSED',
          message: 'Phát hiện tái sử dụng phiên đăng nhập, vui lòng đăng nhập lại',
        });
      }

      await tx.refreshToken.create({
        data: {
          userId: stored.userId,
          tokenHash: nextRefreshTokenHash,
          expiresAt: nextExpiresAt,
        },
      });
    });

    const accessToken = this.signAccessToken(stored.user);

    return {
      user: mapUserToDto(stored.user),
      accessToken,
      refreshToken: nextRawRefreshToken,
      accessMaxAgeMs: this.getAccessMaxAgeMs(),
      refreshMaxAgeMs,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }
    const tokenHash = hashRefreshToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getMe(userId: string): Promise<AuthUserDto> {
    let user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { settings: true },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Không tìm thấy tài khoản tương ứng với phiên đăng nhập',
      });
    }

    if (!user.settings) {
      const settings = await this.prisma.userSetting.create({
        data: {
          userId: user.id,
          reportingCurrency: 'VND',
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'vi-VN',
          theme: 'dark',
        },
      });
      user = { ...user, settings };
    }

    return mapUserToDto(user);
  }
}
