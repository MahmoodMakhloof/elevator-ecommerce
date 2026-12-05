import { Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { MailService } from "../common/mail/mail.service";
import { RedisProbe } from "./redis-probe";
import { RedisHealthRegistry } from "../common/redis-link";
import { StorageService } from "../storage/storage.service";

/**
 * Readiness = "can this instance serve real traffic right now?".
 *
 *  - database: mandatory. A bounded `SELECT 1`; failure => `unavailable`
 *    (HTTP 503), which is what the deploy gate and container probes act on.
 *  - redis: optional by default. The app degrades gracefully without it
 *    (in-memory throttling, unguarded cron), so failure => `degraded`.
 *    READINESS_REDIS_REQUIRED=true makes it mandatory (multi-instance
 *    deployments, where per-instance throttling is not acceptable).
 *  - storage: mandatory by default (READINESS_STORAGE_REQUIRED=false makes it
 *    optional). Local disk writable / S3-R2 buckets reachable with the
 *    configured credentials (StorageService.probe, no object is written).
 *  - email: configuration presence only (SMTP_HOST) => `degraded`.
 *  - cabinCatalog: business readiness. Without at least one active standard
 *    option group that has an active option, no cabin can be quoted or
 *    ordered, which the deploy used to report only as a log line. Surfaced as
 *    `degraded`, never 503: the rest of the marketplace still works.
 *
 * The public endpoint returns the status word only. Per-check detail is for
 * admins and still never contains connection strings, hosts or raw driver
 * errors (those can embed internal addresses) — just fixed descriptions.
 */

export type CheckState = "ok" | "failed" | "skipped";
export type ReadinessStatus = "ok" | "degraded" | "unavailable";

export interface CheckResult {
  state: CheckState;
  /** A failed required check makes the instance unavailable (503). */
  required: boolean;
  latencyMs?: number;
  /** Fixed, operator-facing text. Never a raw error message. */
  detail?: string;
}

export interface ReadinessReport {
  status: ReadinessStatus;
  checkedAt: string;
  checks: Record<string, CheckResult>;
}

export const DEFAULT_CHECK_TIMEOUT_MS = 2000;
/** Coalesce probes: an anonymous caller must not be able to drive DB load. */
export const DEFAULT_CACHE_TTL_MS = 5000;

export class CheckTimeoutError extends Error {
  constructor() {
    super("timeout");
  }
}

/** Resolve with `fn()` or reject with CheckTimeoutError after `ms`. */
export async function withTimeout<T>(fn: () => Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new CheckTimeoutError()), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Overall status from individual checks. Pure, so it is tested directly. */
export function summarize(checks: Record<string, CheckResult>): ReadinessStatus {
  const failed = Object.values(checks).filter((c) => c.state === "failed");
  if (failed.some((c) => c.required)) return "unavailable";
  if (failed.length > 0) return "degraded";
  return "ok";
}

export function isRedisRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return /^(1|true|yes)$/i.test((env.READINESS_REDIS_REQUIRED ?? "").trim());
}

/** Storage is mandatory unless READINESS_STORAGE_REQUIRED=false (then a failure only degrades). */
export function isStorageRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return !/^(0|false|no)$/i.test((env.READINESS_STORAGE_REQUIRED ?? "").trim());
}

@Injectable()
export class ReadinessService {
  timeoutMs = DEFAULT_CHECK_TIMEOUT_MS;
  cacheTtlMs = DEFAULT_CACHE_TTL_MS;

  private cached?: { at: number; report: ReadinessReport };
  private inflight?: Promise<ReadinessReport>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly redis: RedisProbe,
    // The rate limiter's and cron lock's own Redis connections (global
    // CronLockModule). Absent in narrow test modules.
    @Optional() private readonly redisLinks?: RedisHealthRegistry,
    // Global StorageModule; absent in narrow test modules (check skipped).
    @Optional() private readonly storage?: StorageService,
  ) {}

  /** Cached + coalesced: concurrent/rapid callers share one evaluation. */
  async report(now: () => number = Date.now): Promise<ReadinessReport> {
    if (this.cached && now() - this.cached.at < this.cacheTtlMs) {
      return this.cached.report;
    }
    if (!this.inflight) {
      this.inflight = this.evaluate()
        .then((report) => {
          this.cached = { at: now(), report };
          return report;
        })
        .finally(() => {
          this.inflight = undefined;
        });
    }
    return this.inflight;
  }

  async evaluate(): Promise<ReadinessReport> {
    const [database, redis, cabinCatalog, storage] = await Promise.all([
      this.timed(true, "database query failed or timed out", async () => {
        await this.prisma.$queryRaw`SELECT 1`;
      }),
      this.checkRedis(),
      this.checkCabinCatalog(),
      this.checkStorage(),
    ]);
    const emailOk = this.mail.isConfigured;
    const checks: Record<string, CheckResult> = {
      database,
      redis,
      email: emailOk
        ? { state: "ok", required: false }
        : {
            state: "failed",
            required: false,
            // Without this, password reset, invoice delivery and order
            // notifications all no-op with no visible error anywhere.
            detail:
              "SMTP_HOST is not set — password-reset links, invoices and order notifications are not being delivered",
          },
      cabinCatalog,
      redisLinks: this.checkRedisLinks(),
      storage,
    };
    return { status: summarize(checks), checkedAt: new Date().toISOString(), checks };
  }

  /** File storage (local disk or S3/R2): uploads, receipts, verification documents. */
  private async checkStorage(): Promise<CheckResult> {
    const required = isStorageRequired();
    if (!this.storage) return { state: "skipped", required };
    return this.timed(
      required,
      `file storage (${this.storage.driver}) not writable/reachable or credentials refused`,
      () => this.storage!.probe(),
    );
  }

  private async checkRedis(): Promise<CheckResult> {
    const required = isRedisRequired();
    if (!this.redis.enabled) {
      return { state: "skipped", required, detail: "Redis disabled (THROTTLE_STORAGE=memory)" };
    }
    return this.timed(required, "redis ping failed or timed out", () => this.redis.ping());
  }

  /**
   * The probe above opens its own connection; this reports whether the
   * connections the app actually uses (rate limiter, cron locks) are up.
   * Down means per-process rate limits and degraded cron locking.
   */
  private checkRedisLinks(): CheckResult {
    const links = this.redisLinks?.snapshot() ?? {};
    // `disabled` (THROTTLE_STORAGE=memory) is a deliberate choice, not an outage.
    const down = Object.entries(links).filter(([, s]) => s.state !== "ready" && s.state !== "disabled");
    if (Object.keys(links).length === 0) return { state: "skipped", required: false };
    if (down.length === 0) return { state: "ok", required: false };
    return {
      state: "failed",
      required: false,
      detail: `Redis unavailable for ${down.map(([n]) => n).join(", ")} — rate limiting is per-process and cron locking is degraded until it reconnects`,
    };
  }

  private async checkCabinCatalog(): Promise<CheckResult> {
    let count = 0;
    const result = await this.timed(false, "cabin catalog query failed or timed out", async () => {
      count = await this.prisma.cabinOptionGroup.count({
        where: { isActive: true, options: { some: { isActive: true } } },
      });
    });
    if (result.state === "ok" && count === 0) {
      return {
        ...result,
        state: "failed",
        detail:
          "No active standard cabin option groups with options — cabin quoting/ordering is down. Run the standard cabin catalog seed.",
      };
    }
    return result;
  }

  private async timed(
    required: boolean,
    failureDetail: string,
    fn: () => Promise<unknown>,
  ): Promise<CheckResult> {
    const started = Date.now();
    try {
      await withTimeout(fn, this.timeoutMs);
      return { state: "ok", required, latencyMs: Date.now() - started };
    } catch (err) {
      return {
        state: "failed",
        required,
        latencyMs: Date.now() - started,
        detail: err instanceof CheckTimeoutError ? `${failureDetail} (timeout ${this.timeoutMs}ms)` : failureDetail,
      };
    }
  }
}
