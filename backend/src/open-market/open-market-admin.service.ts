import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from './push.service';
import { OpenMarketDispatcher } from './open-market.dispatcher';
import { placeLabel } from './open-market.service';
import { t } from '../i18n/i18n';
import { maskText } from './contact-mask';
import { isTraderMuted, mutedTrader, notMutedTrader } from './open-market-admin.filters';
import { InviteCandidatesQueryDto } from './open-market-admin.dto';

const PLACE = {
  countryCode: true,
  city: true,
  region: { select: { id: true, nameAr: true, nameEn: true } },
  country: { select: { code: true, nameAr: true, nameEn: true } },
} satisfies Prisma.PartRequestSelect;

const DISPATCH_REQUEST = {
  id: true,
  reference: true,
  title: true,
  userId: true,
  categoryId: true,
  status: true,
  expiresAt: true,
  hiddenAt: true,
  ...PLACE,
} satisfies Prisma.PartRequestSelect;

type DispatchRequest = Prisma.PartRequestGetPayload<{ select: typeof DISPATCH_REQUEST }>;
type Target = { id: string; userId: string; user: { locale: string | null } | null };

const TRADER_ROW = {
  id: true,
  companyName: true,
  countryCode: true,
  phone: true,
  isActive: true,
  isVerified: true,
  rating: true,
  marketMutedAt: true,
  marketMutedUntil: true,
  marketMuteReason: true,
  user: { select: { name: true, loginPhone: true, phone: true } },
  interestCategories: { select: { category: { select: { id: true, name: true, nameAr: true } } } },
  servedCountries: { select: { countryCode: true } },
} satisfies Prisma.TraderProfileSelect;

/**
 * Admin moderation of the open market: hide/unhide requests and offers, close
 * a request, mute traders, send a request again or to hand-picked traders.
 */
@Injectable()
export class OpenMarketAdminService {
  private readonly logger = new Logger(OpenMarketAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly dispatcher: OpenMarketDispatcher,
  ) {}

  // ── requests ──────────────────────────────────────────────────────────────

  async hideRequest(id: string, adminId: string, reason: string, now = new Date()) {
    await this.mustFindRequest(id);
    await this.prisma.partRequest.update({
      where: { id },
      data: { hiddenAt: now, hiddenReason: reason, hiddenById: adminId },
    });
    return { id, hidden: true, hiddenAt: now, hiddenReason: reason };
  }

  async unhideRequest(id: string) {
    await this.mustFindRequest(id);
    await this.prisma.partRequest.update({ where: { id }, data: { hiddenAt: null, hiddenReason: null, hiddenById: null } });
    return { id, hidden: false };
  }

  /** Stops offers on an open request (the customer can no longer receive offers). */
  async closeRequest(id: string, adminId: string, reason: string | undefined, now = new Date()) {
    const r = await this.prisma.partRequest.updateMany({
      where: { id, status: 'OPEN' },
      data: { status: 'CLOSED', closedAt: now },
    });
    if (r.count !== 1) throw new NotFoundException('Open request not found');
    this.logger.log(`Request ${id} closed by admin ${adminId}${reason ? `: ${reason}` : ''}`);
    return { id, status: 'CLOSED' as const };
  }

  // ── offers ────────────────────────────────────────────────────────────────

  async hideOffer(id: string, adminId: string, reason: string, now = new Date()) {
    const offer = await this.prisma.partOffer.findUnique({ where: { id }, select: { id: true } });
    if (!offer) throw new NotFoundException('Offer not found');
    await this.prisma.partOffer.update({ where: { id }, data: { hiddenAt: now, hiddenReason: reason, hiddenById: adminId } });
    return { id, hidden: true, hiddenAt: now, hiddenReason: reason };
  }

  async unhideOffer(id: string) {
    const offer = await this.prisma.partOffer.findUnique({ where: { id }, select: { id: true } });
    if (!offer) throw new NotFoundException('Offer not found');
    await this.prisma.partOffer.update({ where: { id }, data: { hiddenAt: null, hiddenReason: null, hiddenById: null } });
    return { id, hidden: false };
  }

  // ── traders ───────────────────────────────────────────────────────────────

  async muteTrader(traderId: string, adminId: string, reason: string, until: string | undefined, now = new Date()) {
    const untilDate = until ? new Date(until) : null;
    if (untilDate && untilDate <= now) throw new BadRequestException('The end date must be in the future');
    const trader = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { id: true } });
    if (!trader) throw new NotFoundException('Trader not found');
    await this.prisma.traderProfile.update({
      where: { id: traderId },
      data: { marketMutedAt: now, marketMutedUntil: untilDate, marketMuteReason: reason, marketMutedById: adminId },
    });
    return { traderId, muted: true, mutedAt: now, until: untilDate, reason };
  }

  async unmuteTrader(traderId: string) {
    const trader = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { id: true } });
    if (!trader) throw new NotFoundException('Trader not found');
    await this.prisma.traderProfile.update({
      where: { id: traderId },
      data: { marketMutedAt: null, marketMutedUntil: null, marketMuteReason: null, marketMutedById: null },
    });
    return { traderId, muted: false };
  }

  async mutedTraders(countryCode?: string, now = new Date()) {
    return this.prisma.traderProfile.findMany({
      where: { ...mutedTrader(now), ...(countryCode ? { countryCode } : {}) },
      orderBy: { marketMutedAt: 'desc' },
      take: 200,
      select: TRADER_ROW,
    });
  }

  // ── dispatch ──────────────────────────────────────────────────────────────

  /**
   * Sends an open request again: traders who match it now (new categories,
   * new export countries, unmuted) get it like a new request (through the
   * dispatcher: in-app + push, then the usual WhatsApp fallback), and traders
   * who got it but never opened it get one more push.
   */
  async redispatch(requestId: string, adminId: string, now = new Date()) {
    const request = await this.openRequest(requestId, now);
    const [matching, already] = await Promise.all([
      this.dispatcher.matchTraders(
        { id: request.id, userId: request.userId, categoryId: request.categoryId, countryCode: request.countryCode },
        now,
      ),
      this.prisma.partRequestDispatch.findMany({
        where: { requestId },
        select: { traderId: true, seenAt: true, declinedAt: true },
      }),
    ]);
    const dispatched = new Set(already.map((d) => d.traderId));
    const fresh = matching.filter((id) => !dispatched.has(id));
    if (fresh.length) {
      await this.prisma.partRequestDispatch.createMany({
        data: fresh.map((traderId) => ({ requestId, traderId, notifyPending: true })),
        skipDuplicates: true,
      });
      this.dispatcher.kick();
    }

    const unseenIds = already.filter((d) => !d.seenAt && !d.declinedAt).map((d) => d.traderId);
    const unseen = unseenIds.length
      ? await this.prisma.traderProfile.findMany({
          where: { id: { in: unseenIds }, isActive: true, AND: [notMutedTrader(now)] },
          select: { id: true, userId: true, user: { select: { locale: true } } },
        })
      : [];
    await this.pushAndStamp(request, unseen, now);
    await this.prisma.partRequest.update({ where: { id: requestId }, data: { redispatchedAt: now } });
    this.logger.log(`Request ${requestId} re-dispatched by admin ${adminId}: ${fresh.length} new, ${unseen.length} reminded`);
    return { newTraders: fresh.length, reminded: unseen.length };
  }

  /** Traders an admin can hand-pick for a request, with whether they already got it. */
  async inviteCandidates(requestId: string, q: InviteCandidatesQueryDto, now = new Date()) {
    const request = await this.mustFindRequest(requestId);
    const search = q.search?.trim();
    const where: Prisma.TraderProfileWhereInput = {
      isActive: true,
      user: { isActive: true },
      userId: { not: request.userId },
      ...(q.countryCode
        ? { OR: [{ countryCode: q.countryCode }, { servedCountries: { some: { countryCode: q.countryCode } } }] }
        : {}),
      ...(q.categoryId ? { interestCategories: { some: { categoryId: q.categoryId } } } : {}),
      AND: [
        notMutedTrader(now),
        ...(search
          ? [
              {
                OR: [
                  { companyName: { contains: search } },
                  { phone: { contains: search } },
                  { whatsappPhone: { contains: search } },
                  { user: { name: { contains: search } } },
                  { user: { loginPhone: { contains: search } } },
                  { user: { phone: { contains: search } } },
                ],
              },
            ]
          : []),
      ],
    };
    const rows = await this.prisma.traderProfile.findMany({
      where,
      orderBy: [{ isVerified: 'desc' }, { rating: 'desc' }],
      take: q.limit ?? 20,
      select: { ...TRADER_ROW, partRequestDispatches: { where: { requestId }, select: { id: true } } },
    });
    return rows.map(({ partRequestDispatches, interestCategories, servedCountries, ...tr }) => ({
      ...tr,
      categories: interestCategories.map((c) => c.category),
      exportsTo: servedCountries.map((c) => c.countryCode),
      alreadyDispatched: partRequestDispatches.length > 0,
    }));
  }

  /**
   * Sends a request to hand-picked traders, whatever their categories or
   * country (the admin knows who stocks it). Muted traders are skipped.
   */
  async invite(requestId: string, traderIds: string[], adminId: string, now = new Date()) {
    const request = await this.openRequest(requestId, now);
    const ids = [...new Set(traderIds)];
    const traders = await this.prisma.traderProfile.findMany({
      where: { id: { in: ids }, isActive: true, user: { isActive: true }, userId: { not: request.userId } },
      select: {
        id: true,
        userId: true,
        marketMutedAt: true,
        marketMutedUntil: true,
        user: { select: { locale: true } },
        partRequestDispatches: { where: { requestId }, select: { id: true } },
      },
    });
    const eligible = traders.filter((tr) => !isTraderMuted(tr, now) && tr.partRequestDispatches.length === 0);
    if (eligible.length) {
      // The dispatcher sends the in-app notice and the push, then the WhatsApp fallback applies.
      await this.prisma.partRequestDispatch.createMany({
        data: eligible.map((tr) => ({ requestId, traderId: tr.id, invitedById: adminId, notifyPending: true })),
        skipDuplicates: true,
      });
      this.dispatcher.kick();
    }
    return {
      invited: eligible.length,
      skipped: ids.length - eligible.length,
    };
  }

  // ── helpers ───────────────────────────────────────────────────────────────

  private async mustFindRequest(id: string) {
    const r = await this.prisma.partRequest.findUnique({ where: { id }, select: DISPATCH_REQUEST });
    if (!r) throw new NotFoundException('Request not found');
    return r;
  }

  private async openRequest(id: string, now: Date): Promise<DispatchRequest> {
    const r = await this.mustFindRequest(id);
    if (r.status !== 'OPEN' || r.expiresAt <= now) throw new ConflictException('This request no longer accepts offers');
    if (r.hiddenAt) throw new ConflictException('The request is hidden by moderation; unhide it first');
    return r;
  }

  private texts(request: DispatchRequest, locale: string) {
    return {
      title: t(locale, 'market.newRequest.title'),
      // Traders never see the customer's typed contact details before they reveal (contact-mask.ts).
      body: t(locale, 'market.newRequest.body', {
        title: maskText(request.title, t(locale, 'market.contactHidden')) ?? '',
        place: placeLabel(request, locale),
      }),
    };
  }

  private async pushAndStamp(request: DispatchRequest, traders: Target[], now: Date) {
    if (!traders.length) return;
    const reached = await this.push.sendToUsers(
      traders.map((tr) => tr.userId),
      (locale) => ({ ...this.texts(request, locale), data: { screen: 'trader-request', id: request.id } }),
    );
    const pushed = traders.filter((tr) => reached.has(tr.userId)).map((tr) => tr.id);
    if (pushed.length) {
      await this.prisma.partRequestDispatch.updateMany({
        where: { requestId: request.id, traderId: { in: pushed } },
        data: { pushSentAt: now },
      });
    }
  }
}
