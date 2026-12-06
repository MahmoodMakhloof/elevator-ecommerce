import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { MEMBER_ACTION_KEY } from './member-access';
import { MemberActionAuditService, auditRowFor } from './member-action-audit';

/** Global (APP_INTERCEPTOR in BusinessModule): runs after the guards, so req.user.actingMember is set by then. */
@Injectable()
export class MemberActionAuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: MemberActionAuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const http = context.switchToHttp();
    const req = http.getRequest();
    if (!req?.user?.actingMember) return next.handle();
    const action = this.reflector.getAllAndOverride<string>(MEMBER_ACTION_KEY, [context.getHandler(), context.getClass()]);
    return next.handle().pipe(
      tap({
        next: () => {
          const row = auditRowFor(req, action, http.getResponse()?.statusCode);
          if (row) void this.audit.record(row);
        },
      }),
    );
  }
}
