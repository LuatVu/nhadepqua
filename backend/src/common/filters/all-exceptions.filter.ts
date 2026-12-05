import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

const DEFAULT_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  402: 'PAYMENT_REQUIRED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
  503: 'SERVICE_UNAVAILABLE',
};

const DEFAULT_MESSAGES: Record<number, string> = {
  400: 'Dữ liệu không hợp lệ.',
  401: 'Vui lòng đăng nhập.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy.',
  429: 'Bạn thao tác quá nhanh, vui lòng thử lại sau.',
};

/**
 * One error format for every endpoint: { error: { code, message, details } }.
 * Never leaks stack traces, SQL or internal messages for unexpected errors.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      const payload = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
      const body: ErrorBody = {
        error: {
          code: typeof payload.code === 'string' ? payload.code : (DEFAULT_CODES[status] ?? 'ERROR'),
          message:
            typeof payload.code === 'string' && typeof payload.message === 'string'
              ? payload.message
              : (DEFAULT_MESSAGES[status] ?? 'Có lỗi xảy ra.'),
          ...(payload.details !== undefined ? { details: payload.details } : {}),
        },
      };
      response.status(status).json(body);
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    const body: ErrorBody = {
      error: { code: 'INTERNAL_ERROR', message: 'Có lỗi hệ thống, vui lòng thử lại sau.' },
    };
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}
