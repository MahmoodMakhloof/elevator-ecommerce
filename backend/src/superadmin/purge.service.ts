import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PurgeMode, PurgeTargetKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { removeStoredFiles } from './footprint/files';
import { Blocker, PurgeCounts, PurgeTarget, PurgeTx, userLabel } from './purge.types';
import { TraderPurgeTarget } from './targets/trader-purge.target';
import { UserPurgeTarget } from './targets/user-purge.target';
import { OrderPurgeTarget } from './targets/order-purge.target';

export interface PurgePreview {
  kind: PurgeTargetKind;
  id: string;
  mode: PurgeMode;
  targetLabel: string;
  counts: PurgeCounts;
  blockers: Blocker[];
  requiresForce: boolean;
}

export interface PurgeResult {
  auditId: string;
  targetLabel: string;
  counts: PurgeCounts;
  forced: boolean;
  archiveAvailable: boolean;
}

export interface PurgeTargetOption {
  id: string;
  label: string;
  detail: string;
  tag: string;
  inactive: boolean;
}

export interface Performer {
  id: string;
  email: string;
}

/**
 * Orchestrates destructive superadmin operations. Deliberately knows nothing
 * about traders, users or orders: each target implements the cascade for its
 * own subtree, so adding one later is a new file rather than a change here.
 */
@Injectable()
export class PurgeService {
  private readonly logger = new Logger(PurgeService.name);
  private readonly targets: Map<PurgeTargetKind, PurgeTarget<any>>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    traderTarget: TraderPurgeTarget,
    userTarget: UserPurgeTarget,
    orderTarget: OrderPurgeTarget,
  ) {
    this.targets = new Map<PurgeTargetKind, PurgeTarget<any>>([
      [PurgeTargetKind.TRADER, traderTarget],
      [PurgeTargetKind.USER, userTarget],
      [PurgeTargetKind.ORDER, orderTarget],
    ]);
  }

  private targetFor(kind: PurgeTargetKind): PurgeTarget<any> {
    const target = this.targets.get(kind);
    if (!target) {
      throw new BadRequestException(`Purging ${kind} is not supported yet`);
    }
    return target;
  }

  async preview(kind: PurgeTargetKind, id: string, mode: PurgeMode): Promise<PurgePreview> {
    const target = this.targetFor(kind);
    const tx = this.prisma as unknown as PurgeTx;

    const scope = await this.collectOrThrow(target, tx, kind, id);
    const blockers = await target.blockers(tx, scope);

    return {
      kind,
      id,
      mode,
      targetLabel: await target.label(tx, id),
      counts: target.counts(scope),
      blockers,
      requiresForce: blockers.some((b) => b.severity === 'BLOCK'),
    };
  }

  async execute(
    kind: PurgeTargetKind,
    id: string,
    mode: PurgeMode,
    confirmationText: string,
    force: boolean,
    performer: Performer,
  ): Promise<PurgeResult> {
    const target = this.targetFor(kind);

    const { files, ...result } = await this.prisma.$transaction(
      async (tx) => {
        const scope = await this.collectOrThrow(target, tx, kind, id);
        const targetLabel = await target.label(tx, id);

        // Checked here rather than in the DTO: the label is only knowable from
        // the database, and a UI-side confirmation protects nobody who can
        // reach the endpoint directly.
        if (confirmationText !== targetLabel) {
          throw new BadRequestException(
            'Confirmation text does not match the target. Nothing was deleted.',
          );
        }

        const blockers = await target.blockers(tx, scope);
        const blocking = blockers.filter((b) => b.severity === 'BLOCK');
        if (blocking.length > 0 && !force) {
          throw new ConflictException({
            message: 'Unsafe conditions block this purge. Resolve them or retry with force.',
            blockers: blocking,
          });
        }

        // Serialised BEFORE deletion, in the same transaction, so the archive
        // cannot survive a purge that rolled back or vice versa.
        const snapshot =
          mode === PurgeMode.PURGE ? await target.snapshot(tx, scope) : undefined;

        const counts =
          mode === PurgeMode.PURGE
            ? await target.purge(tx, scope)
            : await target.anonymize(tx, scope);

        const audit = await tx.purgeAudit.create({
          data: {
            performedById: performer.id,
            performedByEmail: performer.email,
            targetKind: kind,
            targetId: id,
            targetLabel,
            mode,
            forced: blocking.length > 0,
            blockers: blockers as unknown as Prisma.InputJsonValue,
            counts: counts as Prisma.InputJsonValue,
            snapshot: snapshot ? (JSON.parse(JSON.stringify(snapshot)) as Prisma.InputJsonValue) : Prisma.DbNull,
          },
          select: { id: true },
        });

        return {
          auditId: audit.id,
          targetLabel,
          counts,
          forced: blocking.length > 0,
          archiveAvailable: snapshot !== undefined,
          files: mode === PurgeMode.PURGE ? target.files?.(scope) ?? [] : [],
        };
      },
      // A trader with a long history touches dozens of tables; the 5s
      // interactive default is not enough.
      { timeout: 120_000, maxWait: 20_000 },
    );
    // After the commit: a deleted object cannot be rolled back.
    await removeStoredFiles(this.storage, files, this.logger);
    return result;
  }

  async listAudits(limit: number, kind?: PurgeTargetKind) {
    return this.prisma.purgeAudit.findMany({
      where: kind ? { targetKind: kind } : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        performedByEmail: true,
        targetKind: true,
        targetId: true,
        targetLabel: true,
        mode: true,
        forced: true,
        counts: true,
        createdAt: true,
      },
    });
  }

  /**
   * Lets the operator pick a target by name, email, phone or order number
   * instead of pasting a UUID. The ids returned are exactly the ones
   * preview/execute expect for that kind (trader PROFILE id for TRADER).
   */
  async searchTargets(kind: PurgeTargetKind, query: string, limit: number): Promise<PurgeTargetOption[]> {
    const q = query.trim();
    if (kind === PurgeTargetKind.TRADER) {
      const traders = await this.prisma.traderProfile.findMany({
        where: q
          ? {
              OR: [
                { id: q },
                { companyName: { contains: q } },
                { phone: { contains: q } },
                { user: { email: { contains: q } } },
                { user: { name: { contains: q } } },
              ],
            }
          : undefined,
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          companyName: true,
          isActive: true,
          user: { select: { email: true, role: true } },
        },
      });
      return traders.map((t) => ({
        id: t.id,
        label: t.companyName,
        detail: t.user.email,
        tag: t.user.role,
        inactive: !t.isActive,
      }));
    }

    if (kind === PurgeTargetKind.USER) {
      const users = await this.prisma.user.findMany({
        where: {
          // Trader logins are purged through kind=TRADER; the USER target
          // refuses them, so offering them here would only lead to an error.
          traderProfile: { is: null },
          ...(q
            ? {
                OR: [
                  { id: q },
                  { email: { contains: q } },
                  { name: { contains: q } },
                  { phone: { contains: q } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: { id: true, email: true, loginPhone: true, name: true, role: true, isActive: true, anonymizedAt: true },
      });
      return users.map((u) => ({
        id: u.id,
        label: userLabel(u),
        detail: u.name,
        tag: u.role,
        inactive: !u.isActive,
      }));
    }

    const orders = await this.prisma.order.findMany({
      where: q
        ? {
            OR: [
              { id: q },
              { orderNumber: { contains: q } },
              { user: { email: { contains: q } } },
              { user: { name: { contains: q } } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        total: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    });
    return orders.map((o) => ({
      id: o.id,
      label: o.orderNumber,
      detail: `${o.user.name} — ${o.user.email} — ${Number(o.total).toLocaleString('en-US')} EGP`,
      tag: o.status,
      inactive: false,
    }));
  }

  async archive(auditId: string) {
    const audit = await this.prisma.purgeAudit.findUnique({ where: { id: auditId } });
    if (!audit) {
      throw new NotFoundException('Purge audit not found');
    }
    if (audit.snapshot === null) {
      throw new NotFoundException('This purge stored no archive (ANONYMIZE deletes nothing)');
    }
    return audit;
  }

  private async collectOrThrow(
    target: PurgeTarget<any>,
    tx: PurgeTx,
    kind: PurgeTargetKind,
    id: string,
  ) {
    try {
      return await target.collect(tx, id);
    } catch (error: any) {
      // findUniqueOrThrow inside a target's collect()
      if (error?.code === 'P2025') {
        throw new NotFoundException(`No ${kind} found with id ${id}`);
      }
      throw error;
    }
  }
}
