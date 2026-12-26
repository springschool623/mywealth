import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ApiErrorEnvelope } from '@mywealth/shared';

interface HttpErrorPayload {
  code?: string;
  message?: string | string[];
  details?: Record<string, unknown> | unknown[];
}

function statusToErrorCode(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'BAD_REQUEST';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHORIZED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'RATE_LIMITED';
    default:
      return status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'HTTP_ERROR';
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'Đã xảy ra lỗi hệ thống nội bộ';
    let details: Record<string, unknown> | unknown[] | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const raw = exception.getResponse();

      if (typeof raw === 'string') {
        code = statusToErrorCode(status);
        message = raw;
      } else if (raw && typeof raw === 'object') {
        const payload = raw as HttpErrorPayload;
        code = typeof payload.code === 'string' ? payload.code : statusToErrorCode(status);
        if (Array.isArray(payload.message)) {
          message = payload.message.join('; ');
        } else if (typeof payload.message === 'string') {
          message = payload.message;
        } else {
          message = exception.message;
        }
        details = payload.details;
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    } else {
      this.logger.error('Unknown non-Error exception thrown');
    }

    const body: ApiErrorEnvelope = {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
      meta: {
        timestamp: new Date().toISOString(),
      },
    };

    response.status(status).json(body);
  }
}
