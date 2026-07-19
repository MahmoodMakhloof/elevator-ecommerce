import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { Decimal } from '../money.util';

/**
 * Serialises Prisma.Decimal money values to plain numbers in JSON responses.
 *
 * Prisma's Decimal.toJSON() returns a string, which would break every client
 * that expects numeric money fields. This interceptor recursively walks the
 * response payload and converts Decimal instances to JavaScript numbers before
 * NestJS serialises the response body.
 */
@Injectable()
export class DecimalSerializationInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(map((value) => this.transform(value)));
  }

  private transform(value: unknown): unknown {
    if (value instanceof Decimal) {
      return value.toNumber();
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.transform(item));
    }

    if (value && typeof value === 'object') {
      // Preserve Date instances and other special objects; only plain objects
      // need recursive transformation.
      if (value instanceof Date) {
        return value;
      }

      const result: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value)) {
        result[key] = this.transform(val);
      }
      return result;
    }

    return value;
  }
}
