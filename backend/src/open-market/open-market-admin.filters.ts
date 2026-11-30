import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/**
 * Open-market moderation rules shared by the customer/trader flows
 * (open-market.service.ts) and the admin tools (open-market-admin.service.ts).
 *
 * - A hidden request is invisible to traders; its owner still sees it, with
 *   `hiddenAt` / `hiddenReason` ("hidden by moderation").
 * - A hidden offer is invisible to the customer; its trader still sees it.
 * - A muted trader gets no new requests and cannot send or update offers.
 */

/** Muted now: muted with no end date, or with an end date still ahead. */
export function isTraderMuted(
  t: { marketMutedAt: Date | null; marketMutedUntil: Date | null } | null | undefined,
  now = new Date(),
): boolean {
  if (!t?.marketMutedAt) return false;
  return !t.marketMutedUntil || t.marketMutedUntil > now;
}

/** Traders that may receive requests and send offers (not muted right now). */
export function notMutedTrader(now = new Date()): Prisma.TraderProfileWhereInput {
  return { OR: [{ marketMutedAt: null }, { marketMutedUntil: { lte: now } }] };
}

/** Traders muted right now (admin list). */
export function mutedTrader(now = new Date()): Prisma.TraderProfileWhereInput {
  return { marketMutedAt: { not: null }, OR: [{ marketMutedUntil: null }, { marketMutedUntil: { gt: now } }] };
}

/** Requests traders may see. */
export const VISIBLE_REQUEST = { hiddenAt: null } satisfies Prisma.PartRequestWhereInput;

/** Offers the customer may see. */
export const VISIBLE_OFFER = { hiddenAt: null } satisfies Prisma.PartOfferWhereInput;

type Db = {
  partRequest: { findUnique(args: any): Promise<any> };
  traderProfile: { findUnique(args: any): Promise<any> };
};

/** 404 when the request is hidden by moderation (traders never learn it exists). */
export async function assertRequestVisibleToTrader(db: Db, requestId: string): Promise<void> {
  const r = await db.partRequest.findUnique({ where: { id: requestId }, select: { hiddenAt: true } });
  if (!r || r.hiddenAt) throw new NotFoundException('Request not found');
}

/**
 * Before a trader sends or edits an offer: the request is not hidden and the
 * trader is not muted from the market.
 */
export async function assertCanOffer(db: Db, traderId: string, requestId: string, now = new Date()): Promise<void> {
  const [trader, request] = await Promise.all([
    db.traderProfile.findUnique({ where: { id: traderId }, select: { marketMutedAt: true, marketMutedUntil: true } }),
    db.partRequest.findUnique({ where: { id: requestId }, select: { hiddenAt: true } }),
  ]);
  if (!request || request.hiddenAt) throw new ConflictException('This request no longer accepts offers');
  if (isTraderMuted(trader, now)) {
    throw new ForbiddenException('Your account is paused from the open market. Contact Montra support.');
  }
}
