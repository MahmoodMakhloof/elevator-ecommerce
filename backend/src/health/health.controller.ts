import { Controller, Get, Optional, UseGuards } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { MailService } from "../common/mail/mail.service";
import { RedisHealthRegistry } from "../common/redis-link";

@ApiTags("health")
@Controller()
export class HealthController {
  constructor(
    private readonly mail: MailService,
    // Optional: provided by the global CronLockModule in the real app.
    @Optional() private readonly redis?: RedisHealthRegistry,
  ) {}

  @Public()
  @Get("health")
  @ApiOperation({ summary: "Health check endpoint" })
  healthCheck() {
    // Liveness only. Uptime and NODE_ENV are reconnaissance for an attacker
    // (restart timing, whether debug paths are on) and no probe needs them.
    return { status: "ok" };
  }

  @Public()
  @Get("api/v1/health")
  @ApiOperation({ summary: "API v1 health check" })
  apiHealthCheck() {
    return { status: "ok", version: "1.0" };
  }

  private redisCheck() {
    const links = this.redis?.snapshot() ?? {};
    // `disabled` (THROTTLE_STORAGE=memory) is a deliberate choice, not an outage.
    const down = Object.entries(links).filter(([, s]) => s.state !== "ready" && s.state !== "disabled");
    if (down.length === 0) return { ok: true, links };
    return {
      ok: false,
      links,
      // Rate limits are per-process meanwhile; cron jobs run unguarded
      // (single instance) or are skipped (MULTI_INSTANCE=true).
      detail: `Redis unavailable for ${down.map(([n]) => n).join(", ")} — rate limiting is per-process and cron locking is degraded until it reconnects`,
    };
  }

  private checks() {
    const emailOk = this.mail.isConfigured;
    return {
      redis: this.redisCheck(),
      email: {
        ok: emailOk,
        ...(emailOk
          ? {}
          : {
              // Without this, password reset, invoice delivery and order
              // notifications all no-op with no visible error anywhere.
              detail:
                "SMTP_HOST is not set — password-reset links, invoices and order notifications are not being delivered",
            }),
      },
    };
  }

  /**
   * Deeper than /health: whether the things the app silently depends on are
   * actually wired. The public answer is only ok/degraded so a monitor can
   * alert on it without telling the world which config is missing; the
   * per-check detail is admin-only at /health/readiness/details.
   */
  @Public()
  @Get("health/readiness")
  @ApiOperation({
    summary: "Readiness probe — ok/degraded (details are admin-only)",
  })
  readiness() {
    const checks = this.checks();
    return {
      status: Object.values(checks).every((c) => c.ok) ? "ok" : "degraded",
    };
  }

  @Get("health/readiness/details")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Readiness detail — which dependency is unconfigured (Admin only)",
  })
  readinessDetails() {
    const checks = this.checks();
    return {
      status: Object.values(checks).every((c) => c.ok) ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      checks,
    };
  }
}
