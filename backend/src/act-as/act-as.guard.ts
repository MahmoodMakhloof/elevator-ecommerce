import { CallHandler, CanActivate, ExecutionContext, ForbiddenException, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';
import { extractSession } from '../common/auth/session-cookie';
import { ACT_SCOPE, actBlocked } from '../common/auth/act-session';
import { routePath, unverifiedScope } from '../cabin/studio-session';
import { PrismaService } from '../prisma/prisma.service';

/** Refuses what an admin must not do in a customer's name (sign-in identity, bank withdrawals…). */
@Injectable()
export class ActAsGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<Request>();
    // The scope is only read to refuse; the signature is checked by the JWT guard as always.
    if (unverifiedScope(extractSession(req)?.token) !== ACT_SCOPE) return true;
    if (!actBlocked(req.method, routePath(req.originalUrl ?? req.url), req.body)) return true;
    throw new ForbiddenException({
      statusCode: 403,
      code: 'ACT_AS_BLOCKED',
      message: 'الإجراء ده لازم صاحب الحساب يعمله بنفسه من حسابه (بيانات الدخول، ربط الواتساب، سحب الرصيد، فريق العمل).',
    });
  }
}

/** One activity-log row per change an admin makes as someone else. Never the body: it may hold personal data. */
@Injectable()
export class ActAsInterceptor implements NestInterceptor {
  private readonly logger = new Logger('ActAs');

  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Request & { user?: any }>();
    // Read before the handler: RolesGuard may have swapped req.user for the business owner's.
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next.handle();
    if (unverifiedScope(extractSession(req)?.token) !== ACT_SCOPE) return next.handle();
    const claims = actClaims(extractSession(req)!.token);
    // No verified user on the request (public route): nothing was done in anybody's name.
    if (!claims || !req.user?.id) return next.handle();
    const path = routePath(req.originalUrl ?? req.url);
    return next.handle().pipe(
      tap((res) => {
        void this.prisma.activityLog
          .create({
            data: {
              userId: claims.act,
              type: 'SYSTEM_EVENT',
              entityType: 'user',
              entityId: claims.sub,
              action: 'act_as.write',
              description: `باسم العميل: ${req.method} ${path}`.slice(0, 500),
              metadata: { method: req.method, path, onBehalfOf: claims.sub, resultId: resultId(res) },
              ipAddress: req.ip ?? null,
              userAgent: String(req.headers['user-agent'] ?? '').slice(0, 180) || null,
            },
          })
          .catch((e: Error) => this.logger.error(`act-as log failed (${req.method} ${path}): ${e.message}`));
      }),
    );
  }
}

function resultId(res: unknown): string | null {
  const id = (res as { id?: unknown } | null | undefined)?.id;
  return typeof id === 'string' ? id.slice(0, 64) : null;
}

/** Claims of a token the JWT guard already verified on this request. */
function actClaims(token: string): { act: string; sub: string } | null {
  try {
    const p = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    return typeof p?.act === 'string' && typeof p?.sub === 'string' ? { act: p.act, sub: p.sub } : null;
  } catch {
    return null;
  }
}
