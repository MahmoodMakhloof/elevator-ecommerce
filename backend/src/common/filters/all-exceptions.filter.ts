import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { reportServerError } from '../../monitoring/monitoring';
import { redactUrl } from '../redact-url';

/**
 * Catches every unhandled exception and returns a consistent, safe error shape.
 *
 * SECURITY: In production we never leak stack traces, ORM internals, or raw
 * error messages for unexpected (5xx) errors — those are logged server-side and
 * the client receives a generic message. Prisma's known request errors are
 * translated to appropriate HTTP status codes so the API behaves predictably.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');
  private readonly isProduction = process.env.NODE_ENV === 'production';

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { status, message, error, extra } = this.resolve(exception);

    // Log server-side: full detail for 5xx, terse for expected 4xx.
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `${request.method} ${redactUrl(request.url)} -> ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
      // No-op unless SENTRY_DSN is set (docs/MONITORING.md).
      reportServerError(exception, request, status);
    } else {
      this.logger.warn(
        `${request.method} ${redactUrl(request.url)} -> ${status}: ${
          Array.isArray(message) ? message.join('; ') : message
        }`,
      );
    }

    response.status(status).json({
      // Extras first: the canonical envelope below always wins on collision.
      ...extra,
      statusCode: status,
      error,
      message,
      path: redactUrl(request.url),
      timestamp: new Date().toISOString(),
    });
  }

  private resolve(exception: unknown): {
    status: number;
    message: string | string[];
    error: string;
    extra?: Record<string, unknown>;
  } {
    // NestJS HttpExceptions (most expected errors) — pass through.
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        return { status, message: res, error: exception.name };
      }
      const body = res as Record<string, unknown>;
      // Anything a hand-written exception body carries beyond the envelope is
      // machine-readable detail the client needs (e.g. the INSUFFICIENT_STOCK
      // code + per-item shortfall a cart uses to highlight the bad lines).
      // Dropping it here silently reduced every such error to a bare string.
      const { statusCode: _s, error: _e, message: _m, ...extra } = body;
      return {
        status,
        message: (body.message as string | string[]) ?? exception.message,
        error: (body.error as string) ?? exception.name,
        extra: Object.keys(extra).length > 0 ? extra : undefined,
      };
    }

    // Prisma known request errors — translate to sensible HTTP codes.
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.resolvePrisma(exception);
    }

    if (exception instanceof Prisma.PrismaClientValidationError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Invalid data provided.',
        error: 'Bad Request',
      };
    }

    // Anything else is unexpected — never leak details in production.
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: this.isProduction
        ? 'Internal server error'
        : exception instanceof Error
          ? exception.message
          : 'Internal server error',
      error: 'Internal Server Error',
    };
  }

  private resolvePrisma(exception: Prisma.PrismaClientKnownRequestError): {
    status: number;
    message: string | string[];
    error: string;
  } {
    switch (exception.code) {
      case 'P2002': {
        return {
          status: HttpStatus.CONFLICT,
          message: 'A record with these details already exists.',
          error: 'Conflict',
        };
      }
      case 'P2025':
        return {
          status: HttpStatus.NOT_FOUND,
          message: 'The requested record was not found.',
          error: 'Not Found',
        };
      case 'P2003':
        return {
          status: HttpStatus.BAD_REQUEST,
          message: 'Related record not found or constraint failed.',
          error: 'Bad Request',
        };
      case 'P2014':
        return {
          status: HttpStatus.BAD_REQUEST,
          message: 'The change would violate a required relation.',
          error: 'Bad Request',
        };
      default:
        // Unknown DB error: don't leak the query/details to the client.
        return {
          status: HttpStatus.INTERNAL_SERVER_ERROR,
          message: this.isProduction
            ? 'A database error occurred.'
            : `Database error (${exception.code}): ${exception.message}`,
          error: 'Internal Server Error',
        };
    }
  }
}
