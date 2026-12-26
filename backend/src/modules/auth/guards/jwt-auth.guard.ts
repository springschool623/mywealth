import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import jwt from 'jsonwebtoken';
import { ACCESS_TOKEN_COOKIE } from '../auth.constants';
import type { AccessTokenPayload, RequestWithUser } from '../auth.types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = request.cookies?.[ACCESS_TOKEN_COOKIE] as string | undefined;

    if (!token) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Vui lòng đăng nhập để tiếp tục',
      });
    }

    const secret = this.config.get<string>('JWT_ACCESS_SECRET');
    if (!secret) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Cấu hình xác thực chưa sẵn sàng',
      });
    }

    try {
      const payload = jwt.verify(token, secret) as AccessTokenPayload;
      if (!payload.sub || !payload.email) {
        throw new Error('Malformed access token payload');
      }
      request.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role ?? 'USER',
      };
      return true;
    } catch {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
      });
    }
  }
}
