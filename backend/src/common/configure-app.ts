import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { DecimalSerializationInterceptor } from './interceptors/decimal-serialization.interceptor';

/**
 * Global app configuration shared by main.ts and the e2e test factory.
 * Single source of truth: prefix, validation, exception shape.
 * (helmet/compression/CORS stay in main.ts — transport concerns, not contract.)
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(process.env.API_PREFIX || 'api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalInterceptors(new DecimalSerializationInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());
}
