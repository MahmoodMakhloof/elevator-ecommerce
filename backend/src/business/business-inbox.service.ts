import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

export const INBOX_KINDS = ['PART_ORDER', 'PART_REQUEST', 'CABIN_ORDER', 'TENDER'] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];

/** One status vocabulary across the four sources: what the business should do about it. */
export const INBOX_BUCKETS = ['NEW', 'ACTIVE', 'DONE', 'CLOSED'] as const;
export type InboxBucket = (typeof INBOX_BUCKETS)[number];

/** Common item shape. No customer identity and no platform margin: only what the business needs to act. */
export interface InboxItem {
  id: string; // `${kind}:${sourceId}`
  kind: InboxKind;
  sourceId: string;
  reference: string | null;
  title: string;
  /** The source's own status, for display. */
  status: string;
  bucket: InboxBucket;
  createdAt: Date;
  /** Offer expiry / tender deadline when there is one. */
  deadline: Date | null;
  /** Portal-relative path of the detail page. */
  link: string;
  /** Store orders only: what was ordered, so the row reads without opening it (null: the item was removed). */
  preview?: InboxPreview | null;
}

/** The first line of a store order and how many lines it has. */
export interface InboxPreview {
  name: string;
  nameAr: string | null;
  image: string | null;
  quantity: number;
  lines: number;
}

export interface InboxQuery {
  page: number;
  limit: number;
  bucket?: InboxBucket;
  kind?: InboxKind;
}

export interface InboxCaps {
  supplier: boolean;
  cabinManufacturer: boolean;
}

export type KindCounts = Partial<Record<InboxKind, Record<InboxBucket, number>>>;

/** GET /business/home is polled: the per-kind counts are reused this long per business. */
export const KIND_COUNTS_TTL_MS = 15_000;
const KIND_COUNTS_CACHE_MAX = 2_000;
/** Count queries in flight at once for one countsByKind computation. */
export const COUNTS_CONCURRENCY = 4;

/** Runs the jobs, at most `limit` at a time; rejects with the first error. */
export async function runLimited(jobs: Array<() => Promise<void>>, limit: number): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) await jobs[next++]();
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), jobs.length) }, worker));
}

// ---- status -> bucket maps (exported for tests) -------------------------------

const SUB_ORDER_BUCKET: Record<string, InboxBucket> = {
  PENDING: 'NEW',
  CONFIRMED: 'NEW',
  ASSIGNED: 'NEW',
  ACCEPTED: 'ACTIVE',
  SHIPPED: 'ACTIVE',
  RE_SCHEDULED: 'ACTIVE',
  DELIVERY_FAILED: 'ACTIVE',
  DELIVERED: 'DONE',
  CASH_RECEIVED: 'DONE',
  REJECTED: 'CLOSED',
  CANCELLED: 'CLOSED',
};
const TENDER_BUCKET: Record<string, InboxBucket> = {
  OPEN: 'ACTIVE',
  CLOSED: 'ACTIVE',
  AWARDED: 'DONE',
  CANCELLED: 'CLOSED',
  EXPIRED_NO_BIDS: 'CLOSED',
  DRAFT: 'CLOSED',
  PENDING_PAYMENT: 'CLOSED',
};

const statusesIn = (map: Record<string, InboxBucket>, bucket: InboxBucket) => Object.keys(map).filter((s) => map[s] === bucket);

export function subOrderBucket(status: string): InboxBucket {
  return SUB_ORDER_BUCKET[status] ?? 'CLOSED';
}

/** What a store order is about, from its first line; null when the catalogue item no longer exists. */
export function orderPreview(
  line: { quantity: number; item: { name: string; nameAr: string | null; images: unknown } | null } | null | undefined,
  lines: number,
): InboxPreview | null {
  if (!line?.item) return null;
  const { name, nameAr, images } = line.item;
  const first = Array.isArray(images) ? images[0] : null;
  return { name, nameAr, image: typeof first === 'string' && first ? first : null, quantity: line.quantity, lines };
}

export function partRequestBucket(requestStatus: string, offered: boolean): InboxBucket {
  if (requestStatus === 'OPEN') return offered ? 'ACTIVE' : 'NEW';
  if (requestStatus === 'CLOSED') return 'DONE';
  return 'CLOSED';
}

export function cabinBucket(offerStatus: string, orderStatus: string | null, mine: boolean): InboxBucket {
  if (offerStatus === 'PENDING') return 'NEW';
  if (offerStatus === 'ACCEPTED' && mine) {
    if (orderStatus === 'DELIVERED') return 'DONE';
    if (orderStatus === 'CANCELLED') return 'CLOSED';
    return 'ACTIVE';
  }
  return 'CLOSED';
}

export function tenderBucket(status: string): InboxBucket {
  return TENDER_BUCKET[status] ?? 'CLOSED';
}

export function parseInboxFilters(bucket?: unknown, kind?: unknown): { bucket?: InboxBucket; kind?: InboxKind } {
  const out: { bucket?: InboxBucket; kind?: InboxKind } = {};
  if (bucket !== undefined && bucket !== null && bucket !== '') {
    if (typeof bucket !== 'string' || !(INBOX_BUCKETS as readonly string[]).includes(bucket)) {
      throw new BadRequestException(`status must be one of ${INBOX_BUCKETS.join(', ')}`);
    }
    out.bucket = bucket as InboxBucket;
  }
  if (kind !== undefined && kind !== null && kind !== '') {
    if (typeof kind !== 'string' || !(INBOX_KINDS as readonly string[]).includes(kind)) {
      throw new BadRequestException(`kind must be one of ${INBOX_KINDS.join(', ')}`);
    }
    out.kind = kind as InboxKind;
  }
  return out;
}

/**
 * One inbox over the four things a business is handed: store sub-orders and
 * open-market part requests (supplier capability), cabin orders (manufacturer
 * capability) and supply tenders (supplier capability, joined ones).
 *
 * Each source is scoped by the BUSINESS id taken from the guard, never from the
 * request, and a source the business has no capability for is skipped: an
 * account without the capability sees nothing from it (default-deny).
 *
 * Pagination merges per-source top-N lists: each source returns its newest
 * `page*limit` rows, the union is re-sorted and sliced. Exact for any page,
 * and bounded (`limit` <= 50).
 */
@Injectable()
export class BusinessInboxService {
  constructor(private readonly prisma: PrismaService) {}

  async list(businessId: string, caps: InboxCaps, q: InboxQuery) {
    const take = q.page * q.limit;
    const wants = (k: InboxKind) => !q.kind || q.kind === k;

    const sources: Array<Promise<{ items: InboxItem[]; total: number }>> = [];
    if (caps.supplier && wants('PART_ORDER')) sources.push(this.partOrders(businessId, q.bucket, take));
    if (caps.supplier && wants('PART_REQUEST')) sources.push(this.partRequests(businessId, q.bucket, take));
    if (caps.cabinManufacturer && wants('CABIN_ORDER')) sources.push(this.cabinOrders(businessId, q.bucket, take));
    // Tenders: supply tenders (supplier) and cabin design requests for quotes (factory).
    if ((caps.supplier || caps.cabinManufacturer) && wants('TENDER')) sources.push(this.tenders(businessId, q.bucket, take));

    const parts = await Promise.all(sources);
    const total = parts.reduce((n, p) => n + p.total, 0);
    const merged = parts
      .flatMap((p) => p.items)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id));
    const start = (q.page - 1) * q.limit;
    return { items: merged.slice(start, start + q.limit), total, page: q.page, limit: q.limit };
  }

  /** Per-business countsByKind results (key: business + capabilities). */
  private readonly kindCountsCache = new Map<string, { at: number; value: Promise<KindCounts> }>();

  /**
   * Counts per kind × bucket over the capability-scoped sources (the home chips,
   * docs/API_V2.md). A kind the business has no capability for is absent.
   *
   * Cheap on purpose (the home screen polls it): store orders are one
   * `groupBy(status)`; the other kinds filter on a relation, so they are one
   * `count` per bucket — at most 13 queries, run COUNTS_CONCURRENCY at a time
   * (never 16+ list queries in parallel). The result is cached per business
   * for KIND_COUNTS_TTL_MS (concurrent callers share one computation); a
   * failed computation is not cached.
   */
  async countsByKind(businessId: string, caps: InboxCaps, now = Date.now()): Promise<KindCounts> {
    const key = `${businessId}|${caps.supplier ? 1 : 0}${caps.cabinManufacturer ? 1 : 0}`;
    const hit = this.kindCountsCache.get(key);
    if (hit && now - hit.at < KIND_COUNTS_TTL_MS) return hit.value;
    const value = this.computeCountsByKind(businessId, caps);
    this.kindCountsCache.set(key, { at: now, value });
    value.catch(() => {
      if (this.kindCountsCache.get(key)?.value === value) this.kindCountsCache.delete(key);
    });
    if (this.kindCountsCache.size > KIND_COUNTS_CACHE_MAX) {
      // Drop expired entries, then the oldest ones (Map keeps insertion order).
      for (const [k, v] of this.kindCountsCache) if (now - v.at >= KIND_COUNTS_TTL_MS) this.kindCountsCache.delete(k);
      for (const k of this.kindCountsCache.keys()) {
        if (this.kindCountsCache.size <= KIND_COUNTS_CACHE_MAX) break;
        this.kindCountsCache.delete(k);
      }
    }
    return value;
  }

  private async computeCountsByKind(businessId: string, caps: InboxCaps): Promise<KindCounts> {
    const zero = (): Record<InboxBucket, number> => ({ NEW: 0, ACTIVE: 0, DONE: 0, CLOSED: 0 });
    const out: KindCounts = {};
    const jobs: Array<() => Promise<void>> = [];
    const perBucket = (kind: InboxKind, count: (bucket: InboxBucket) => Promise<number>) => {
      const cell = (out[kind] = zero());
      for (const bucket of INBOX_BUCKETS) jobs.push(async () => void (cell[bucket] = await count(bucket)));
    };
    if (caps.supplier) {
      const orders = (out.PART_ORDER = zero());
      jobs.push(async () => {
        const rows = await this.prisma.subOrder.groupBy({ by: ['status'], where: this.partOrdersWhere(businessId), _count: { _all: true } });
        // Only statuses the list maps (same as its bucket filters).
        for (const r of rows) if (SUB_ORDER_BUCKET[r.status]) orders[SUB_ORDER_BUCKET[r.status]] += r._count._all;
      });
      perBucket('PART_REQUEST', (b) => this.prisma.partRequestDispatch.count({ where: this.partRequestsWhere(businessId, b) }));
    }
    if (caps.cabinManufacturer) {
      perBucket('CABIN_ORDER', (b) => this.prisma.cabinOrderAssignment.count({ where: this.cabinOrdersWhere(businessId, b) }));
    }
    if (caps.supplier || caps.cabinManufacturer) {
      perBucket('TENDER', (b) => this.prisma.tenderParticipant.count({ where: this.tendersWhere(businessId, b) }));
    }
    await runLimited(jobs, COUNTS_CONCURRENCY);
    return out;
  }

  /** Counts per bucket for the tabs, over the same capability-scoped sources. */
  async counts(businessId: string, caps: InboxCaps): Promise<Record<InboxBucket | 'all', number>> {
    const out: Record<string, number> = { all: 0 };
    for (const b of INBOX_BUCKETS) {
      const r = await this.list(businessId, caps, { page: 1, limit: 1, bucket: b });
      out[b] = r.total;
      out.all += r.total;
    }
    return out as Record<InboxBucket | 'all', number>;
  }

  // ---- sources ----

  private partOrdersWhere(traderId: string, bucket?: InboxBucket): Prisma.SubOrderWhereInput {
    return {
      traderId,
      ...(bucket ? { status: { in: statusesIn(SUB_ORDER_BUCKET, bucket) as any } } : {}),
    };
  }

  private partRequestsWhere(traderId: string, bucket?: InboxBucket): Prisma.PartRequestDispatchWhereInput {
    const base: Prisma.PartRequestDispatchWhereInput = { traderId, declinedAt: null };
    if (bucket === 'NEW') return { ...base, request: { status: 'OPEN', offers: { none: { traderId, status: 'ACTIVE' } } } };
    if (bucket === 'ACTIVE') return { ...base, request: { status: 'OPEN', offers: { some: { traderId, status: 'ACTIVE' } } } };
    if (bucket === 'DONE') return { ...base, request: { status: 'CLOSED' } };
    if (bucket === 'CLOSED') return { ...base, request: { status: { in: ['EXPIRED', 'CANCELLED'] } } };
    return base;
  }

  private cabinOrdersWhere(manufacturerId: string, bucket?: InboxBucket): Prisma.CabinOrderAssignmentWhereInput {
    // PENDING = a live offer; ACCEPTED = mine; the rest are refusals / skips (CLOSED).
    const base: Prisma.CabinOrderAssignmentWhereInput = { manufacturerId };
    if (bucket === 'NEW') return { ...base, status: 'PENDING' };
    if (bucket === 'ACTIVE') return { ...base, status: 'ACCEPTED', cabinOrder: { manufacturerId, status: { notIn: ['DELIVERED', 'CANCELLED'] } } };
    if (bucket === 'DONE') return { ...base, status: 'ACCEPTED', cabinOrder: { manufacturerId, status: 'DELIVERED' } };
    if (bucket === 'CLOSED') {
      return {
        ...base,
        OR: [
          { status: { in: ['REJECTED', 'TIMEOUT', 'SKIPPED'] } },
          { status: 'ACCEPTED', cabinOrder: { OR: [{ manufacturerId: { not: manufacturerId } }, { status: 'CANCELLED' }] } },
        ],
      };
    }
    return base;
  }

  private tendersWhere(traderId: string, bucket?: InboxBucket): Prisma.TenderParticipantWhereInput {
    const base: Prisma.TenderParticipantWhereInput = {
      traderId,
      kind: 'TRADER',
      status: 'JOINED',
      tender: { hiddenAt: null },
    };
    return bucket ? { ...base, tender: { hiddenAt: null, status: { in: statusesIn(TENDER_BUCKET, bucket) as any } } } : base;
  }

  private async partOrders(traderId: string, bucket: InboxBucket | undefined, take: number) {
    const where = this.partOrdersWhere(traderId, bucket);
    const [rows, total] = await Promise.all([
      this.prisma.subOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          id: true,
          status: true,
          createdAt: true,
          order: { select: { orderNumber: true } },
          subOrderItems: {
            take: 1,
            // Lines written together share a createdAt: the id keeps the pick stable.
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { orderItem: { select: { quantity: true, item: { select: { name: true, nameAr: true, images: true } } } } },
          },
          _count: { select: { subOrderItems: true } },
        },
      }),
      this.prisma.subOrder.count({ where }),
    ]);
    const items = rows.map<InboxItem>((r) => ({
      id: `PART_ORDER:${r.id}`,
      kind: 'PART_ORDER',
      sourceId: r.id,
      reference: r.order?.orderNumber ?? null,
      title: r.order?.orderNumber ? `Order ${r.order.orderNumber}` : 'Order',
      status: r.status,
      bucket: subOrderBucket(r.status),
      createdAt: r.createdAt,
      deadline: null,
      link: `/dashboard/orders/${r.id}`,
      preview: orderPreview(r.subOrderItems[0]?.orderItem, r._count.subOrderItems),
    }));
    return { items, total };
  }

  private async partRequests(traderId: string, bucket: InboxBucket | undefined, take: number) {
    const where = this.partRequestsWhere(traderId, bucket);

    const [rows, total] = await Promise.all([
      this.prisma.partRequestDispatch.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          id: true,
          createdAt: true,
          request: {
            select: {
              id: true,
              reference: true,
              title: true,
              status: true,
              expiresAt: true,
              offers: { where: { traderId, status: 'ACTIVE' }, select: { id: true }, take: 1 },
            },
          },
        },
      }),
      this.prisma.partRequestDispatch.count({ where }),
    ]);
    const items = rows.map<InboxItem>((r) => ({
      id: `PART_REQUEST:${r.request.id}`,
      kind: 'PART_REQUEST',
      sourceId: r.request.id,
      reference: r.request.reference,
      title: r.request.title,
      status: r.request.status,
      bucket: partRequestBucket(r.request.status, r.request.offers.length > 0),
      createdAt: r.createdAt,
      deadline: r.request.expiresAt,
      link: `/dashboard/market/${r.request.id}`,
    }));
    return { items, total };
  }

  private async cabinOrders(manufacturerId: string, bucket: InboxBucket | undefined, take: number) {
    const where = this.cabinOrdersWhere(manufacturerId, bucket);
    const [rows, total] = await Promise.all([
      this.prisma.cabinOrderAssignment.findMany({
        where,
        orderBy: { assignedAt: 'desc' },
        take,
        select: {
          id: true,
          status: true,
          assignedAt: true,
          timeoutAt: true,
          cabinOrder: { select: { id: true, orderNumber: true, status: true, manufacturerId: true } },
        },
      }),
      this.prisma.cabinOrderAssignment.count({ where }),
    ]);
    const items = rows.map<InboxItem>((r) => ({
      id: `CABIN_ORDER:${r.cabinOrder.id}`,
      kind: 'CABIN_ORDER',
      sourceId: r.cabinOrder.id,
      reference: r.cabinOrder.orderNumber,
      title: `Cabin ${r.cabinOrder.orderNumber}`,
      status: r.status === 'ACCEPTED' ? r.cabinOrder.status : r.status,
      bucket: cabinBucket(r.status, r.cabinOrder.status, r.cabinOrder.manufacturerId === manufacturerId),
      createdAt: r.assignedAt,
      deadline: r.status === 'PENDING' ? r.timeoutAt : null,
      link: `/dashboard/cabin-orders/${r.cabinOrder.id}`,
    }));
    return { items, total };
  }

  private async tenders(traderId: string, bucket: InboxBucket | undefined, take: number) {
    const where = this.tendersWhere(traderId, bucket);
    const [rows, total] = await Promise.all([
      this.prisma.tenderParticipant.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          createdAt: true,
          tender: { select: { id: true, reference: true, title: true, status: true, deadline: true } },
        },
      }),
      this.prisma.tenderParticipant.count({ where }),
    ]);
    const items = rows.map<InboxItem>((r) => ({
      id: `TENDER:${r.tender.id}`,
      kind: 'TENDER',
      sourceId: r.tender.id,
      reference: r.tender.reference,
      title: r.tender.title,
      status: r.tender.status,
      bucket: tenderBucket(r.tender.status),
      createdAt: r.createdAt,
      deadline: r.tender.deadline,
      link: `/dashboard/tenders/${r.tender.id}`,
    }));
    return { items, total };
  }
}
