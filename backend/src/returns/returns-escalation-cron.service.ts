import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { CronLockService } from "../common/cron-lock.service";
import { ReturnsService } from "./returns.service";

/** Returns suppliers leave in REQUESTED longer than this are escalated to admins. */
export const RETURN_ESCALATION_DAYS = 3;

@Injectable()
export class ReturnsEscalationCronService {
  private readonly logger = new Logger(ReturnsEscalationCronService.name);

  constructor(
    private readonly returnsService: ReturnsService,
    private readonly cronLock: CronLockService
  ) {}

  /** Daily at 09:30 Cairo time. */
  @Cron("30 9 * * *", {
    name: "escalate-stuck-returns",
    timeZone: "Africa/Cairo",
  })
  async escalateStuckReturns() {
    return this.cronLock.withLock("escalateStuckReturns", 10 * 60_000, async () => {
      try {
        const escalated = await this.returnsService.escalateStuckReturns(RETURN_ESCALATION_DAYS);
        if (escalated > 0) {
          this.logger.warn(`Escalated ${escalated} return(s) stuck in REQUESTED > ${RETURN_ESCALATION_DAYS} days`);
        }
        return escalated;
      } catch (error) {
        this.logger.error(`Return escalation sweep failed: ${(error as Error).message}`);
        return 0;
      }
    });
  }
}
