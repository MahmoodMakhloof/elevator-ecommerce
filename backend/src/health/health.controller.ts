import { Controller, Get } from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";

@ApiTags("health")
@Controller()
export class HealthController {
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

  @Get("api/v1/health")
  @ApiOperation({ summary: "API v1 health check" })
  apiHealthCheck() {
    return {
      status: "ok",
      version: "1.0",
      timestamp: new Date().toISOString(),
    };
  }
}
