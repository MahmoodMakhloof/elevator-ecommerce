import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PushService } from './push.service';
import {
  AdminPartRequestQueryDto,
  CreatePartRequestDto,
  ListQueryDto,
  RateOfferDto,
  SubmitOfferDto,
  TraderInboxQueryDto,
} from './dto/open-market.dto';
import {
  REQUEST_TTL_MS,
  cleanOptions,
  displayPhone,
  minPrice,
  newRequestReference,
  offerValidUntil,
} from './open-market.util';

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

/** What a customer sees of a trader before and after tapping "contact". */
const TRADER_PUBLIC = {
  id: true,
  companyName: true,
  logo: true,
  rating: true,
  isVerified: true,
  governorate: true,
  city: true,
} satisfies Prisma.TraderProfileSelect;

/**
 * The open market: customers post part requests, interested traders answer
 * with offers, the customer compares and contacts the one they like. Montra
 * stays out of the deal; it only routes, notifies and keeps the record.
 */
@Injectable()
export class OpenMarketService {
  private readonly logger = new Logger(OpenMarketService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly push: PushService,
  ) {}

  // ── customer ──────────────────────────────────────────────────────────────

  async createRequest(userId: string, dto: CreatePartRequestDto, now = new Date()) {
    if (dto.categoryId) {
      const cat = await this.prisma.category.findFirst({ where: { id: dto.categoryId, isActive: true }, select: { id: true } });
      if (!cat) throw new BadRequestException('Unknown category');
    }
    if (!dto.images?.length && !dto.description && !dto.voiceNoteUrl && dto.title.length < 5) {
      throw new BadRequestException('Add a photo, a voice note or a short description so traders know what you need');
    }

    let request: { id: string; reference: string; title: string; governorate: string; categoryId: string | null } | null = null;
    for (let attempt = 0; attempt < 5 && !request; attempt++) {
      try {
        request = await this.prisma.partRequest.create({
          data: {
            reference: newRequestReference(),
            userId,
            categoryId: dto.categoryId ?? null,
            title: dto.title,
            description: dto.description ?? null,
            images: dto.images?.length ? dto.images : undefined,
            voiceNoteUrl: dto.voiceNoteUrl ?? null,
            brand: dto.brand ?? null,
            specs: dto.specs ? (dto.specs as unknown as Prisma.InputJsonValue) : undefined,
            quantity: dto.quantity ?? 1,
            governorate: dto.governorate,
            city: dto.city ?? null,
            source: dto.source ?? 'APP',
            expiresAt: new Date(now.getTime() + REQUEST_TTL_MS),
          },
          select: { id: true, reference: true, title: true, governorate: true, categoryId: true },
        });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    if (!request) throw new ConflictException('Could not create the request, please retry');

    const traders = await this.dispatch(request, userId);
    return { ...request, tradersNotified: traders };
  }

  /**
   * Tells every interested, active trader about a new request: a dispatch row
   * each (drives the WhatsApp fallback and the reminder), an in-app
   * notification, and a push to their devices. Returns how many were told.
   */
  private async dispatch(
    request: { id: string; reference: string; title: string; governorate: string; categoryId: string | null },
    requesterId: string,
  ): Promise<number> {
    let categoryIds: string[] | null = null;
    if (request.categoryId) {
      const cat = await this.prisma.category.findUnique({
        where: { id: request.categoryId },
        select: { id: true, parentId: true },
      });
      // A trader interested in the parent category gets its sub-categories too.
      categoryIds = [request.categoryId, ...(cat?.parentId ? [cat.parentId] : [])];
    }
    const traders = await this.prisma.traderProfile.findMany({
      where: {
        isActive: true,
        userId: { not: requesterId },
        user: { isActive: true },
        // No category: everyone who opted in to anything sees it (the market is small).
        interestCategories: categoryIds ? { some: { categoryId: { in: categoryIds } } } : { some: {} },
      },
      select: { id: true, userId: true },
    });
    if (!traders.length) return 0;

    await this.prisma.partRequestDispatch.createMany({
      data: traders.map((t) => ({ requestId: request.id, traderId: t.id })),
      skipDuplicates: true,
    });

    const title = 'طلب قطعة جديد';
    const message = `${request.title} — ${request.governorate}`;
    for (const t of traders) {
      await this.notifications
        .create({
          traderId: t.id,
          type: 'PART_REQUEST_NEW',
          title,
          message,
          link: `/dashboard/market/${request.id}`,
          metadata: { partRequestId: request.id, reference: request.reference },
        })
        .catch((err) => this.logger.warn(`In-app notice failed for trader ${t.id}: ${(err as Error).message}`));
    }

    const reached = await this.push.sendToUsers(
      traders.map((t) => t.userId),
      { title, body: message, data: { screen: 'trader-request', id: request.id } },
    );
    const pushed = traders.filter((t) => reached.has(t.userId)).map((t) => t.id);
    if (pushed.length) {
      await this.prisma.partRequestDispatch.updateMany({
        where: { requestId: request.id, traderId: { in: pushed } },
        data: { pushSentAt: new Date() },
      });
    }
    return traders.length;
  }

  async listMyRequests(userId: string, q: ListQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where: Prisma.PartRequestWhereInput = { userId };
    const [items, total] = await Promise.all([
      this.prisma.partRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          reference: true,
          title: true,
          images: true,
          status: true,
          offersCount: true,
          expiresAt: true,
          createdAt: true,
          offers: {
            where: { status: 'ACTIVE' },
            orderBy: { minPrice: 'asc' },
            take: 1,
            select: { minPrice: true, currency: true },
          },
        },
      }),
      this.prisma.partRequest.count({ where }),
    ]);
    return {
      items: items.map(({ offers, ...r }) => ({ ...r, bestPrice: offers[0]?.minPrice ?? null })),
      total,
      page,
      limit,
    };
  }

  async getMyRequest(userId: string, id: string) {
    const request = await this.prisma.partRequest.findFirst({
      where: { id, userId },
      include: {
        category: { select: { id: true, name: true, nameAr: true } },
        offers: {
          where: { status: { in: ['ACTIVE', 'EXPIRED'] } },
          orderBy: [{ status: 'asc' }, { minPrice: 'asc' }],
          include: {
            trader: { select: TRADER_PUBLIC },
            reveals: { where: { userId }, select: { createdAt: true } },
            reviews: { where: { userId }, select: { rating: true, comment: true } },
          },
        },
      },
    });
    if (!request) throw new NotFoundException('Request not found');
    return {
      ...request,
      offers: request.offers.map(({ reveals, reviews, ...o }) => ({
        ...o,
        contacted: reveals.length > 0,
        myReview: reviews[0] ?? null,
      })),
    };
  }

  /** "Contact the trader": the trader's numbers, and the record that this offer won the customer's attention. */
  async revealContact(userId: string, offerId: string) {
    const offer = await this.prisma.partOffer.findUnique({
      where: { id: offerId },
      include: {
        request: { select: { userId: true } },
        trader: {
          select: {
            ...TRADER_PUBLIC,
            phone: true,
            whatsappPhone: true,
            address: true,
            user: { select: { loginPhone: true, phone: true } },
          },
        },
      },
    });
    if (!offer || offer.request.userId !== userId) throw new NotFoundException('Offer not found');

    await this.prisma.partOfferContactReveal
      .create({ data: { offerId, userId } })
      .catch((err) => {
        if (!isUniqueViolation(err)) throw err;
      });

    const t = offer.trader;
    const phone = displayPhone(t.phone, t.user?.loginPhone, t.user?.phone);
    const whatsapp = displayPhone(t.whatsappPhone, t.phone, t.user?.loginPhone, t.user?.phone);
    return {
      trader: { id: t.id, companyName: t.companyName, logo: t.logo, rating: t.rating, isVerified: t.isVerified, address: t.address },
      phone,
      whatsapp,
      whatsappUrl: whatsapp ? `https://wa.me/20${whatsapp.replace(/^0/, '')}` : null,
    };
  }

  async closeRequest(userId: string, id: string, status: 'CLOSED' | 'CANCELLED', now = new Date()) {
    const r = await this.prisma.partRequest.updateMany({
      where: { id, userId, status: 'OPEN' },
      data: { status, closedAt: now },
    });
    if (r.count !== 1) throw new NotFoundException('Open request not found');
    return { id, status };
  }

  /** Rates the trader of an offer the customer contacted. One review per offer. */
  async rateOffer(userId: string, offerId: string, dto: RateOfferDto) {
    const reveal = await this.prisma.partOfferContactReveal.findUnique({
      where: { offerId_userId: { offerId, userId } },
      include: { offer: { select: { traderId: true } } },
    });
    if (!reveal) throw new ForbiddenException('You can rate a trader after contacting them');
    try {
      await this.prisma.review.create({
        data: {
          userId,
          traderId: reveal.offer.traderId,
          partOfferId: offerId,
          rating: dto.rating,
          comment: dto.comment ?? null,
          isVerified: true,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException('You already rated this offer');
      throw err;
    }
    await this.refreshTraderRating(reveal.offer.traderId).catch((err) =>
      this.logger.warn(`Trader rating refresh failed: ${(err as Error).message}`),
    );
    return { rated: true };
  }

  private async refreshTraderRating(traderId: string) {
    const agg = await this.prisma.review.aggregate({ where: { traderId }, _avg: { rating: true } });
    await this.prisma.traderProfile.update({ where: { id: traderId }, data: { rating: agg._avg.rating ?? 0 } });
  }

  // ── trader ────────────────────────────────────────────────────────────────

  async traderIdFor(userId: string): Promise<string> {
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId }, select: { id: true, isActive: true } });
    if (!trader || !trader.isActive) throw new NotFoundException('Trader profile not found');
    return trader.id;
  }

  async getTraderCategories(traderId: string) {
    const rows = await this.prisma.traderCategory.findMany({
      where: { traderId },
      select: { category: { select: { id: true, name: true, nameAr: true, parentId: true } } },
    });
    return rows.map((r) => r.category);
  }

  async setTraderCategories(traderId: string, categoryIds: string[]) {
    const ids = [...new Set(categoryIds)];
    const valid = await this.prisma.category.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true } });
    if (valid.length !== ids.length) throw new BadRequestException('Unknown category');
    await this.prisma.$transaction([
      this.prisma.traderCategory.deleteMany({ where: { traderId, categoryId: { notIn: ids } } }),
      this.prisma.traderCategory.createMany({
        data: ids.map((categoryId) => ({ traderId, categoryId })),
        skipDuplicates: true,
      }),
    ]);
    return this.getTraderCategories(traderId);
  }

  /** Open requests sent to this trader, newest first, with whether they already offered. */
  async traderInbox(traderId: string, q: TraderInboxQueryDto, now = new Date()) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where: Prisma.PartRequestDispatchWhereInput = {
      traderId,
      declinedAt: null,
      request: {
        status: 'OPEN',
        expiresAt: { gt: now },
        offers: q.tab === 'offered' ? { some: { traderId } } : q.tab === 'new' ? { none: { traderId } } : undefined,
      },
    };
    const [rows, total] = await Promise.all([
      this.prisma.partRequestDispatch.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          seenAt: true,
          request: {
            select: {
              id: true,
              reference: true,
              title: true,
              images: true,
              brand: true,
              quantity: true,
              governorate: true,
              city: true,
              offersCount: true,
              expiresAt: true,
              createdAt: true,
              offers: { where: { traderId }, select: { id: true, minPrice: true, status: true } },
            },
          },
        },
      }),
      this.prisma.partRequestDispatch.count({ where }),
    ]);
    return {
      items: rows.map(({ seenAt, request: { offers, ...r } }) => ({ ...r, seen: !!seenAt, myOffer: offers[0] ?? null })),
      total,
      page,
      limit,
    };
  }

  /**
   * One request as a trader sees it (never the customer's identity or phone).
   * Opening it marks the dispatch seen, which cancels the WhatsApp fallback.
   */
  async traderGetRequest(traderId: string, id: string, now = new Date()) {
    const dispatch = await this.prisma.partRequestDispatch.findUnique({
      where: { requestId_traderId: { requestId: id, traderId } },
      select: { seenAt: true },
    });
    if (!dispatch) throw new NotFoundException('Request not found');
    if (!dispatch.seenAt) {
      await this.prisma.partRequestDispatch.update({
        where: { requestId_traderId: { requestId: id, traderId } },
        data: { seenAt: now },
      });
    }
    const request = await this.prisma.partRequest.findUnique({
      where: { id },
      select: {
        id: true,
        reference: true,
        title: true,
        description: true,
        images: true,
        voiceNoteUrl: true,
        brand: true,
        specs: true,
        quantity: true,
        governorate: true,
        city: true,
        status: true,
        offersCount: true,
        expiresAt: true,
        createdAt: true,
        category: { select: { id: true, name: true, nameAr: true } },
        offers: { where: { traderId } },
      },
    });
    if (!request) throw new NotFoundException('Request not found');
    const { offers, ...rest } = request;
    return { ...rest, myOffer: offers[0] ?? null };
  }

  async submitOffer(traderId: string, requestId: string, dto: SubmitOfferDto, now = new Date()) {
    const dispatch = await this.prisma.partRequestDispatch.findUnique({
      where: { requestId_traderId: { requestId, traderId } },
      include: { request: { select: { id: true, userId: true, status: true, expiresAt: true, title: true } } },
    });
    if (!dispatch) throw new NotFoundException('Request not found');
    const req = dispatch.request;
    if (req.status !== 'OPEN' || req.expiresAt <= now) throw new ConflictException('This request no longer accepts offers');

    const options = cleanOptions(dto.options);
    if (!options.length) throw new BadRequestException('Add at least one price');
    const data = {
      options: options as unknown as Prisma.InputJsonValue,
      minPrice: minPrice(options),
      isAgent: dto.isAgent ?? null,
      origin: dto.origin ?? null,
      warrantyMonths: dto.warrantyMonths ?? null,
      deliveryDays: dto.deliveryDays ?? null,
      note: dto.note ?? null,
      validUntil: offerValidUntil(dto.validUntil, now),
      status: 'ACTIVE' as const,
    };

    const existing = await this.prisma.partOffer.findUnique({
      where: { requestId_traderId: { requestId, traderId } },
      select: { id: true, status: true },
    });
    let offer;
    if (existing) {
      offer = await this.prisma.partOffer.update({ where: { id: existing.id }, data });
      // Re-activating a withdrawn/expired offer counts it again.
      if (existing.status !== 'ACTIVE') {
        await this.prisma.partRequest.update({ where: { id: requestId }, data: { offersCount: { increment: 1 } } });
      }
    } else {
      try {
        offer = await this.prisma.$transaction(async (tx) => {
          const created = await tx.partOffer.create({ data: { ...data, requestId, traderId } });
          await tx.partRequest.update({ where: { id: requestId }, data: { offersCount: { increment: 1 } } });
          return created;
        });
      } catch (err) {
        if (isUniqueViolation(err)) throw new ConflictException('You already sent an offer; edit it instead');
        throw err;
      }
    }
    await this.prisma.partRequestDispatch.update({
      where: { requestId_traderId: { requestId, traderId } },
      data: { seenAt: dispatch.seenAt ?? now, declinedAt: null },
    });

    // The customer hears right away on the app (free); WhatsApp is batched by the scheduler.
    if (!existing || existing.status !== 'ACTIVE') {
      const notified = await this.push.sendToUsers([req.userId], {
        title: 'وصلك عرض سعر جديد',
        body: `${req.title} — من ${options.length > 1 ? `${options.length} أسعار` : 'تاجر'}، بداية من ${minPrice(options).toLocaleString('en-US')} ج.م`,
        data: { screen: 'request', id: requestId },
      });
      await this.notifications
        .create({
          userId: req.userId,
          type: 'PART_OFFER_RECEIVED',
          title: 'وصلك عرض سعر جديد',
          message: req.title,
          link: `/market/requests/${requestId}`,
          metadata: { partRequestId: requestId, offerId: offer.id },
        })
        .catch(() => undefined);
      if (notified.has(req.userId)) {
        // Counted as announced so the WhatsApp batch skips it.
        await this.prisma.partRequest.update({
          where: { id: requestId },
          data: { offersNotified: { increment: 1 }, lastCustomerNoticeAt: now },
        });
      }
    }
    return offer;
  }

  async withdrawOffer(traderId: string, requestId: string) {
    const offer = await this.prisma.partOffer.findUnique({
      where: { requestId_traderId: { requestId, traderId } },
      select: { id: true, status: true },
    });
    if (!offer || offer.status !== 'ACTIVE') throw new NotFoundException('Active offer not found');
    const [, r] = await this.prisma.$transaction([
      this.prisma.partOffer.update({ where: { id: offer.id }, data: { status: 'WITHDRAWN' } }),
      this.prisma.partRequest.update({
        where: { id: requestId },
        data: { offersCount: { decrement: 1 } },
        select: { offersCount: true, offersNotified: true },
      }),
    ]);
    if (r.offersNotified > r.offersCount) {
      // Keep "announced" ≤ active, so the next new offer is announced again.
      await this.prisma.partRequest.update({ where: { id: requestId }, data: { offersNotified: Math.max(0, r.offersCount) } });
    }
    return { withdrawn: true };
  }

  /** "Not available": hides the request and stops the reminder. */
  async declineRequest(traderId: string, requestId: string, now = new Date()) {
    const r = await this.prisma.partRequestDispatch.updateMany({
      where: { requestId, traderId },
      data: { declinedAt: now, seenAt: now },
    });
    if (r.count !== 1) throw new NotFoundException('Request not found');
    return { declined: true };
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList(q: AdminPartRequestQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.PartRequestWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.noOffers ? { status: 'OPEN', offersCount: 0 } : {}),
      ...(q.search
        ? {
            OR: [
              { reference: { contains: q.search } },
              { title: { contains: q.search } },
              { user: { loginPhone: { contains: q.search } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.partRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, name: true, loginPhone: true, phone: true } },
          category: { select: { id: true, name: true, nameAr: true } },
          _count: { select: { dispatches: true } },
        },
      }),
      this.prisma.partRequest.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async adminGet(id: string) {
    const request = await this.prisma.partRequest.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, loginPhone: true, phone: true } },
        category: { select: { id: true, name: true, nameAr: true } },
        offers: { include: { trader: { select: TRADER_PUBLIC }, reveals: true, reviews: true } },
        dispatches: { include: { trader: { select: { id: true, companyName: true } } } },
      },
    });
    if (!request) throw new NotFoundException('Request not found');
    return request;
  }
}
