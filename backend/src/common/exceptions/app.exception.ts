import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Business error with a stable code for clients and a Vietnamese message for users
 * (docs/conventions/api.md). Example:
 *   throw new AppException('INSUFFICIENT_BALANCE', 'Số dư không đủ để đăng tin.', HttpStatus.PAYMENT_REQUIRED);
 */
export class AppException extends HttpException {
  constructor(
    public readonly code: string,
    message: string,
    status: HttpStatus = HttpStatus.UNPROCESSABLE_ENTITY,
    public readonly details?: Record<string, unknown>,
  ) {
    super({ code, message, details }, status);
  }
}
