import { HttpStatus, ValidationError, ValidationPipe } from '@nestjs/common';
import { AppException } from './exceptions/app.exception.js';

function flatten(errors: ValidationError[], parent = ''): { field: string; message: string }[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).map((message) => ({ field, message }));
    return [...own, ...flatten(error.children ?? [], field)];
  });
}

/** Global ValidationPipe that reports errors as VALIDATION_ERROR with details.fields. */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) =>
      new AppException('VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', HttpStatus.BAD_REQUEST, {
        fields: flatten(errors),
      }),
  });
}
