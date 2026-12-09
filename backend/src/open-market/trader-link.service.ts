import { ConflictException, GoneException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenMarketService } from './open-market.service';
import { readMarketSettings } from './market-settings';
import { SubmitOfferDto } from './dto/open-market.dto';
import { DeclineRequestDto } from './dto/seller-ops.dto';
import { LinkAction, hashIp, verifyTraderLink } from './trader-link';

export interface LinkCaller {
  ip?: string | null;
  userAgent?: string | null;
}

/** What the page needs to decide between «answer now», «edit» and «done». */
export interface LinkState {
  /** READY: nothing sent yet · EDITABLE: answered, edit window open · DONE: answered/closed for good. */
  status: 'READY' | 'EDITABLE' | 'DONE';
  repliesUsed: number;
  repliesLeft: number;
  /** When the edit window closes (EDITABLE only). */
  editUntil: string | null;
  /** The link itself stops working at this moment (token expiry or request expiry, whichever is first). */
  expiresAt: string;
  answered: 'OFFER' | 'DECLINE' | null;
}

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 40;
const WRITE_ACTIONS: LinkAction[] = ['OFFER', 'EDIT', 'DECLINE'];

/**
 * Replies by signed link (`/r/<token>`, no account). The token only proves «this person got this
 * dispatch»; everything else is decided here from the database, and the actual work is done by
 * the SAME OpenMarketService.submitOffer / declineRequest / traderGetRequest the apps call, so the
 * quota (402), daily cap, PRO rule, muted trader, seenAt stamping and notifications are identical.
 * Every call (also refused ones, once the signature is valid) leaves a row in trader_link_uses.
 */
@Injectable()
export class TraderLinkService {
  private readonly logger = new Logger(TraderLinkService.name);
  /** `ipHash:dispatchId` → request timestamps in the last minute (per process; the DB reply budget is the hard stop). */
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

  /** GET: the request exactly as a registered trader sees it (masked), plus the link state. */
  async view(token: string, who: LinkCaller, now = new Date()) {
    const ctx = await this.resolve(token, who, now, 'VIEW');
    const settings = await readMarketSettings(this.prisma);
    const state = this.state(ctx, settings, now);
    const full = await this.market.traderGetRequest(ctx.traderId, ctx.requestId, now);
    // One request only: the page never links to the batch's other items.
    const request: Record<string, unknown> = { ...full };
    delete request.batchSiblings;
    delete request.batchSize;
    await this.audit(ctx, 'VIEW', who);
    return {
      request,
      link: state,
      trader: { name: ctx.traderName, light: ctx.light },
      appUrl: settings.traderLinkAppUrl || `${process.env.FRONTEND_CLIENT_URL?.trim().replace(/\/+$/, '') || 'https://montralift.com'}/download`,
    };
  }

  async offer(token: string, dto: SubmitOfferDto, who: LinkCaller, now = new Date()) {
    const ctx = await this.resolve(token, who, now, 'OFFER');
    const settings = await readMarketSettings(this.prisma);
    const state = this.state(ctx, settings, now);
    if (state.status === 'DONE') return this.deny(ctx, 'DENIED_USED', who, 'LINK_USED', 'This link has already been used');
    const edit = !!ctx.offerAt;
    // Files come from the signed-in upload flow only; the link never accepts them.
    const clean: SubmitOfferDto = { ...dto, attachments: undefined };
    try {
      const out = await this.market.submitOffer(ctx.traderId, ctx.requestId, clean, now);
      await this.audit(ctx, edit ? 'EDIT' : 'OFFER', who);
      return { ...out, link: this.state({ ...ctx, offerAt: ctx.offerAt ?? now, used: ctx.used + 1 }, settings, now) };
    } catch (err) {
      if (err instanceof HttpException && err.getStatus() === 402) await this.audit(ctx, 'DENIED_QUOTA', who);
      throw err;
    }
  }

  async decline(token: string, dto: DeclineRequestDto, who: LinkCaller, now = new Date()) {
    const ctx = await this.resolve(token, who, now, 'DECLINE');
    const settings = await readMarketSettings(this.prisma);
    const state = this.state(ctx, settings, now);
    if (state.status === 'DONE' || ctx.offerAt) return this.deny(ctx, 'DENIED_USED', who, 'LINK_USED', 'This link has already been used');
    const out = await this.market.declineRequest(ctx.traderId, ctx.requestId, now, dto ?? {});
    await this.audit(ctx, 'DECLINE', who);
    return { ...out, link: this.state({ ...ctx, declinedAt: now, used: ctx.used + 1 }, settings, now) };
  }

  // ── internals ─────────────────────────────────────────────────────────────

  /** Token → dispatch row + everything the gates need. 404 for anything forged, 410 once it can no longer work. */
  /**
   * The business app opened `/r/<token>` as an app link: tells the SIGNED-IN trader which request
   * the link is about, so the app can show its own request screen. Only answers when the token is
   * valid and its dispatch belongs to this trader (someone else's link resolves to nothing).
   * Does not stamp «seen» or write audit rows: the request screen's own load does that.
   */
  async resolveForTrader(token: string, traderId: string): Promise<{ requestId: string }> {
    const v = verifyTraderLink(token);
    if (v.ok === false) {
      if (v.reason === 'EXPIRED') throw new GoneException({ statusCode: 410, code: 'LINK_EXPIRED', message: 'This link has expired' });
      throw new NotFoundException({ statusCode: 404, code: 'LINK_INVALID', message: 'Invalid link' });
    }
    const d = await this.prisma.partRequestDispatch.findUnique({
      where: { id: v.dispatchId },
      select: { requestId: true, traderId: true },
    });
    if (!d || d.traderId !== traderId) throw new NotFoundException({ statusCode: 404, code: 'LINK_INVALID', message: 'Invalid link' });
    return { requestId: d.requestId };
  }

  private async resolve(token: string, who: LinkCaller, now: Date, _action: LinkAction) {
    this.rateLimit(token, who.ip, now.getTime());
    const v = verifyTraderLink(token, now.getTime());
    if (v.ok === false) {
      if (v.reason === 'EXPIRED') throw new GoneException({ statusCode: 410, code: 'LINK_EXPIRED', message: 'This link has expired' });
      throw new NotFoundException({ statusCode: 404, code: 'LINK_INVALID', message: 'Invalid link' });
    }
    const d = await this.prisma.partRequestDispatch.findUnique({
      where: { id: v.dispatchId },
      select: {
        id: true,
        requestId: true,
        traderId: true,
        declinedAt: true,
        request: { select: { status: true, expiresAt: true, hiddenAt: true } },
        trader: {
          select: {
            companyName: true,
            isActive: true,
            lightAt: true,
            marketMutedAt: true,
            marketMutedUntil: true,
            anonymizedAt: true,
            user: { select: { name: true, isActive: true, anonymizedAt: true } },
          },
        },
      },
    });
    // A signed token for a row that is gone (cascade delete) is just a dead link.
    if (!d || d.trader.anonymizedAt || d.trader.user?.anonymizedAt || d.trader.isActive === false || d.trader.user?.isActive === false) {
      throw new NotFoundException({ statusCode: 404, code: 'LINK_INVALID', message: 'Invalid link' });
    }
    const ctx0 = { dispatchId: d.id, traderId: d.traderId, requestId: d.requestId };
    const req = d.request;
    if (req.hiddenAt || req.status !== 'OPEN' || req.expiresAt <= now) {
      await this.audit(ctx0, 'DENIED_CLOSED', who);
      throw new GoneException({ statusCode: 410, code: 'LINK_CLOSED', message: 'This request is closed' });
    }
    const [offer, usedRows] = await Promise.all([
      this.prisma.partOffer.findUnique({ where: { requestId_traderId: { requestId: d.requestId, traderId: d.traderId } }, select: { createdAt: true, source: true } }),
      this.prisma.traderLinkUse.count({ where: { dispatchId: d.id, action: { in: WRITE_ACTIONS } } }),
    ]);
    return {
      ...ctx0,
      traderName: d.trader.companyName || d.trader.user?.name || '',
      light: !!d.trader.lightAt,
      declinedAt: d.declinedAt,
      offerAt: offer?.createdAt ?? null,
      // Montra entered this offer for the trader (concierge): the link cannot edit it (submitOffer refuses), so it is done.
      locked: offer?.source === 'CONCIERGE',
      used: usedRows,
      linkExpiresAt: new Date(Math.min(v.expiresAt.getTime(), req.expiresAt.getTime())),
    };
  }

  private state(
    ctx: { declinedAt: Date | null; offerAt: Date | null; used: number; linkExpiresAt: Date; locked?: boolean },
    s: { traderLinkMaxReplies: number; traderLinkEditWindowMinutes: number },
    now: Date,
  ): LinkState {
    const left = Math.max(0, s.traderLinkMaxReplies - ctx.used);
    const answeredAt = ctx.offerAt ?? ctx.declinedAt;
    const base = { repliesUsed: ctx.used, repliesLeft: left, expiresAt: ctx.linkExpiresAt.toISOString(), answered: ctx.offerAt ? ('OFFER' as const) : ctx.declinedAt ? ('DECLINE' as const) : null };
    if (ctx.locked) return { ...base, status: 'DONE', editUntil: null };
    if (!answeredAt) return { ...base, status: left > 0 ? 'READY' : 'DONE', editUntil: null };
    const until = new Date(answeredAt.getTime() + s.traderLinkEditWindowMinutes * 60_000);
    if (s.traderLinkEditWindowMinutes > 0 && left > 0 && until > now) return { ...base, status: 'EDITABLE', editUntil: until.toISOString() };
    return { ...base, status: 'DONE', editUntil: null };
  }

  private async deny(ctx: { dispatchId: string; traderId: string }, action: LinkAction, who: LinkCaller, code: string, message: string): Promise<never> {
    await this.audit(ctx, action, who);
    throw new ConflictException({ statusCode: 409, code, message });
  }

  private async audit(ctx: { dispatchId: string; traderId: string }, action: LinkAction, who: LinkCaller): Promise<void> {
    try {
      await this.prisma.traderLinkUse.create({
        data: { dispatchId: ctx.dispatchId, traderId: ctx.traderId, action, ipHash: hashIp(who.ip), userAgent: who.userAgent ? who.userAgent.slice(0, 255) : null },
      });
    } catch (err) {
      // The audit must never break a reply; no token or address in the message.
      this.logger.warn(`Link audit failed (${action}): ${(err as Error).message}`);
    }
  }
}
