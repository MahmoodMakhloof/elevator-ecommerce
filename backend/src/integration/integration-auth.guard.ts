import { CanActivate, ExecutionContext, HttpException, HttpStatus, Inject, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerStorage } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { USER_THROTTLE_STORAGE } from '../common/throttle/user-throttle.guard';
import { IntegrationAuditService } from './integration-audit.service';
import { API_KEY_PREFIX, KEY_PREFIX_LENGTH, digestsEqual, hashApiKey } from './integration-keys';
import { INTEGRATION_SCOPES_KEY, IntegrationPrincipal } from './integration.types';

const MINUTE_MS = 60_000;
/** Failed key attempts one address may make per minute before it is answered 429. */
const FAILED_PER_MINUTE = 30;
/** lastUsedAt is refreshed at most this often (it is a hint for admins, not a ledger). */
const LAST_USED_REFRESH_MS = 60_000;

/**
 * Authenticates `Authorization: Bearer mtr_…` for @IntegrationScopes routes.
 *
 * Order: parse → look up by SHA-256 → constant-time compare of the digests →
 * active? → per-client rate limit → scopes. Every outcome is audited. The error
 * is the same 401 for an unknown, malformed or disabled key (no oracle).
 */
@Injectable()
export class IntegrationAuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
    private readonly audit: IntegrationAuditService,
    @Inject(USER_THROTTLE_STORAGE) private readonly storage: ThrottlerStorage,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest();
    const res = http.getResponse();
    const base = { method: String(req.method ?? ''), path: String(req.originalUrl ?? req.url ?? '').split('?')[0], ip: req.ip ?? null };
    const required = this.reflector.getAllAndOverride<string[] | undefined>(INTEGRATION_SCOPES_KEY, [context.getHandler(), context.getClass()]);

    const deny = async (status: number, reason: string, client: { id: string; keyPrefix: string } | null, prefix: string | null): Promise<never> => {
      await this.audit.record({ ...base, clientId: client?.id ?? null, keyPrefix: client?.keyPrefix ?? prefix, outcome: status, reason });
      if (status === 401) {
        // Failed attempts are counted per address so key guessing is throttled.
        const rec = await this.storage.increment(`integration:fail:${base.ip ?? 'unknown'}`, MINUTE_MS, FAILED_PER_MINUTE, MINUTE_MS, 'integration').catch(() => null);
        if (rec && (rec.isBlocked || rec.totalHits > FAILED_PER_MINUTE)) this.tooMany(res, rec.timeToBlockExpire || rec.timeToExpire);
        throw new UnauthorizedException({ statusCode: 401, code: 'INVALID_API_KEY', message: 'Missing, invalid or disabled API key' });
      }
      throw new ForbiddenException({ statusCode: 403, code: 'INSUFFICIENT_SCOPE', message: `This key lacks the required scope (${(required ?? []).join(', ') || 'none declared'})` });
    };

    // Fail closed: a route that forgot to declare scopes is never reachable.
    if (!required || required.length === 0) return deny(403, 'NO_SCOPE_DECLARED', null, null);

    const header = String(req.headers?.authorization ?? '');
    const m = /^Bearer\s+(\S+)$/i.exec(header);
    const key = m?.[1] ?? '';
    const prefix = key.slice(0, KEY_PREFIX_LENGTH) || null;
    if (!key.startsWith(API_KEY_PREFIX) || key.length < 20 || key.length > 200) return deny(401, 'MALFORMED_KEY', null, prefix);

    const digest = hashApiKey(key);
    const client = await this.prisma.integrationClient.findUnique({ where: { keyHash: digest } });
    // The lookup is by the digest; the explicit constant-time compare keeps the check independent of how the DB matched.
    if (!client || !digestsEqual(client.keyHash, digest)) return deny(401, 'UNKNOWN_KEY', null, prefix);
    if (!client.isActive) return deny(401, 'DISABLED_KEY', client, prefix);

    const limit = Math.max(1, client.rateLimitPerMin);
    const rec = await this.storage.increment(`integration:rate:${client.id}`, MINUTE_MS, limit, MINUTE_MS, 'integration');
    if (rec.isBlocked || rec.totalHits > limit) {
      await this.audit.record({ ...base, clientId: client.id, keyPrefix: client.keyPrefix, outcome: 429, reason: 'RATE_LIMITED' });
      this.tooMany(res, rec.timeToBlockExpire || rec.timeToExpire);
    }

    const granted = Array.isArray(client.scopes) ? (client.scopes as unknown[]).filter((s): s is string => typeof s === 'string') : [];
    if (!required.every((s) => granted.includes(s))) return deny(403, 'MISSING_SCOPE', client, prefix);

    await this.audit.record({ ...base, clientId: client.id, keyPrefix: client.keyPrefix, outcome: 0 });
    if (!client.lastUsedAt || Date.now() - client.lastUsedAt.getTime() > LAST_USED_REFRESH_MS) {
      void this.prisma.integrationClient.update({ where: { id: client.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
    }
    const principal: IntegrationPrincipal = { id: client.id, name: client.name, scopes: granted, keyPrefix: client.keyPrefix, webhookUrl: client.webhookUrl };
    req.integrationClient = principal;
    return true;
  }

  private tooMany(res: { header?: (k: string, v: string) => unknown }, retry: number): never {
    const seconds = Math.max(1, retry || 60);
    res?.header?.('Retry-After', String(seconds));
    throw new HttpException({ statusCode: HttpStatus.TOO_MANY_REQUESTS, code: 'RATE_LIMITED', message: 'Too many requests', retryAfter: seconds }, HttpStatus.TOO_MANY_REQUESTS);
  }
}
