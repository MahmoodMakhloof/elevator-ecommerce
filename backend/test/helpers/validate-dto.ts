import { ArgumentMetadata, BadRequestException, ValidationPipe } from '@nestjs/common';

/**
 * Runs a payload through the exact ValidationPipe configuration that
 * configureApp() installs globally, so DTO unit tests see what a request would.
 */
export const globalValidationPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });

export async function validateAs<T>(
  metatype: new (...args: any[]) => T,
  value: unknown,
  type: ArgumentMetadata['type'] = 'body',
): Promise<T> {
  return globalValidationPipe().transform(value, { type, metatype, data: '' });
}

/** Resolves to the validation messages, or [] when the payload is accepted. */
export async function dtoErrors(metatype: new (...args: any[]) => any, value: unknown, type: ArgumentMetadata['type'] = 'body'): Promise<string[]> {
  try {
    await validateAs(metatype, value, type);
    return [];
  } catch (e) {
    if (e instanceof BadRequestException) {
      const msg = (e.getResponse() as any).message;
      return Array.isArray(msg) ? msg : [String(msg)];
    }
    throw e;
  }
}
