import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { DecimalSerializationInterceptor } from './interceptors/decimal-serialization.interceptor';

/**
 * Global app configuration shared by main.ts and the e2e test factory.
 * Single source of truth: prefix, cookies, validation, exception shape.
 * (helmet/compression/CORS stay in main.ts — transport concerns, not contract.)
 */
export function configureApp(app: INestApplication): void {
  // Behind exactly one reverse proxy (nginx). Without this req.ip is always
  // the nginx container, so every client shared ONE throttler bucket: a single
  // abuser 429'd the whole site and per-IP limits limited nothing. Trusting
  // one hop makes req.ip the address nginx saw (the right-most
  // X-Forwarded-For entry), which a client cannot spoof by sending its own
  // X-Forwarded-For. Never raise this without adding a proxy in front.
  const instance = app.getHttpAdapter?.()?.getInstance?.();
  if (instance && typeof instance.set === 'function') {
    instance.set('trust proxy', 1);
  }

  // Sessions live in a cookie, so parsing them is part of the auth contract,
  // not a transport detail — an app without this silently 401s every browser
  // request, which is exactly what e2e used to miss by only wiring it in
  // main.ts.
  app.use(cookieParser());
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
