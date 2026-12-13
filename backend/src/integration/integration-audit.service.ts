import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntry {
  clientId: string | null;
  keyPrefix: string | null;
  method: string;
  path: string;
  /** 0 = let through; otherwise the HTTP status the guard answered. */
  outcome: number;
  reason?: string;
  ip?: string | null;
}

/** Append-only: this service only ever inserts (and prunes rows past retention in the worker). */
@Injectable()
export class IntegrationAuditService {
  private readonly logger = new Logger(IntegrationAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.integrationAuditLog.create({
        data: {
          clientId: entry.clientId,
          keyPrefix: entry.keyPrefix,
          method: entry.method.slice(0, 8),
          path: entry.path.slice(0, 200),
          outcome: entry.outcome,
          reason: entry.reason?.slice(0, 60) ?? null,
          ip: entry.ip ? String(entry.ip).slice(0, 45) : null,
        },
      });
    } catch (err) {
      // An audit hiccup must not take the API down, but it is loud.
      this.logger.error(`Could not write the integration audit row: ${(err as Error).message}`);
    }
  }
}
