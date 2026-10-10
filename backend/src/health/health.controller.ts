import { Controller, Get, HttpStatus, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { ReadinessService } from "./readiness.service";

@ApiTags("health")
@Controller()
export class HealthController {
  constructor(private readonly readinessService: ReadinessService) {}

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

  /**
   * Readiness: bounded DB `SELECT 1` (mandatory), Redis ping (optional unless
   * READINESS_REDIS_REQUIRED=true), SMTP configuration and the standard cabin
   * catalog (both degrade only). See ReadinessService.
   *
   * Public answer is the status word only — ok / degraded / unavailable — so
   * a monitor or the deploy gate can act on it without the world learning
   * which dependency is missing. `unavailable` (a mandatory dependency is
   * down) answers 503 so probes and load balancers treat it as not ready.
   * nginx additionally restricts this path to internal addresses.
   */
  @Public()
  @Get("health/readiness")
  @ApiOperation({
    summary: "Readiness probe — ok/degraded/unavailable (503); details are admin-only",
  })
  async readiness(@Res({ passthrough: true }) res?: Response) {
    const report = await this.readinessService.report();
    if (report.status === "unavailable") res?.status(HttpStatus.SERVICE_UNAVAILABLE);
    return { status: report.status };
  }

  @Get("health/readiness/details")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Readiness detail — which dependency is down/unconfigured (Admin only)",
  })
  async readinessDetails() {
    // Always freshly evaluated for an admin; still fixed texts only, never
    // connection strings or raw driver errors.
    const report = await this.readinessService.evaluate();
    return {
      status: report.status,
      timestamp: report.checkedAt,
      checks: report.checks,
    };
  }
}
