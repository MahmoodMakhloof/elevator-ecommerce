import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { generateApiKey, deriveWebhookSecret } from './integration-keys';
import { CreateIntegrationClientDto, DeliveriesQueryDto, UpdateIntegrationClientDto } from './dto/integration.dto';
import { webhookUrlProblem } from './webhook-url';

type Actor = { id: string; email?: string | null };

/** What an admin list shows: never the hash, never the secret. */
const PUBLIC_SELECT = {
  id: true,
  name: true,
  keyPrefix: true,
  scopes: true,
  isActive: true,
  webhookUrl: true,
  webhookSecretVersion: true,
  rateLimitPerMin: true,
  lastUsedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.IntegrationClientSelect;

/** Super-admin management of integration clients, deliveries and the audit trail. */
@Injectable()
export class IntegrationClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogsService,
  ) {}

  private checkWebhook(url: string | undefined | null): string | null {
    if (!url) return null;
    const problem = webhookUrlProblem(url);
    if (problem) throw new BadRequestException({ statusCode: 400, code: 'BAD_WEBHOOK_URL', message: problem });
    return url;
  }

  private async log(actor: Actor, clientId: string, action: string, description: string, metadata: Record<string, unknown> = {}) {
    await this.activity
      .create({ userId: actor.id, type: 'SYSTEM_EVENT', entityType: 'integration_client', entityId: clientId, action, description, metadata })
      .catch(() => undefined);
  }

  async list() {
    const clients = await this.prisma.integrationClient.findMany({ orderBy: { createdAt: 'desc' }, select: PUBLIC_SELECT });
    const ids = clients.map((c) => c.id);
    const [pending, dead, links] = await Promise.all([
      this.prisma.integrationOutbox.groupBy({ by: ['clientId'], where: { clientId: { in: ids }, status: 'PENDING' }, _count: { _all: true } }),
      this.prisma.integrationOutbox.groupBy({ by: ['clientId'], where: { clientId: { in: ids }, status: 'DEAD' }, _count: { _all: true } }),
      this.prisma.externalAccountLink.groupBy({ by: ['clientId'], where: { clientId: { in: ids }, revokedAt: null }, _count: { _all: true } }),
    ]);
    const n = (rows: { clientId: string; _count: { _all: number } }[], id: string) => rows.find((r) => r.clientId === id)?._count._all ?? 0;
    return clients.map((c) => ({ ...c, pendingEvents: n(pending, c.id), deadEvents: n(dead, c.id), activeLinks: n(links, c.id) }));
  }

  /** Creates the client and returns its API key and webhook secret ONCE. */
  async create(dto: CreateIntegrationClientDto, actor: Actor) {
    const webhookUrl = this.checkWebhook(dto.webhookUrl);
    const gen = generateApiKey();
    const client = await this.prisma.integrationClient.create({
      data: {
        name: dto.name.trim(),
        keyPrefix: gen.prefix,
        keyHash: gen.hash,
        scopes: [...new Set(dto.scopes)],
        webhookUrl,
        rateLimitPerMin: dto.rateLimitPerMin ?? 120,
        createdById: actor.id,
      },
      select: PUBLIC_SELECT,
    });
    await this.log(actor, client.id, 'created', `Integration client "${client.name}" created`, { scopes: dto.scopes });
    return { client, apiKey: gen.key, webhookSecret: deriveWebhookSecret(client.id, client.webhookSecretVersion) };
  }

  async update(id: string, dto: UpdateIntegrationClientDto, actor: Actor) {
    const data: Prisma.IntegrationClientUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.scopes !== undefined) data.scopes = [...new Set(dto.scopes)];
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.rateLimitPerMin !== undefined) data.rateLimitPerMin = dto.rateLimitPerMin;
    if (dto.webhookUrl !== undefined) data.webhookUrl = this.checkWebhook(dto.webhookUrl.trim() || null);
    try {
      const client = await this.prisma.integrationClient.update({ where: { id }, data, select: PUBLIC_SELECT });
      await this.log(actor, id, 'updated', `Integration client "${client.name}" updated`, { fields: Object.keys(dto) });
      return client;
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') throw new NotFoundException('Integration client not found');
      throw err;
    }
  }

  /** New API key; the old one stops working immediately. */
  async rotateKey(id: string, actor: Actor) {
    const gen = generateApiKey();
    try {
      const client = await this.prisma.integrationClient.update({ where: { id }, data: { keyPrefix: gen.prefix, keyHash: gen.hash }, select: PUBLIC_SELECT });
      await this.log(actor, id, 'key_rotated', `API key of "${client.name}" rotated`);
      return { client, apiKey: gen.key };
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') throw new NotFoundException('Integration client not found');
      throw err;
    }
  }

  /** New webhook signing secret; events queued before the change are signed with the new one. */
  async rotateWebhookSecret(id: string, actor: Actor) {
    try {
      const client = await this.prisma.integrationClient.update({ where: { id }, data: { webhookSecretVersion: { increment: 1 } }, select: PUBLIC_SELECT });
      await this.log(actor, id, 'webhook_secret_rotated', `Webhook secret of "${client.name}" rotated`);
      return { client, webhookSecret: deriveWebhookSecret(client.id, client.webhookSecretVersion) };
    } catch (err) {
      if ((err as { code?: string }).code === 'P2025') throw new NotFoundException('Integration client not found');
      throw err;
    }
  }

  async deliveries(q: DeliveriesQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.IntegrationOutboxWhereInput = { ...(q.status ? { status: q.status } : {}), ...(q.clientId ? { clientId: q.clientId } : {}) };
    const [items, total, counts] = await Promise.all([
      this.prisma.integrationOutbox.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, clientId: true, eventId: true, eventType: true, subjectId: true, status: true, attempts: true,
          nextAttemptAt: true, lastError: true, lastStatusCode: true, deliveredAt: true, createdAt: true,
          client: { select: { name: true } },
        },
      }),
      this.prisma.integrationOutbox.count({ where }),
      this.prisma.integrationOutbox.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    return {
      items: items.map(({ client, ...r }) => ({ ...r, clientName: client.name })),
      total,
      page,
      limit,
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    };
  }

  /** Puts a dead (or stuck) event back in the queue for one more round of attempts. */
  async retryDelivery(id: string, actor: Actor, now = new Date()) {
    const res = await this.prisma.integrationOutbox.updateMany({
      where: { id, status: { in: ['DEAD', 'PENDING'] } },
      data: { status: 'PENDING', attempts: 0, nextAttemptAt: now, lastError: null },
    });
    if (res.count !== 1) throw new NotFoundException('Delivery not found or already delivered');
    await this.log(actor, id, 'delivery_retried', 'Integration delivery re-queued by an admin');
    return { id, status: 'PENDING' as const };
  }

  async auditLog(q: { clientId?: string; page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = Math.min(q.limit ?? 50, 200);
    const where: Prisma.IntegrationAuditLogWhereInput = q.clientId ? { clientId: q.clientId } : {};
    const [items, total] = await Promise.all([
      this.prisma.integrationAuditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.integrationAuditLog.count({ where }),
    ]);
    return { items, total, page, limit };
  }
}
