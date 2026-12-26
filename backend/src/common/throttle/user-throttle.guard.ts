import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Optional,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerStorage } from '@nestjs/throttler';
import { RedisThrottlerStorage } from '../redis-throttler.storage';
import { PrismaService } from '../../prisma/prisma.service';
import { fromInside } from './inside';

/**
 * Rate limits per signed-in user instead of per IP.
 *
 * The global ThrottlerGuard keys on the client IP. Mobile carriers in the
 * region put thousands of phones behind one NAT address, so an IP limit both
 * blocks innocent users and lets one abuser spread across addresses. On the
 * open-market controllers the global guard is skipped (@SkipThrottle) and this
 * guard counts per authenticated user id (fallback: IP when, unusually, there
 * is no user). It must run after JwtAuthGuard: list it last in @UseGuards.
 *
 * Counts live in Redis (shared by every instance) with the same in-memory
 * fallback as the global limiter.
 */

export interface UserThrottleRule {
  /** Requests allowed per window. */
  limit: number;
  /** Window length in ms. */
  ttl: number;
  /** Counter name: rules with the same name share one bucket per user. */
  name?: string;
  /**
   * Checked first for a signed-in user: when it resolves true the request is
   * free (not counted, never blocked). Used by contact reveals so re-opening
   * a number already revealed does not spend the reveal budget. An error
   * counts the request as usual (fail closed).
   */
  skipIf?: (db: PrismaService, userId: string, params: Record<string, string | undefined>) => Promise<boolean>;
}

export const USER_THROTTLE_KEY = 'montra:userThrottle';
export const USER_THROTTLE_STORAGE = Symbol('USER_THROTTLE_STORAGE');

/** Method or class level; the method rule wins. */
export const UserThrottle = (rule: UserThrottleRule) => SetMetadata(USER_THROTTLE_KEY, rule);

/**
 * `u:<id>` for a signed-in user, `ip:<address>` otherwise. A team member acting
 * for a business (req.user is then the owner, see business/member-access.ts)
 * is counted on its own id: members never drain the owner's budget, nor each
 * other's.
 */
export function userThrottleTracker(req: { user?: { id?: string; actingMember?: { userId?: string } | null } | null; ip?: string }): string {
  const id = req?.user?.actingMember?.userId || req?.user?.id;
  if (id) return `u:${id}`;
  // Same address the global limiter uses (Express `trust proxy` decides it).
  return `ip:${req?.ip ?? 'unknown'}`;
}

/** Provider for a module that uses the guard (one Redis link; not registered for health twice). */
export const userThrottleStorageProvider = {
  provide: USER_THROTTLE_STORAGE,
  useFactory: () => new RedisThrottlerStorage(),
};

@Injectable()
export class UserThrottleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(USER_THROTTLE_STORAGE) private readonly storage: ThrottlerStorage,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<UserThrottleRule | undefined>(USER_THROTTLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rule) return true;
    const http = context.switchToHttp();
    const req = http.getRequest();
    const userId: string | undefined = req?.user?.id;
    // The site's own servers, reading public pages for everybody.
    if (!userId && fromInside(req)) return true;
    if (rule.skipIf && userId && this.prisma) {
      const free = await rule.skipIf(this.prisma, userId, req?.params ?? {}).catch(() => false);
      if (free) return true;
    }
    const name = rule.name ?? `${context.getClass().name}.${context.getHandler().name}`;
    const key = `user:${name}:${userThrottleTracker(req)}`;
    const rec = await this.storage.increment(key, rule.ttl, rule.limit, rule.ttl, 'user');
    if (rec.isBlocked || rec.totalHits > rule.limit) {
      const retry = Math.max(1, rec.timeToBlockExpire || rec.timeToExpire || Math.ceil(rule.ttl / 1000));
      http.getResponse()?.header?.('Retry-After', String(retry));
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, code: 'RATE_LIMITED', message: 'Too many requests, please slow down', retryAfter: retry },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
