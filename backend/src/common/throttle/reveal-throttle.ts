import { UserThrottleRule } from './user-throttle.guard';

/**
 * One budget for every «تواصل» (contact reveal) endpoint: open-market offers,
 * «اطلب فني» offers, provider profiles and used listings/wanted replies. A
 * reveal hands out a phone number, so NEW reveals are limited per user per
 * window (each surface keeps its own bucket). Env-overridable like
 * AUTH_RATE_LIMIT:
 *   REVEAL_RATE_LIMIT        new reveals per window (default 60)
 *   REVEAL_RATE_LIMIT_TTL_MS window length          (default 1 hour)
 * Re-opening a number the same user already revealed costs nothing: the
 * guard runs the surface's `alreadyRevealed` lookup first (one indexed
 * unique-key read) and only counts when it finds no reveal. A lookup error
 * counts the request (fail closed). docs/OPERATIONS.md «Limits».
 */
export const REVEAL_DEFAULT_LIMIT = 60;
export const REVEAL_DEFAULT_TTL_MS = 3_600_000;

/** Minimal Prisma surface the lookups need (keeps this file free of PrismaService). */
export interface RevealLookupDb {
  partOfferContactReveal: { findUnique(args: any): Promise<unknown> };
  serviceContactReveal: { findUnique(args: any): Promise<unknown>; findFirst(args: any): Promise<unknown> };
  usedContactReveal: { findUnique(args: any): Promise<unknown> };
}

/** Does `userId` already hold a reveal for the route's target? `params` = route params. */
export type AlreadyRevealed = (db: RevealLookupDb, userId: string, params: Record<string, string | undefined>) => Promise<boolean>;

const exists = (p: Promise<unknown>) => p.then((r) => r != null);

/** Per-surface lookups, keyed by the bucket name the controller uses. */
export const REVEAL_LOOKUPS: Record<string, AlreadyRevealed> = {
  // POST /market/offers/:offerId/contact
  'market-reveal': (db, userId, p) =>
    p.offerId
      ? exists(db.partOfferContactReveal.findUnique({ where: { offerId_userId: { offerId: p.offerId, userId } }, select: { id: true } }))
      : Promise.resolve(false),
  // POST /service-jobs/offers/:offerId/contact
  'jobs-reveal': (db, userId, p) =>
    p.offerId
      ? exists(db.serviceContactReveal.findUnique({ where: { userId_offerId: { userId, offerId: p.offerId } }, select: { id: true } }))
      : Promise.resolve(false),
  // POST /providers/:id/contact (profile contact, reused forever by contactFromProfile)
  'services-contact': (db, userId, p) =>
    p.id
      ? exists(db.serviceContactReveal.findFirst({ where: { userId, providerId: p.id, offerId: null }, select: { id: true } }))
      : Promise.resolve(false),
  // POST /used/listings/:id/contact and POST /used/wanted/replies/:replyId/contact
  'used-reveal': (db, userId, p) => {
    if (p.replyId) {
      return exists(db.usedContactReveal.findUnique({ where: { buyerUserId_wantedReplyId: { buyerUserId: userId, wantedReplyId: p.replyId } }, select: { id: true } }));
    }
    if (p.id) {
      return exists(db.usedContactReveal.findUnique({ where: { buyerUserId_listingId: { buyerUserId: userId, listingId: p.id } }, select: { id: true } }));
    }
    return Promise.resolve(false);
  },
};

function positiveInt(v: string | undefined, fallback: number): number {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function revealThrottle(name: string, env: NodeJS.ProcessEnv = process.env): UserThrottleRule {
  const rule: UserThrottleRule = {
    limit: positiveInt(env.REVEAL_RATE_LIMIT, REVEAL_DEFAULT_LIMIT),
    ttl: positiveInt(env.REVEAL_RATE_LIMIT_TTL_MS, REVEAL_DEFAULT_TTL_MS),
    name,
  };
  const lookup = REVEAL_LOOKUPS[name];
  if (lookup) rule.skipIf = (db, userId, params) => lookup(db as RevealLookupDb, userId, params);
  return rule;
}
