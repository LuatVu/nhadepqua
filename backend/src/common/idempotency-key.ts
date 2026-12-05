import { HttpStatus, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import type { Request } from 'express';
import { AppException } from './exceptions/app.exception.js';

const PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * The client's `Idempotency-Key` header (a fresh UUID per user action): sending the same
 * request again with the same key charges once (docs/conventions/payments.md).
 */
export const IdempotencyKey = createParamDecorator((_: unknown, context: ExecutionContext): string => {
  const value = context.switchToHttp().getRequest<Request>().header('idempotency-key');
  if (!value || !PATTERN.test(value)) {
    throw new AppException(
      'IDEMPOTENCY_KEY_REQUIRED',
      'Thiếu hoặc sai header Idempotency-Key (8–64 ký tự chữ, số, - hoặc _).',
      HttpStatus.BAD_REQUEST,
    );
  }
  return value;
});

/** OpenAPI documentation of the header, next to @IdempotencyKey(). */
export const ApiIdempotencyKey = () =>
  ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Mã duy nhất cho mỗi thao tác của người dùng (UUID). Gửi lại cùng mã không bị trừ tiền lần hai.',
  });
