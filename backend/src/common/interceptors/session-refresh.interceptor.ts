import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import {
  extractSession,
  sessionCookieName,
  setSessionCookie,
  sessionTtlMs,
} from '../auth/session-cookie';

/**
 * Keeps a signed-in browser signed in.
 *
 * Access tokens are fixed-lifetime and there is no refresh token, so without
 * this every dashboard silently expired mid-use and dumped the user on /login.
 * Any successful authenticated request re-issues the cookie once the token is
 * past the halfway mark of its life, which means an active session never
 * expires and an abandoned one still dies on schedule.
 *
 * It also migrates sessions that predate per-dashboard cookies onto the cookie
 * their app now reads, so an admin who was signed in across the deploy is not
 * knocked out the next time someone signs in on another Montra app.
 */
@Injectable()
export class SessionRefreshInterceptor implements NestInterceptor {
  /** Renew once less than this share of the token's life is left. */
  private static readonly RENEW_BELOW = 0.5;

  constructor(private readonly jwtService: JwtService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    return next.handle().pipe(tap(() => this.renewIfNeeded(req, res)));
  }

  private renewIfNeeded(req: Request, res: Response): void {
    const user = (req as any).user;
    if (!user?.id) return;

    // Login/logout/change-password already decided what the cookie should be.
    if (res.headersSent || res.getHeader('Set-Cookie')) return;

    const session = extractSession(req);
    // Bearer callers (server-to-server, scripts) manage their own tokens; a
    // Set-Cookie would be noise they never send back.
    if (!session?.cookieName) return;

    let payload: any;
    try {
      payload = this.jwtService.decode(session.token);
    } catch {
      return;
    }
    if (!payload?.exp || !payload?.sub) return;

    const expiresInMs = payload.exp * 1000 - Date.now();
    const isStale =
      expiresInMs < sessionTtlMs() * SessionRefreshInterceptor.RENEW_BELOW;
    const isOnWrongCookie = session.cookieName !== sessionCookieName(req);

    if (!isStale && !isOnWrongCookie) return;

    setSessionCookie(
      req,
      res,
      this.jwtService.sign({
        sub: payload.sub,
        email: payload.email,
        role: payload.role,
        tokenVersion: payload.tokenVersion ?? 0,
      }),
    );
  }
}
