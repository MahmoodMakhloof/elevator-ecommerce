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
import {
  APP_MAX_SESSION_AGE_MS,
  APP_TOKEN_TTL,
  APP_TOKEN_TTL_MS,
  WEB_MAX_SESSION_AGE_MS,
  isAdminRole,
  sessionClass,
} from '../auth/session-policy';

/**
 * Keeps a signed-in browser signed in.
 *
 * Access tokens are fixed-lifetime and there is no refresh token, so without
 * this every dashboard silently expired mid-use and dumped the user on /login.
 * Any successful authenticated request re-issues the cookie once the token is
 * past the halfway mark of its life, so an active session stays alive and an
 * abandoned one still dies on schedule. Renewal is capped: the original login
 * time (`oiat`) is carried through every renewal, and once the session is
 * older than MAX_SESSION_AGE_MS it is no longer renewed — a stolen cookie
 * cannot be kept alive forever just by using it.
 *
 * It also migrates sessions that predate per-dashboard cookies onto the cookie
 * their app now reads, so an admin who was signed in across the deploy is not
 * knocked out the next time someone signs in on another Montra app.
 */
/** Response header carrying a renewed token to the mobile apps. */
export const APP_TOKEN_HEADER = 'X-Session-Token';

/** The Montra mobile apps send X-Montra-Client: customer-app | business-app. */
function isMobileApp(req: Request): boolean {
  const v = req.headers['x-montra-client'];
  return typeof v === 'string' && /^[a-z]+-app$/.test(v);
}

@Injectable()
export class SessionRefreshInterceptor implements NestInterceptor {
  /** Renew once less than this share of the token's life is left. */
  private static readonly RENEW_BELOW = 0.5;

  /** Absolute cap on a web session's age, measured from the original login. */
  static readonly MAX_SESSION_AGE_MS = WEB_MAX_SESSION_AGE_MS;

  /**
   * Phones stay signed in longer than browsers (a technician should not need a
   * new WhatsApp code every month): rolling 30-day inactivity, 180-day
   * absolute cap — the same caps JwtStrategy enforces (session-policy.ts).
   */
  static readonly APP_MAX_SESSION_AGE_MS = APP_MAX_SESSION_AGE_MS;

  constructor(private readonly jwtService: JwtService) {}

  /** Past half-life and inside the app cap: send a fresh token in X-Session-Token. */
  private renewAppToken(token: string, res: Response): void {
    let payload: any;
    try {
      payload = this.jwtService.decode(token);
    } catch {
      return;
    }
    if (!payload?.exp || !payload?.sub) return;
    // Scoped tokens (Cabin Studio) are never renewed into full sessions.
    if (payload.scope) return;
    // A web session (cookie token replayed as Bearer) is never turned into an app session.
    if (payload.cls === 'web') return;
    // SEC-4: ADMIN sessions are absolute-12h and never renewed.
    if (isAdminRole(payload.role)) return;
    if (payload.exp * 1000 - Date.now() >= APP_TOKEN_TTL_MS * SessionRefreshInterceptor.RENEW_BELOW) return;
    const nowSec = Math.floor(Date.now() / 1000);
    const oiat = typeof payload.oiat === 'number' ? payload.oiat : nowSec;
    const age = (nowSec - oiat) * 1000;
    // Legacy tokens (no cls, minted before session classes) are upgraded only
    // while still inside the 30-day cap JwtStrategy applied to them.
    const cap = sessionClass(payload) === 'app' ? SessionRefreshInterceptor.APP_MAX_SESSION_AGE_MS : WEB_MAX_SESSION_AGE_MS;
    if (age >= cap) return;
    res.setHeader(
      APP_TOKEN_HEADER,
      this.jwtService.sign(
        {
          sub: payload.sub,
          email: payload.email,
          role: payload.role,
          tokenVersion: payload.tokenVersion ?? 0,
          oiat,
          cls: 'app',
        },
        { expiresIn: APP_TOKEN_TTL },
      ),
    );
  }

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
    if (!session) return;
    // Bearer callers (server-to-server, scripts) manage their own tokens; a
    // Set-Cookie would be noise they never send back. The mobile apps are the
    // exception: they identify themselves and get a renewed token in a header.
    if (!session.cookieName) {
      if (isMobileApp(req)) this.renewAppToken(session.token, res);
      return;
    }

    let payload: any;
    try {
      payload = this.jwtService.decode(session.token);
    } catch {
      return;
    }
    if (!payload?.exp || !payload?.sub) return;
    // Scoped tokens (Cabin Studio, cabin/studio-session.ts) expire as issued.
    if (payload.scope) return;
    // SEC-4: ADMIN sessions are absolute-12h and never renewed.
    if (isAdminRole(payload.role)) return;

    const expiresInMs = payload.exp * 1000 - Date.now();
    const isStale =
      expiresInMs < sessionTtlMs() * SessionRefreshInterceptor.RENEW_BELOW;
    const isOnWrongCookie = session.cookieName !== sessionCookieName(req);

    if (!isStale && !isOnWrongCookie) return;

    // Tokens minted before `oiat` existed are treated as starting now.
    const nowSec = Math.floor(Date.now() / 1000);
    const oiat = typeof payload.oiat === 'number' ? payload.oiat : nowSec;
    if ((nowSec - oiat) * 1000 >= SessionRefreshInterceptor.MAX_SESSION_AGE_MS) {
      return;
    }

    setSessionCookie(
      req,
      res,
      this.jwtService.sign({
        sub: payload.sub,
        email: payload.email,
        role: payload.role,
        tokenVersion: payload.tokenVersion ?? 0,
        oiat,
        cls: 'web',
      }),
    );
  }
}
