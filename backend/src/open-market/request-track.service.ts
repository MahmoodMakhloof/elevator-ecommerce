import { GoneException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenMarketService } from './open-market.service';
import { hashIp } from './trader-link';
import { verifyTrackLink } from './request-track-link';

export interface TrackCaller {
  ip?: string | null;
}

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;

/**
 * The customer's tracking page («تابع عروضك بلا تسجيل»). The token only proves «this person was
 * sent the link for THIS request»; everything shown comes from the SAME OpenMarketService calls the
 * signed-in customer uses (getMyRequest / revealContact), so the masking, the moderation filter and
 * the contact-needs-an-explicit-action rule are identical. No write other than the contact reveal
 * (a deliberate tap, recorded like the app's). Never reveals more than the logged-in page.
 */
@Injectable()
export class RequestTrackService {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly market: OpenMarketService,
  ) {}

  /** 429 when one IP hammers one link (cheap, in memory, before any database work). */
  rateLimit(token: string, ip: string | null | undefined, now = Date.now()): void {
    const key = `${hashIp(ip) ?? 'none'}:${token.slice(0, 32)}`;
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
    if (recent.length >= MAX_PER_WINDOW) {
      throw new HttpException({ statusCode: 429, code: 'LINK_RATE_LIMITED', message: 'Too many attempts, try again in a minute' }, 429);
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) {
      for (const [k, v] of this.hits) if (!v.some((t) => now - t < WINDOW_MS)) this.hits.delete(k);
    }
  }

  /** Token → request + its owner; 404 for anything forged, 410 once the link or the account is gone. */
  private async resolve(token: string, who: TrackCaller, now: Date) {
    this.rateLimit(token, who.ip, now.getTime());
    const v = verifyTrackLink(token, now.getTime());
    if (v.ok === false) {
      if (v.reason === 'EXPIRED') throw new GoneException({ statusCode: 410, code: 'LINK_EXPIRED', message: 'This link has expired' });
      throw new NotFoundException({ statusCode: 404, code: 'LINK_INVALID', message: 'Invalid link' });
    }
    const r = await this.prisma.partRequest.findUnique({
      where: { id: v.requestId },
      select: { id: true, userId: true, user: { select: { isActive: true, anonymizedAt: true, isShadow: true, claimedAt: true } } },
    });
    if (!r) throw new NotFoundException({ statusCode: 404, code: 'LINK_INVALID', message: 'Invalid link' });
    if (!r.user.isActive || r.user.anonymizedAt) throw new GoneException({ statusCode: 410, code: 'LINK_EXPIRED', message: 'This link is no longer active' });
    return { requestId: r.id, userId: r.userId, claimable: r.user.isShadow && !r.user.claimedAt, expiresAt: v.expiresAt };
  }

  async view(token: string, who: TrackCaller, now = new Date()) {
    const ctx = await this.resolve(token, who, now);
    const request = await this.market.getMyRequest(ctx.userId, ctx.requestId, now);
    // One request only; the customer's own account id is not part of the page.
    const { userId: _userId, ...page } = request as Record<string, unknown>;
    return { request: page, link: { expiresAt: ctx.expiresAt.toISOString(), claimable: ctx.claimable } };
  }

  /** «اتصل بالتاجر»: the explicit tap that unmasks ONE offer's contact (same call as the app, same trader notice). */
  async reveal(token: string, offerId: string, who: TrackCaller, now = new Date()) {
    const ctx = await this.resolve(token, who, now);
    const offer = await this.prisma.partOffer.findUnique({ where: { id: offerId }, select: { requestId: true } });
    if (!offer || offer.requestId !== ctx.requestId) throw new NotFoundException({ statusCode: 404, code: 'OFFER_NOT_FOUND', message: 'Offer not found' });
    return this.market.revealContact(ctx.userId, offerId);
  }
}
