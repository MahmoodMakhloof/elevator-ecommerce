import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CronLockService } from '../common/cron-lock.service';
import { CabinAssignmentService } from './cabin-assignment.service';

/**
 * Moves cabin orders on when a manufacturer never answers.
 *
 * Mirrors the supplier assignment timeout cron: same 5-minute cadence, same
 * distributed lock, same per-row transaction discipline inside the service. A
 * manufacturer who simply ignores an offer must not be able to hold a funded
 * order hostage.
 */
@Injectable()
export class CabinAssignmentCronService {
  private readonly logger = new Logger(CabinAssignmentCronService.name);

  constructor(
    private readonly assignment: CabinAssignmentService,
    private readonly cronLock: CronLockService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES, { name: 'check-cabin-assignment-timeouts' })
  async handleTimeouts() {
    return this.cronLock.withLock('handleCabinAssignmentTimeouts', 4 * 60_000, async () => {
      const handled = await this.assignment.handleTimeouts();
      if (handled > 0) {
        this.logger.log(`Advanced ${handled} cabin order(s) past an unanswered offer`);
      }
      return handled;
    });
  }
}
