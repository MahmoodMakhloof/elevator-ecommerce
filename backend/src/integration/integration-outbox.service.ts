import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { IntegrationEventType } from './integration-scopes';

type Db = Prisma.TransactionClient | PrismaService;

/** Event envelope version: bumped on a breaking change to `data` (docs/INTEGRATION_API.md). */
export const EVENT_VERSION = 1;

export interface IntegrationEnvelope {
  id: string;
  type: IntegrationEventType;
  version: number;
  occurredAt: string;
  tenantId: string;
  subject: { type: 'rfq'; id: string; externalRef: string };
  data: Record<string, unknown>;
}

/**
 * The write side of the transactional outbox. Callers pass THEIR transaction
 * client, so the event row commits (or rolls back) with the domain change that
 * caused it; delivery is the worker's job. Events exist only for requests an
 * integration client opened, and only when that client is active and has a webhook.
 */
@Injectable()
export class IntegrationOutboxService {
  constructor(private readonly prisma: PrismaService) {}

  /** Queues `type` for the client that opened `requestId`. Returns false when nothing is subscribed. */
  async enqueueForRequest(db: Db, requestId: string, type: IntegrationEventType, data: Record<string, unknown>, now = new Date()): Promise<boolean> {
    const origin = await db.integrationRfqOrigin.findUnique({
      where: { partRequestId: requestId },
      select: { externalRef: true, externalTenantId: true, client: { select: { id: true, isActive: true, webhookUrl: true } } },
    });
    if (!origin || !origin.client.isActive || !origin.client.webhookUrl) return false;
    const envelope: IntegrationEnvelope = {
      id: randomUUID(),
      type,
      version: EVENT_VERSION,
      occurredAt: now.toISOString(),
      tenantId: origin.externalTenantId,
      subject: { type: 'rfq', id: requestId, externalRef: origin.externalRef },
      data,
    };
    await db.integrationOutbox.create({
      data: {
        clientId: origin.client.id,
        eventId: envelope.id,
        eventType: type,
        subjectType: 'rfq',
        subjectId: requestId,
        payload: envelope as unknown as Prisma.InputJsonValue,
        nextAttemptAt: now,
      },
    });
    return true;
  }
}
