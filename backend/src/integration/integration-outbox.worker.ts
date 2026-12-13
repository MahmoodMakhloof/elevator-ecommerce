import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { deriveWebhookSecret } from './integration-keys';
import { signWebhook } from './webhook-signature';
import { assertPublicHost } from './webhook-url';

const TICK_MS = 10_000;
const BATCH = 25;
const TIMEOUT_MS = 8_000;
/** Delays before attempt 2, 3, …; after the last one the event is dead-lettered. */
export const BACKOFF_MS = [30_000, 2 * 60_000, 10 * 60_000, 30 * 60_000, 2 * 3_600_000, 6 * 3_600_000, 12 * 3_600_000];
/** Total deliveries tried (1 + backoff steps). */
export const MAX_ATTEMPTS = BACKOFF_MS.length + 1;
/** A claimed row is invisible to other workers for this long (crash recovery). */
const LEASE_MS = 60_000;

/** Delay before the next try after `attempts` failures (1-based), or null when it is dead. */
export function nextDelayMs(attempts: number): number | null {
  return attempts >= MAX_ATTEMPTS ? null : BACKOFF_MS[attempts - 1] ?? BACKOFF_MS[BACKOFF_MS.length - 1];
}

/**
 * Delivers the outbox: a signed POST per event to the client's webhook, with
 * exponential backoff and a dead letter after MAX_ATTEMPTS. At-least-once: the
 * receiver dedupes on X-Montra-Event-Id.
 */
@Injectable()
export class IntegrationOutboxWorker {
  private readonly logger = new Logger(IntegrationOutboxWorker.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
  ) {}

  @Interval('integration-outbox', TICK_MS)
  async tick(): Promise<void> {
    await this.cronLock.withLock('integration-outbox', 2 * 60_000, () => this.deliverDue()).catch((err) => this.logger.error(`outbox tick failed: ${(err as Error).message}`));
  }

  /** One pass: claim due rows, deliver them. Returns how many were attempted. */
  async deliverDue(now = new Date()): Promise<number> {
    const due = await this.prisma.integrationOutbox.findMany({
      where: { status: 'PENDING', nextAttemptAt: { lte: now } },
      orderBy: { nextAttemptAt: 'asc' },
      take: BATCH,
      select: { id: true },
    });
    let attempted = 0;
    for (const { id } of due) {
      // Claim: only one worker moves nextAttemptAt out of the due window.
      const claim = await this.prisma.integrationOutbox.updateMany({
        where: { id, status: 'PENDING', nextAttemptAt: { lte: now } },
        data: { nextAttemptAt: new Date(now.getTime() + LEASE_MS) },
      });
      if (claim.count !== 1) continue;
      attempted++;
      await this.deliver(id, now);
    }
    return attempted;
  }

  async deliver(id: string, now = new Date()): Promise<void> {
    const row = await this.prisma.integrationOutbox.findUnique({ where: { id }, include: { client: true } });
    if (!row || row.status !== 'PENDING') return;
    const attempts = row.attempts + 1;
    const fail = async (error: string, statusCode: number | null) => {
      const delay = nextDelayMs(attempts);
      await this.prisma.integrationOutbox.update({
        where: { id },
        data: {
          attempts,
          lastError: error.slice(0, 500),
          lastStatusCode: statusCode,
          status: delay === null ? 'DEAD' : 'PENDING',
          nextAttemptAt: new Date(now.getTime() + (delay ?? 0)),
        },
      });
      if (delay === null) this.logger.error(`Integration event ${row.eventId} (${row.eventType}) dead-lettered after ${attempts} attempts: ${error}`);
    };

    if (!row.client.isActive || !row.client.webhookUrl) return fail('Client disabled or has no webhook URL', null);
    const body = JSON.stringify(row.payload);
    const timestamp = Math.floor(now.getTime() / 1000);
    try {
      await assertPublicHost(row.client.webhookUrl);
      const res = await fetch(row.client.webhookUrl, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Montra-Webhooks/1',
          'x-montra-event-id': row.eventId,
          'x-montra-event-type': row.eventType,
          'x-montra-timestamp': String(timestamp),
          'x-montra-signature': signWebhook(deriveWebhookSecret(row.clientId, row.client.webhookSecretVersion), timestamp, body),
        },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status >= 200 && res.status < 300) {
        await this.prisma.integrationOutbox.update({
          where: { id },
          data: { status: 'DELIVERED', attempts, deliveredAt: now, lastError: null, lastStatusCode: res.status },
        });
        return;
      }
      await fail(`Receiver answered HTTP ${res.status}`, res.status);
    } catch (err) {
      await fail((err as Error).message || 'Delivery failed', null);
    }
  }
}
