import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { ActingMember } from './member-access';

/**
 * Team access audit (security review 2026-12-06): when a delegated member
 * (SALES / ACCOUNTS) uses an owner endpoint through @MemberAccess, RolesGuard
 * runs the handler as the business owner. Without this, every write would look
 * like the owner's. The interceptor records the real actor of every successful
 * non-GET request made that way in `business_member_actions`; the owner reads
 * the trail at GET /business/team/activity («سجل نشاط الفريق»).
 *
 * Fire-and-forget: a failed audit write is logged, never turns a successful
 * request into an error. The interceptor itself is in
 * member-action-audit.interceptor.ts (rxjs); this file stays pure for specs.
 */

export interface MemberActionRow {
  businessId: string;
  memberUserId: string;
  ownerUserId: string;
  action: string;
  method: string;
  path: string;
  entityId: string | null;
}

/** Route params that name the entity acted on, most specific first. */
const ENTITY_PARAMS = ['id', 'offerId', 'subOrderId', 'orderId', 'memberId', 'sectionId', 'filename'];

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The audit row for a finished request, or null when it is not a member write. */
export function auditRowFor(
  req: {
    method?: string;
    originalUrl?: string;
    url?: string;
    params?: Record<string, unknown>;
    user?: { id?: string; traderProfile?: { id?: string } | null; actingMember?: ActingMember | null } | null;
    business?: { businessId?: string } | null;
  },
  action: string | undefined,
  statusCode: number | undefined,
): MemberActionRow | null {
  const method = String(req?.method ?? '').toUpperCase();
  const acting = req?.user?.actingMember;
  if (!acting?.userId || !method || READ_METHODS.has(method)) return null;
  if (statusCode !== undefined && statusCode >= 400) return null;
  const businessId = req.business?.businessId ?? req.user?.traderProfile?.id;
  const ownerUserId = req.user?.id;
  if (!businessId || !ownerUserId) return null;
  const rawPath = String(req.originalUrl ?? req.url ?? '').split('?')[0].split('#')[0];
  let entityId: string | null = null;
  for (const k of ENTITY_PARAMS) {
    const v = req.params?.[k];
    if (typeof v === 'string' && v.trim()) {
      entityId = v.trim().slice(0, 191);
      break;
    }
  }
  return {
    businessId,
    memberUserId: acting.userId,
    ownerUserId,
    action: String(action ?? 'unknown').slice(0, 40),
    method: method.slice(0, 10),
    path: rawPath.slice(0, 255),
    entityId,
  };
}

/**
 * What the member did, as a stable key the portal and the business app
 * translate (`team.activity.kinds.<kind>`). Matched on the path tail, so the
 * global API prefix does not matter. Unknown routes are `other`.
 */
const KIND_RULES: Array<[string, RegExp, string]> = [
  ['PUT', /\/trader\/market\/requests\/[^/]+\/offer$/, 'offer.send'],
  ['DELETE', /\/trader\/market\/requests\/[^/]+\/offer$/, 'offer.withdraw'],
  ['POST', /\/trader\/market\/requests\/[^/]+\/decline$/, 'request.decline'],
  ['POST', /\/market\/files(?:\/[^/]+\/link)?$/, 'offer.file'],
  ['POST', /\/trader\/market\/offers\/[^/]+\/deal$/, 'offer.dealReport'],
  ['PATCH', /\/sub-orders\/[^/]+\/status$/, 'order.status'],
  ['POST', /\/sub-orders\/[^/]+\/confirm-cash-payment$/, 'order.cash'],
  ['POST', /\/sub-orders\/[^/]+\/cannot-source$/, 'order.cannotSource'],
  ['POST', /\/sub-orders\/[^/]+\/delivery-failed$/, 'order.deliveryFailed'],
  ['PATCH', /\/sub-orders\/[^/]+\/delivery-fee$/, 'order.deliveryFee'],
  ['POST', /\/sub-orders\/[^/]+\/delivery-note\/generate$/, 'deliveryNote.create'],
  ['POST', /\/delivery-notes\/sub-orders\/[^/]+\/create$/, 'deliveryNote.create'],
  ['POST', /\/delivery-notes\/[^/]+\/confirm$/, 'deliveryNote.confirm'],
  ['PATCH', /\/returns\/[^/]+\/status$/, 'return.status'],
  ['POST', /\/supplier\/listings\/(?:bulk|upload\/excel)$/, 'listing.bulk'],
  ['POST', /\/supplier\/listings$/, 'listing.create'],
  ['PATCH', /\/supplier\/listings\/[^/]+$/, 'listing.update'],
  ['DELETE', /\/supplier\/listings\/[^/]+$/, 'listing.delete'],
  ['POST', /\/item-requests$/, 'itemRequest.create'],
  ['PATCH', /\/item-requests\/[^/]+\/cancel$/, 'itemRequest.cancel'],
  ['PATCH', /\/cabin\/manufacturer\/orders\/[^/]+\/accept$/, 'cabinOrder.accept'],
  ['PATCH', /\/cabin\/manufacturer\/orders\/[^/]+\/reject$/, 'cabinOrder.reject'],
  ['PATCH', /\/cabin\/manufacturer\/orders\/[^/]+\/status$/, 'cabinOrder.status'],
  ['*', /\/cabin\/manufacturer\/(?:price-book|pricing|materials|floors|door-styles)(?:\/[^/]+)?$/, 'cabinCatalog.update'],
];

export const MEMBER_ACTION_KINDS = [...new Set([...KIND_RULES.map((r) => r[2]), 'other'])];

export function memberActionKind(method: string, path: string): string {
  const m = String(method || '').toUpperCase();
  const p = String(path || '').replace(/\/+$/, '');
  for (const [rm, re, kind] of KIND_RULES) {
    if ((rm === '*' || rm === m) && re.test(p)) return kind;
  }
  return 'other';
}

@Injectable()
export class MemberActionAuditService {
  private readonly logger = new Logger(MemberActionAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(row: MemberActionRow): Promise<void> {
    try {
      await (this.prisma as any).businessMemberAction.create({ data: row });
    } catch (err) {
      this.logger.error(`member action audit write failed (${row.method} ${row.path}): ${(err as Error)?.message ?? err}`);
    }
  }

  /**
   * The business's member actions, newest first, with who did it (name and
   * phone as the team list shows them, plus the member's current role).
   */
  async list(businessId: string, page: number, limit: number) {
    const where = { businessId };
    const db = this.prisma as any;
    const [rows, total] = await Promise.all([
      db.businessMemberAction.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit }),
      db.businessMemberAction.count({ where }),
    ]);
    const ids = [...new Set((rows as MemberActionRow[]).map((r) => r.memberUserId))];
    const [users, members] = ids.length
      ? await Promise.all([
          db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, loginPhone: true } }),
          db.businessMember.findMany({ where: { businessId, userId: { in: ids } }, select: { userId: true, role: true, status: true } }),
        ])
      : [[], []];
    const userById = new Map<string, any>((users as any[]).map((u) => [u.id, u]));
    const memberById = new Map<string, any>((members as any[]).map((m) => [m.userId, m]));
    return {
      items: (rows as Array<MemberActionRow & { id: string; createdAt: Date }>).map((r) => {
        const u = userById.get(r.memberUserId);
        const m = memberById.get(r.memberUserId);
        return {
          id: r.id,
          member: {
            userId: r.memberUserId,
            name: u?.name ?? null,
            phone: u?.loginPhone ?? null,
            role: m?.role ?? null,
            status: m?.status ?? null,
          },
          kind: memberActionKind(r.method, r.path),
          action: r.action,
          method: r.method,
          path: r.path,
          entityId: r.entityId ?? null,
          createdAt: r.createdAt,
        };
      }),
      total,
      page,
      limit,
    };
  }
}
