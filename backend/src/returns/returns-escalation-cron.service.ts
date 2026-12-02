import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { CronLockService } from "../common/cron-lock.service";
import { PrismaService } from "../prisma/prisma.service";
import { readRegistryNumber } from "../settings/settings-reader";
import { ReturnsService } from "./returns.service";

/** Returns suppliers leave in REQUESTED longer than this many days are escalated to admins (admin setting, default 3). */
export const RETURN_ESCALATION_DAYS_KEY = "returns.escalationDays";

@Injectable()
export class ReturnsEscalationCronService {
  private readonly logger = new Logger(ReturnsEscalationCronService.name);

  constructor(
    private readonly returnsService: ReturnsService,
    private readonly cronLock: CronLockService,
    private readonly prisma: PrismaService
  ) {}

  /** Daily at 09:30 Cairo time. */
  @Cron("30 9 * * *", {
    name: "escalate-stuck-returns",
    timeZone: "Africa/Cairo",
  })
  async escalateStuckReturns() {
    return this.cronLock.withLock("escalateStuckReturns", 10 * 60_000, async () => {
      try {
        const days = await readRegistryNumber(this.prisma, RETURN_ESCALATION_DAYS_KEY);
        const escalated = await this.returnsService.escalateStuckReturns(days);
        if (escalated > 0) {
          this.logger.warn(`Escalated ${escalated} return(s) stuck in REQUESTED > ${days} days`);
        }
        return escalated;
      } catch (error) {
        this.logger.error(`Return escalation sweep failed: ${(error as Error).message}`);
        return 0;
      }
    });
  }
}
