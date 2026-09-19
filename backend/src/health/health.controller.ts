import { Controller, Get } from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { MailService } from "../common/mail/mail.service";

@ApiTags("health")
@Controller()
export class HealthController {
  constructor(private readonly mail: MailService) {}

  @Public()
  @Get("health")
  @ApiOperation({ summary: "Health check endpoint" })
  healthCheck() {
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || "development",
    };
  }

  @Public()
  @Get("api/v1/health")
  @ApiOperation({ summary: "API v1 health check" })
  apiHealthCheck() {
    return {
      status: "ok",
      version: "1.0",
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Deeper than /health: reports whether the things the app silently depends
   * on are actually wired. Public, like the other probes, and deliberately
   * value-free — it says WHICH check failed and which variable to set, never
   * the configured values.
   */
  @Public()
  @Get("health/readiness")
  @ApiOperation({
    summary: "Readiness probe — flags dependencies that are unconfigured",
  })
  readiness() {
    const emailOk = this.mail.isConfigured;

    const checks = {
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

    const status = Object.values(checks).every((c) => c.ok) ? "ok" : "degraded";

    return {
      status,
      timestamp: new Date().toISOString(),
      checks,
    };
  }
}
