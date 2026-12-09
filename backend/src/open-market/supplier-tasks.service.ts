import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OpenMarketDispatcher } from './open-market.dispatcher';
import { readMarketSettings } from './market-settings';
import { CreateSupplierTaskDto, UpdateSupplierTaskDto } from './supplier-tasks.dto';
import {
  ACTIVE_TASK_STATUSES,
  canSetTaskStatus,
  groupUnmet,
  unmetGroupKey,
  type SupplierTaskStatusValue,
  type UnmetGroup,
  type UnmetRequestRow,
} from './unmet-demand';

const DAY_MS = 86_400_000;
/** Most rows read for one list: enough for any real window, and a hard stop for a runaway query. */
const MAX_ROWS = 5_000;

/**
 * «الطلب اللي ما اتلبّاش» + «مهمة: دوّر على مورّد» (concierge item 4, docs/OPEN_MARKET.md).
 * Admin only (controller). Never deletes: tasks close as NONE / TRADER_ADDED and stay as history.
 */
@Injectable()
export class SupplierTasksService {
  private readonly logger = new Logger(SupplierTasksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: OpenMarketDispatcher,
  ) {}

  /** The unmet requests of the last `market.unmetWindowDays` days, grouped, each with its newest task. */
  async unmet(countryCode?: string, now = new Date()) {
    const settings = await readMarketSettings(this.prisma);
    const since = new Date(now.getTime() - settings.unmetWindowDays * DAY_MS);
    const requests = await this.prisma.partRequest.findMany({
      where: {
        status: { in: ['CLOSED', 'EXPIRED'] },
        hiddenAt: null,
        createdAt: { gte: since },
        ...(countryCode ? { countryCode } : {}),
        // A request an admin hid is moderation, not demand.
      },
      orderBy: { createdAt: 'desc' },
      take: MAX_ROWS,
      select: {
        id: true,
        title: true,
        countryCode: true,
        categoryId: true,
        regionId: true,
        createdAt: true,
        _count: { select: { offers: true } },
        offers: { select: { reveals: { select: { id: true }, take: 1 } }, take: 2 },
      },
    });
    const ids = requests.filter((r) => r._count.offers === 1).map((r) => r.id);
    const bought = ids.length
      ? new Set(
          (await this.prisma.marketDeal.findMany({ where: { requestId: { in: ids }, outcome: 'BOUGHT' }, select: { requestId: true } })).map((d) => d.requestId),
        )
      : new Set<string | null>();
    const rows: UnmetRequestRow[] = requests.map((r) => ({
      id: r.id,
      title: r.title,
      countryCode: r.countryCode,
      categoryId: r.categoryId,
      regionId: r.regionId,
      createdAt: r.createdAt,
      offerCount: r._count.offers,
      chosen: r.offers.some((o) => o.reveals.length > 0) || bought.has(r.id),
    }));
    const groups = groupUnmet(rows);
    return { windowDays: settings.unmetWindowDays, truncated: requests.length >= MAX_ROWS, groups: await this.decorate(groups) };
  }

  private async decorate(groups: UnmetGroup[]) {
    if (!groups.length) return [];
    const categoryIds = [...new Set(groups.map((g) => g.categoryId).filter((x): x is string => !!x))];
    const regionIds = [...new Set(groups.map((g) => g.regionId).filter((x): x is string => !!x))];
    const [categories, regions, tasks] = await Promise.all([
      categoryIds.length ? this.prisma.category.findMany({ where: { id: { in: categoryIds } }, select: { id: true, name: true, nameAr: true } }) : [],
      regionIds.length ? this.prisma.region.findMany({ where: { id: { in: regionIds } }, select: { id: true, nameAr: true, nameEn: true } }) : [],
      this.prisma.supplierTask.findMany({
        where: { countryCode: { in: [...new Set(groups.map((g) => g.countryCode))] } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, countryCode: true, categoryId: true, regionId: true, partKey: true },
      }),
    ]);
    const cat = new Map(categories.map((c) => [c.id, c] as const));
    const reg = new Map(regions.map((r) => [r.id, r] as const));
    const taskByKey = new Map<string, { id: string; status: string }>();
    for (const t of tasks) {
      const k = unmetGroupKey(t);
      // The newest task wins (rows are newest first), but an active one beats a closed one.
      const have = taskByKey.get(k);
      const active = (ACTIVE_TASK_STATUSES as readonly string[]).includes(t.status);
      if (!have || (active && !(ACTIVE_TASK_STATUSES as readonly string[]).includes(have.status))) taskByKey.set(k, { id: t.id, status: t.status });
    }
    return groups.map(({ requestIds: _ids, ...g }) => ({
      ...g,
      category: g.categoryId ? cat.get(g.categoryId) ?? null : null,
      region: g.regionId ? reg.get(g.regionId) ?? null : null,
      task: taskByKey.get(g.key) ?? null,
    }));
  }

  /** Opens a task for a group that really has unmet requests now; one active task per group. */
  async createTask(adminId: string, dto: CreateSupplierTaskDto, now = new Date()) {
    const { groups } = await this.unmet(dto.countryCode, now);
    const want = unmetGroupKey({
      countryCode: dto.countryCode,
      categoryId: dto.categoryId ?? null,
      regionId: dto.regionId ?? null,
      partKey: dto.partKey ?? '',
    });
    const group = groups.find((g) => g.key === want);
    if (!group) throw new NotFoundException('No unmet requests for this group');
    const existing = await this.prisma.supplierTask.findFirst({
      where: {
        countryCode: group.countryCode,
        categoryId: group.categoryId,
        regionId: group.regionId,
        partKey: group.partKey,
        status: { in: [...ACTIVE_TASK_STATUSES] },
      },
      select: { id: true },
    });
    if (existing) throw new ConflictException({ statusCode: 409, code: 'TASK_EXISTS', message: 'A supplier task for this group is already open', taskId: existing.id });
    return this.prisma.supplierTask.create({
      data: {
        countryCode: group.countryCode,
        categoryId: group.categoryId,
        regionId: group.regionId,
        partKey: group.partKey,
        label: group.label.slice(0, 200),
        requestsCount: group.count,
        note: dto.note || null,
        createdById: adminId,
        assigneeId: adminId,
      },
    });
  }

  async list(status?: SupplierTaskStatusValue | 'ACTIVE') {
    const where: Prisma.SupplierTaskWhereInput =
      !status ? {} : status === 'ACTIVE' ? { status: { in: [...ACTIVE_TASK_STATUSES] } } : { status };
    const tasks = await this.prisma.supplierTask.findMany({ where, orderBy: { createdAt: 'desc' }, take: 300 });
    if (!tasks.length) return [];
    const ids = (f: (t: (typeof tasks)[number]) => string | null) => [...new Set(tasks.map(f).filter((x): x is string => !!x))];
    const [categories, regions, traders, admins, openCounts] = await Promise.all([
      this.prisma.category.findMany({ where: { id: { in: ids((t) => t.categoryId) } }, select: { id: true, name: true, nameAr: true } }),
      this.prisma.region.findMany({ where: { id: { in: ids((t) => t.regionId) } }, select: { id: true, nameAr: true, nameEn: true } }),
      this.prisma.traderProfile.findMany({ where: { id: { in: ids((t) => t.traderId) } }, select: { id: true, companyName: true, lightAt: true } }),
      this.prisma.user.findMany({ where: { id: { in: [...ids((t) => t.assigneeId), ...ids((t) => t.createdById)] } }, select: { id: true, name: true } }),
      Promise.all(tasks.map((t) => this.openMatching(t, new Date()))),
    ]);
    const by = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
    const cat = by(categories);
    const reg = by(regions);
    const trd = by(traders);
    const adm = by(admins);
    return tasks.map((t, i) => ({
      ...t,
      category: t.categoryId ? cat.get(t.categoryId) ?? null : null,
      region: t.regionId ? reg.get(t.regionId) ?? null : null,
      trader: t.traderId ? trd.get(t.traderId) ?? null : null,
      assignee: t.assigneeId ? adm.get(t.assigneeId) ?? null : null,
      createdBy: adm.get(t.createdById) ?? null,
      /** Open requests in the group right now: what a trader added from the task would receive. */
      openRequests: openCounts[i],
    }));
  }

  private openWhere(t: { countryCode: string; categoryId: string | null; regionId: string | null }, now: Date): Prisma.PartRequestWhereInput {
    return {
      status: 'OPEN',
      expiresAt: { gt: now },
      hiddenAt: null,
      countryCode: t.countryCode,
      ...(t.regionId ? { regionId: t.regionId } : {}),
      ...(t.categoryId
        ? { OR: [{ categoryId: t.categoryId }, { categories: { some: { categoryId: t.categoryId } } }] }
        : { categoryId: null }),
    };
  }

  private openMatching(t: { countryCode: string; categoryId: string | null; regionId: string | null }, now: Date) {
    return this.prisma.partRequest.count({ where: this.openWhere(t, now) });
  }

  private async task(id: string) {
    const t = await this.prisma.supplierTask.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Task not found');
    return t;
  }

  async update(id: string, dto: UpdateSupplierTaskDto, now = new Date()) {
    const t = await this.task(id);
    const data: Prisma.SupplierTaskUpdateInput = {};
    if (dto.status !== undefined && dto.status !== t.status) {
      if (!canSetTaskStatus(t.status as SupplierTaskStatusValue, dto.status)) {
        throw new BadRequestException(t.status === 'TRADER_ADDED' ? 'A task with a trader added is closed' : 'This status change is not allowed');
      }
      data.status = dto.status;
      data.closedAt = dto.status === 'NONE' ? now : null;
    }
    if (dto.assigneeId !== undefined) {
      if (dto.assigneeId) {
        const admin = await this.prisma.user.findFirst({ where: { id: dto.assigneeId, role: 'ADMIN', isActive: true }, select: { id: true } });
        if (!admin) throw new BadRequestException('The assignee must be an active admin');
      }
      data.assigneeId = dto.assigneeId;
    }
    if (dto.note !== undefined) data.note = dto.note || null;
    if (!Object.keys(data).length) return t;
    return this.prisma.supplierTask.update({ where: { id }, data });
  }

  /**
   * A trader (new or existing) answers the task: it closes as TRADER_ADDED and the trader gets the
   * newest open requests of the group (category + governorate), at most `market.supplierTaskBackfillMax`,
   * through the ordinary dispatch rows, so notices, WhatsApp fallback and the signed link work as usual.
   */
  async linkTrader(id: string, traderId: string, now = new Date()) {
    const t = await this.task(id);
    if (t.status === 'TRADER_ADDED') throw new ConflictException('A trader is already linked to this task');
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { id: true, userId: true, isActive: true, countryCode: true, servedCountries: { select: { countryCode: true } } },
    });
    if (!trader || !trader.isActive) throw new NotFoundException('Trader not found');
    const serves = trader.countryCode === t.countryCode || trader.servedCountries.some((c) => c.countryCode === t.countryCode);
    if (!serves) throw new BadRequestException('The trader does not work in the task country');

    const cap = (await readMarketSettings(this.prisma)).supplierTaskBackfillMax;
    const open = await this.prisma.partRequest.findMany({
      where: {
        ...this.openWhere(t, now),
        userId: { not: trader.userId },
        // Inside the founding-priority window: the release already includes everyone who matches.
        priorityReleaseAt: null,
        dispatches: { none: { traderId } },
      },
      orderBy: { createdAt: 'desc' },
      take: cap,
      select: { id: true },
    });
    if (open.length) {
      await this.prisma.partRequestDispatch.createMany({
        data: open.map((r) => ({ requestId: r.id, traderId, notifyPending: true, backfill: true })),
        skipDuplicates: true,
      });
      this.dispatcher.kick();
    }
    const task = await this.prisma.supplierTask.update({
      where: { id },
      data: { status: 'TRADER_ADDED', traderId, closedAt: now },
    });
    this.logger.log(`supplier task ${id}: trader ${traderId} linked, ${open.length} open request(s) sent`);
    return { task, sent: open.length };
  }
}
