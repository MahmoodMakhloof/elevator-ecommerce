/**
 * Pending actions: a confirm-required tool call is never executed on the
 * model's word. The tool stores WHAT would be done (resolved ids and a
 * validated payload — not the model's raw text) and the user executes it with
 * an explicit tap (POST /chat/actions/:id/confirm).
 *
 * Storage reuses `chat_market_drafts` (no migration): the WhatsApp bot's
 * drafts live there too, under its own chat ids and kinds.
 *   chatId   `web:<userId>` — bound to the user who asked
 *   kind     'ACTION'
 *   payload  { type, args, locale }
 *   expiresAt  now + 10 minutes
 *   postedAt   set when claimed (confirmed or cancelled) — the claim is one
 *              conditional UPDATE, so a double tap executes once
 *   postedId   the created/affected id, or 'CANCELLED'
 *
 * Pure state rules here (spec: pending-actions.spec.ts); the Prisma store below.
 */

export const PENDING_ACTION_KIND = 'ACTION';
export const PENDING_ACTION_TTL_MS = 10 * 60_000;
/** At most this many confirm cards per assistant reply. */
export const MAX_PENDING_PER_TURN = 3;
export const CANCELLED_MARK = 'CANCELLED';

export const pendingChatId = (userId: string) => `web:${userId}`;

export interface PendingRow {
  id: string;
  chatId: string;
  userId: string;
  kind: string;
  payload: unknown;
  expiresAt: Date;
  postedAt: Date | null;
  postedId: string | null;
}

export type PendingState = 'OK' | 'NOT_FOUND' | 'EXPIRED' | 'DONE' | 'CANCELLED';

/**
 * Another user's action, a WhatsApp draft or a missing id are all NOT_FOUND
 * (404): never confirm that someone else's action exists.
 */
export function pendingState(row: PendingRow | null | undefined, userId: string, now: Date): PendingState {
  if (!row || !userId || row.kind !== PENDING_ACTION_KIND || row.userId !== userId || row.chatId !== pendingChatId(userId)) return 'NOT_FOUND';
  if (row.postedAt) return row.postedId === CANCELLED_MARK ? 'CANCELLED' : 'DONE';
  if (row.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  return 'OK';
}

export interface PendingPayload {
  type: string;
  args: Record<string, unknown>;
  locale: 'ar' | 'en';
  /** Prepared by a team member for a business: the owner account it runs as. */
  asBusiness?: { ownerId: string; ownerRole: string };
  /** Prepared in a WhatsApp chat: only a «تمام» there runs it, and nothing prepared on the site is run from there. */
  via?: 'whatsapp';
}

export function readPayload(raw: unknown): PendingPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.type !== 'string' || !p.args || typeof p.args !== 'object') return null;
  const biz = p.asBusiness as { ownerId?: unknown; ownerRole?: unknown } | undefined;
  return {
    type: p.type,
    args: p.args as Record<string, unknown>,
    locale: p.locale === 'en' ? 'en' : 'ar',
    ...(p.via === 'whatsapp' ? { via: 'whatsapp' as const } : {}),
    ...(biz && typeof biz.ownerId === 'string' && typeof biz.ownerRole === 'string' ? { asBusiness: { ownerId: biz.ownerId, ownerRole: biz.ownerRole } } : {}),
  };
}

/** Minimal Prisma surface (keeps the store testable without PrismaService). */
export interface PendingDb {
  chatMarketDraft: {
    create(args: any): Promise<{ id: string }>;
    findUnique(args: any): Promise<PendingRow | null>;
    findMany(args: any): Promise<any[]>;
    updateMany(args: any): Promise<{ count: number }>;
    update(args: any): Promise<unknown>;
  };
}

export class PendingActionStore {
  constructor(private readonly db: PendingDb) {}

  async create(userId: string, payload: PendingPayload, now = new Date()): Promise<{ id: string; expiresAt: Date }> {
    const expiresAt = new Date(now.getTime() + PENDING_ACTION_TTL_MS);
    const row = await this.db.chatMarketDraft.create({
      data: { chatId: pendingChatId(userId), userId, kind: PENDING_ACTION_KIND, payload, expiresAt },
      select: { id: true },
    });
    return { id: row.id, expiresAt };
  }

  /** The user's actions still waiting for a «yes», newest first (WhatsApp: the model does not keep ids between turns). */
  async waiting(userId: string, now = new Date()): Promise<Array<PendingRow & { createdAt: Date }>> {
    return this.db.chatMarketDraft.findMany({
      where: { userId, chatId: pendingChatId(userId), kind: PENDING_ACTION_KIND, postedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
  }

  async extend(id: string, userId: string, expiresAt: Date): Promise<void> {
    await this.db.chatMarketDraft.updateMany({ where: { id, userId, chatId: pendingChatId(userId), kind: PENDING_ACTION_KIND, postedAt: null }, data: { expiresAt } });
  }

  async load(id: string): Promise<PendingRow | null> {
    if (typeof id !== 'string' || !id || id.length > 64) return null;
    return this.db.chatMarketDraft.findUnique({ where: { id } });
  }

  /** One conditional UPDATE: exactly one caller wins, and only before expiry. */
  async claim(id: string, userId: string, now = new Date()): Promise<boolean> {
    const r = await this.db.chatMarketDraft.updateMany({
      where: { id, userId, chatId: pendingChatId(userId), kind: PENDING_ACTION_KIND, postedAt: null, expiresAt: { gt: now } },
      data: { postedAt: now },
    });
    return r.count === 1;
  }

  /** Execution failed: the user may tap «تأكيد» again (money paths are idempotent by action id). */
  async release(id: string): Promise<void> {
    await this.db.chatMarketDraft.update({ where: { id }, data: { postedAt: null } }).catch(() => undefined);
  }

  async markDone(id: string, resultId: string): Promise<void> {
    await this.db.chatMarketDraft.update({ where: { id }, data: { postedId: resultId.slice(0, 191) } }).catch(() => undefined);
  }

  async cancel(id: string, userId: string, now = new Date()): Promise<boolean> {
    const r = await this.db.chatMarketDraft.updateMany({
      where: { id, userId, chatId: pendingChatId(userId), kind: PENDING_ACTION_KIND, postedAt: null },
      data: { postedAt: now, postedId: CANCELLED_MARK },
    });
    return r.count === 1;
  }
}
