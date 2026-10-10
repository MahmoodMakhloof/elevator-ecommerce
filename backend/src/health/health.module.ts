import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { ReadinessService } from "./readiness.service";
import { RedisProbe } from "./redis-probe";

// PrismaService and MailService come from their @Global modules.
@Module({
  controllers: [HealthController],
  providers: [ReadinessService, RedisProbe],
})
export class HealthModule {}
