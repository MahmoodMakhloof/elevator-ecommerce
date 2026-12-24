import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { Prisma, PurgeMode, PurgeTargetKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { removeStoredFiles } from './footprint/files';
import { applyRecount, footprintCounts, purgeFootprint, recountSize, snapshotFootprint } from './footprint/footprint';
import { findLeftovers } from './footprint/leftovers';
import type { Performer } from './purge.service';
import { PurgeCounts, PurgeTx } from './purge.types';

export interface LeftoversPreview {
  /** Rows that would go, by the line they are shown under. */
  counts: PurgeCounts;
  total: number;
  /** Averages and counters of remaining accounts that would be worked out again. */
  recounted: number;
  /** Accounts closed with their identity hidden: their records stay on purpose, and in the statistics. */
  anonymized: { users: number; traders: number };
}

export interface LeftoversResult {
  /** Null when there was nothing to clean. */
  auditId: string | null;
  counts: PurgeCounts;
  total: number;
  recounted: number;
}

const LABEL = 'بقايا الحسابات المحذوفة';

/**
 * Cleans what permanent deletes made before 2026-12-24 left in the statistics
 * (owner request): the rows, events, notices and files of accounts that no
 * longer exist. Same rules as a purge: superadmin only, counted first,
 * archived and audited in the transaction that deletes.
 */
@Injectable()
export class LeftoversService {
  private readonly logger = new Logger(LeftoversService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async preview(): Promise<LeftoversPreview> {
    const found = await findLeftovers(this.prisma as unknown as PurgeTx);
    const counts = footprintCounts(found);
    return {
      counts,
      total: sum(counts),
      recounted: recountSize(found.recount),
      anonymized: {
        users: await this.prisma.user.count({ where: { anonymizedAt: { not: null }, traderProfile: { is: null } } }),
        traders: await this.prisma.user.count({ where: { anonymizedAt: { not: null }, traderProfile: { isNot: null } } }),
      },
    };
  }

  async clean(seen: number, performer: Performer): Promise<LeftoversResult> {
    const { files, ...result } = await this.prisma.$transaction(
      async (tx) => {
        const found = await findLeftovers(tx);
        const counts = footprintCounts(found);
        const total = sum(counts);
        const recounted = recountSize(found.recount);
        if (total === 0 && recounted === 0) return { auditId: null, counts, total, recounted, files: [] };
        // A test phone still open adds a few events between the two; an account deleted meanwhile adds many.
        if (total > seen + Math.max(50, seen * 0.2)) {
          throw new ConflictException({ message: 'There is more to delete than you reviewed. Check the list again.', code: 'LEFTOVERS_CHANGED', counts, total });
        }

        const snapshot = await snapshotFootprint(tx, found);
        await purgeFootprint(tx, found);
        await applyRecount(tx, found.recount);
        const audit = await tx.purgeAudit.create({
          data: {
            performedById: performer.id,
            performedByEmail: performer.email,
            targetKind: PurgeTargetKind.LEFTOVERS,
            targetId: 'leftovers',
            targetLabel: LABEL,
            mode: PurgeMode.PURGE,
            forced: false,
            blockers: [],
            counts: counts as Prisma.InputJsonValue,
            snapshot: JSON.parse(JSON.stringify({ ...snapshot, recounted: found.recount })) as Prisma.InputJsonValue,
          },
          select: { id: true },
        });
        return { auditId: audit.id, counts, total, recounted, files: found.files };
      },
      { timeout: 120_000, maxWait: 20_000 },
    );
    await removeStoredFiles(this.storage, files, this.logger);
    if (result.auditId) this.logger.log(`Leftovers of deleted accounts cleaned by ${performer.email}: ${JSON.stringify(result.counts)}`);
    return result;
  }
}

const sum = (counts: PurgeCounts): number => Object.values(counts).reduce((n, v) => n + v, 0);
