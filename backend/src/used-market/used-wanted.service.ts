import { BadRequestException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { maskText } from '../open-market/contact-mask';
import { bestPhone } from '../open-market/open-market.util';
import { waLink } from '../common/phone/international-phone';
import { marketLimits, rateableAt } from '../open-market/market-policy';
import { t } from '../i18n/i18n';
import { BrowseWantedDto, CreateWantedDto, PageDto, WantedReplyDto } from './dto/used-market.dto';
import { DAY_MS, LIVE_STATUSES, SellerCandidate, expiresAtFrom, makeReference, matchWantedSellers, replyListingOk, sellerMuted } from './used-policy';
import { UsedMarketService } from './used-market.service';
import { isUniqueViolation, notifyUsed, toNum, usedError } from './used-market.util';

type WantedRow = Prisma.UsedWantedAdGetPayload<{}>;

/**
 * «مطلوب»: a buyer describes what they look for; matching sellers (country +
 * category, see matchWantedSellers) get an in-app notice mirrored as a
 * push (no WhatsApp: no approved template fits). Sellers reply by pointing to
 * one of their live listings or a short note; the buyer reveals the replier's
 * contact («تواصل», recorded like a listing reveal) and may rate them.
 */
@Injectable()
export class UsedWantedService {
  private readonly logger = new Logger(UsedWantedService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly market: UsedMarketService,
  ) {}

  private async locale(userId: string) {
    return (await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }))?.locale ?? 'ar';
  }

  private view(w: WantedRow, mine: boolean, placeholder: string, extra: Record<string, unknown> = {}) {
    return {
      id: w.id,
      reference: w.reference,
      title: mine ? w.title : maskText(w.title, placeholder) ?? w.title,
      description: mine ? w.description : maskText(w.description, placeholder),
      categoryId: w.categoryId,
      category: (w as WantedRow & { category?: unknown }).category ?? null,
      brand: mine ? w.brand : maskText(w.brand, placeholder),
      maxBudget: toNum(w.maxBudget),
      currency: w.currency,
      countryCode: w.countryCode,
      regionId: w.regionId,
      status: w.status,
      expiresAt: w.expiresAt,
      createdAt: w.createdAt,
      isMine: mine,
      ...(mine ? { notifiedCount: w.notifiedCount, hiddenAt: w.hiddenAt, hiddenReason: w.hiddenReason } : {}),
      ...extra,
    };
  }

  async create(userId: string, dto: CreateWantedDto, now = new Date()) {
    const [settings, locale] = await Promise.all([this.market.settings(), this.locale(userId)]);
    if (!settings.enabled) throw usedError(HttpStatus.FORBIDDEN, 'USED_DISABLED', locale, 'used.err.disabled');
    const country = await this.prisma.country.findUnique({ where: { code: dto.countryCode }, select: { code: true, isEnabled: true, currency: true, currencyDecimals: true } });
    if (!country?.isEnabled) throw usedError(HttpStatus.BAD_REQUEST, 'COUNTRY_NOT_AVAILABLE', locale, 'used.err.country');
    if (dto.regionId) {
      const r = await this.prisma.region.findUnique({ where: { id: dto.regionId }, select: { countryCode: true } });
      if (!r || r.countryCode !== dto.countryCode) throw new BadRequestException('Region is not in this country');
    }
    if (dto.categoryId && !(await this.prisma.usedCategory.findFirst({ where: { id: dto.categoryId, isActive: true }, select: { id: true } }))) {
      throw new BadRequestException('Unknown category');
    }
    const open = await this.prisma.usedWantedAd.count({ where: { buyerUserId: userId, status: 'OPEN', expiresAt: { gt: now } } });
    if (open >= settings.wantedMaxOpen) throw usedError(HttpStatus.TOO_MANY_REQUESTS, 'USED_WANTED_CAP', locale, 'used.err.wantedCap', { limit: settings.wantedMaxOpen });
    const f = 10 ** country.currencyDecimals;
    let row: WantedRow | null = null;
    for (let i = 0; i < 5 && !row; i++) {
      try {
        row = await this.prisma.usedWantedAd.create({
          data: {
            reference: makeReference('UW'),
            buyerUserId: userId,
            title: dto.title,
            description: dto.description ?? null,
            categoryId: dto.categoryId ?? null,
            brand: dto.brand ?? null,
            maxBudget: dto.maxBudget != null && dto.maxBudget > 0 ? Math.round(dto.maxBudget * f) / f : null,
            currency: country.currency,
            countryCode: country.code,
            regionId: dto.regionId ?? null,
            expiresAt: expiresAtFrom(now, settings.wantedDays),
          },
        });
      } catch (err) {
        if (!isUniqueViolation(err) || i === 4) throw err;
      }
    }
    // Off the request path: the buyer does not wait for the fan-out.
    void this.announce(row!.id).catch((err) => this.logger.warn(`Wanted ${row!.id} announce failed: ${(err as Error).message}`));
    return this.view(row!, true, t(locale, 'market.contactHidden'), { repliesCount: 0 });
  }

  /** Candidate sellers in a country: accounts with live listings there, with the categories of those listings. */
  async candidates(countryCode: string, now = new Date()): Promise<SellerCandidate[]> {
    const [groups, muted] = await Promise.all([
      this.prisma.usedListing.groupBy({
        by: ['sellerUserId', 'categoryId'],
        where: { countryCode, status: { in: LIVE_STATUSES }, removedAt: null, hiddenAt: null, fraudAt: null },
        _count: { _all: true },
      }),
      this.prisma.usedSeller.findMany({ where: { mutedAt: { not: null } }, select: { userId: true, mutedAt: true, mutedUntil: true } }),
    ]);
    const map = new Map<string, SellerCandidate>();
    for (const g of groups) {
      let c = map.get(g.sellerUserId);
      if (!c) {
        c = { userId: g.sellerUserId, countries: [countryCode], categoryIds: [], verified: false, rating: 0, muted: false };
        map.set(g.sellerUserId, c);
      }
      if (!c.categoryIds.includes(g.categoryId)) c.categoryIds.push(g.categoryId);
    }
    const mutedRows = new Map(muted.map((m) => [m.userId, m]));
    const [stats, badges] = await Promise.all([
      this.prisma.usedSeller.findMany({ where: { userId: { in: [...map.keys()] } }, select: { userId: true, rating: true } }),
      this.market.sellers([...map.keys()], now),
    ]);
    for (const s of stats) map.get(s.userId)!.rating = s.rating;
    for (const c of map.values()) {
      c.muted = sellerMuted(mutedRows.get(c.userId), now);
      c.verified = !!badges.get(c.userId)?.verified;
    }
    return [...map.values()];
  }

  /** Notifies the matching sellers once (notifiedAt). */
  async announce(id: string, now = new Date()) {
    const w = await this.prisma.usedWantedAd.findUnique({ where: { id } });
    if (!w || w.notifiedAt || w.status !== 'OPEN' || w.hiddenAt) return 0;
    const settings = await this.market.settings();
    const ids = matchWantedSellers(
      { buyerUserId: w.buyerUserId, countryCode: w.countryCode, categoryId: w.categoryId },
      await this.candidates(w.countryCode, now),
      settings.wantedNotifyMax,
    );
    const claimed = await this.prisma.usedWantedAd.updateMany({ where: { id, notifiedAt: null }, data: { notifiedAt: now, notifiedCount: ids.length } });
    if (claimed.count !== 1) return 0;
    // Sellers see the buyer's title masked, as in the ad itself (contacts only through «تواصل»).
    const title = maskText(w.title) ?? w.title;
    for (const userId of ids) {
      await notifyUsed(this.prisma, userId, 'wantedMatch', { title, reference: w.reference }, { wantedId: w.id });
    }
    return ids.length;
  }

  /** What the viewer sells: categories and countries of their live listings. */
  private async myProfile(userId: string) {
    const groups = await this.prisma.usedListing.groupBy({
      by: ['categoryId', 'countryCode'],
      where: { sellerUserId: userId, status: { in: LIVE_STATUSES }, removedAt: null },
      _count: { _all: true },
    });
    return { categoryIds: [...new Set(groups.map((g) => g.categoryId))], countries: [...new Set(groups.map((g) => g.countryCode))] };
  }

  /** GET /used/wanted: open ads (sellers browse; `matching=1` → only ads that fit my listings/categories). */
  async browse(userId: string, q: BrowseWantedDto, now = new Date()) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const matching = q.matching === '1' || q.matching === 'true';
    const where: Prisma.UsedWantedAdWhereInput = {
      status: 'OPEN',
      hiddenAt: null,
      expiresAt: { gt: now },
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
      ...(q.categoryId ? { categoryId: q.categoryId } : {}),
    };
    if (matching) {
      const me = await this.myProfile(userId);
      const or: Prisma.UsedWantedAdWhereInput[] = [];
      if (me.categoryIds.length) or.push({ categoryId: { in: me.categoryIds } }, { categoryId: null });
      if (!or.length || !me.countries.length) return { items: [], total: 0, page, limit };
      where.AND = [{ OR: or }, { countryCode: { in: me.countries } }, { buyerUserId: { not: userId } }];
    }
    const [rows, total, locale] = await Promise.all([
      this.prisma.usedWantedAd.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit, include: { _count: { select: { replies: true } }, category: { select: { id: true, slug: true, nameAr: true, nameEn: true, icon: true, safetyCritical: true } } } }),
      this.prisma.usedWantedAd.count({ where }),
      this.locale(userId),
    ]);
    const mine = await this.prisma.usedWantedReply.findMany({ where: { sellerUserId: userId, wantedId: { in: rows.map((r) => r.id) } }, select: { wantedId: true } });
    const replied = new Set(mine.map((r) => r.wantedId));
    const placeholder = t(locale, 'market.contactHidden');
    return {
      items: rows.map(({ _count, ...w }) => this.view(w, w.buyerUserId === userId, placeholder, { repliesCount: _count.replies, replied: replied.has(w.id) })),
      total,
      page,
      limit,
    };
  }

  async mine(userId: string, q: PageDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where = { buyerUserId: userId };
    const [rows, total] = await Promise.all([
      this.prisma.usedWantedAd.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit, include: { _count: { select: { replies: true } }, category: { select: { id: true, slug: true, nameAr: true, nameEn: true, icon: true, safetyCritical: true } } } }),
      this.prisma.usedWantedAd.count({ where }),
    ]);
    return { items: rows.map(({ _count, ...w }) => this.view(w, true, '', { repliesCount: _count.replies })), total, page, limit };
  }

  /** The owner sees replies (note masked until they reveal that replier); others see the ad masked and their own reply. */
  async detail(userId: string, id: string, asAdmin = false) {
    const w = await this.prisma.usedWantedAd.findUnique({ where: { id }, include: { category: { select: { id: true, slug: true, nameAr: true, nameEn: true, icon: true, safetyCritical: true } } } });
    if (!w) throw new NotFoundException('Wanted ad not found');
    const isOwner = w.buyerUserId === userId;
    if (!isOwner && !asAdmin && w.hiddenAt) throw new NotFoundException('Wanted ad not found');
    const locale = await this.locale(userId);
    const placeholder = t(locale, 'market.contactHidden');
    const replies = await this.prisma.usedWantedReply.findMany({
      where: { wantedId: id, ...(isOwner || asAdmin ? { hiddenAt: null } : { sellerUserId: userId }) },
      orderBy: { createdAt: 'asc' },
    });
    const [sellers, listings, reveals] = await Promise.all([
      this.market.sellers(replies.map((r) => r.sellerUserId)),
      this.prisma.usedListing.findMany({
        where: { id: { in: replies.map((r) => r.listingId).filter((x): x is string => !!x) } },
        select: { id: true, reference: true, title: true, images: true, status: true, price: true, priceMode: true, currency: true, currencyDecimals: true, condition: true, hiddenAt: true, removedAt: true },
      }),
      isOwner ? this.prisma.usedContactReveal.findMany({ where: { buyerUserId: userId, wantedReplyId: { in: replies.map((r) => r.id) } } }) : [],
    ]);
    const byListing = new Map(listings.map((l) => [l.id, l]));
    const byReply = new Map(reveals.map((r) => [r.wantedReplyId!, r] as const));
    const reviewed = new Set(
      (await this.prisma.usedSellerReview.findMany({ where: { revealId: { in: reveals.map((r) => r.id) } }, select: { revealId: true } })).map((r) => r.revealId),
    );
    const limits = marketLimits();
    return this.view(w, isOwner || asAdmin, placeholder, {
      replies: replies.map((r) => {
        const reveal = byReply.get(r.id);
        const l = r.listingId ? byListing.get(r.listingId) : null;
        const masked = !reveal && !asAdmin && r.sellerUserId !== userId;
        return {
          id: r.id,
          createdAt: r.createdAt,
          note: masked ? maskText(r.note, placeholder) : r.note,
          seller: sellers.get(r.sellerUserId) ?? null,
          listing:
            l && !l.hiddenAt && !l.removedAt
              ? { id: l.id, reference: l.reference, title: masked ? maskText(l.title, placeholder) : l.title, image: Array.isArray(l.images) ? (l.images as string[])[0] ?? null : null, status: l.status, price: toNum(l.price), priceMode: l.priceMode, currency: l.currency, currencyDecimals: l.currencyDecimals, condition: l.condition }
              : null,
          isMine: r.sellerUserId === userId,
          reveal: reveal ? { id: reveal.id, createdAt: reveal.createdAt, rateableAt: rateableAt(reveal.createdAt, limits), reviewed: reviewed.has(reveal.id) } : null,
        };
      }),
    });
  }

  async close(userId: string, id: string, now = new Date()) {
    const r = await this.prisma.usedWantedAd.updateMany({ where: { id, buyerUserId: userId, status: 'OPEN' }, data: { status: 'CLOSED', closedAt: now } });
    if (r.count !== 1) throw new NotFoundException('Open wanted ad not found');
    return { ok: true };
  }

  /** A seller answers an ad with one of their live listings and/or a note (one reply per seller; resending edits it). */
  async reply(userId: string, id: string, dto: WantedReplyDto, now = new Date()) {
    const locale = await this.locale(userId);
    const w = await this.prisma.usedWantedAd.findUnique({ where: { id } });
    if (!w || w.hiddenAt || w.status !== 'OPEN' || w.expiresAt <= now) throw new NotFoundException('Open wanted ad not found');
    if (w.buyerUserId === userId) throw usedError(HttpStatus.BAD_REQUEST, 'OWN_WANTED', locale, 'used.err.own');
    if (!dto.listingId && !dto.note) throw usedError(HttpStatus.BAD_REQUEST, 'REPLY_EMPTY', locale, 'used.err.replyEmpty');
    const sellerRow = await this.prisma.usedSeller.findUnique({ where: { userId } });
    if (sellerMuted(sellerRow, now)) throw usedError(HttpStatus.FORBIDDEN, 'SELLER_MUTED', locale, 'used.err.muted');
    if (dto.listingId) {
      const l = await this.prisma.usedListing.findUnique({ where: { id: dto.listingId }, select: { sellerUserId: true, status: true, hiddenAt: true, removedAt: true, countryCode: true } });
      if (!replyListingOk(l as any, userId, w.countryCode)) throw usedError(HttpStatus.BAD_REQUEST, 'REPLY_LISTING', locale, 'used.err.replyListing');
    }
    const existing = await this.prisma.usedWantedReply.findUnique({ where: { wantedId_sellerUserId: { wantedId: id, sellerUserId: userId } } });
    const data = { listingId: dto.listingId ?? null, note: dto.note ?? null };
    const reply = existing
      ? await this.prisma.usedWantedReply.update({ where: { id: existing.id }, data })
      : await this.prisma.usedWantedReply.create({ data: { wantedId: id, sellerUserId: userId, ...data } });
    if (!existing) await notifyUsed(this.prisma, w.buyerUserId, 'wantedReply', { title: w.title, reference: w.reference }, { wantedId: w.id });
    return { id: reply.id, listingId: reply.listingId, note: reply.note, createdAt: reply.createdAt };
  }

  /** «تواصل» on a reply: the owner gets the replier's numbers; recorded as a reveal (rating allowed later). */
  async revealReply(userId: string, replyId: string, now = new Date()) {
    const locale = await this.locale(userId);
    const reply = await this.prisma.usedWantedReply.findUnique({ where: { id: replyId }, include: { wanted: { select: { buyerUserId: true, hiddenAt: true } } } });
    if (!reply || reply.hiddenAt || reply.wanted.buyerUserId !== userId || reply.wanted.hiddenAt) throw new NotFoundException('Reply not found');
    const seller = (await this.market.sellers([reply.sellerUserId])).get(reply.sellerUserId);
    if (!seller || seller.muted) throw new NotFoundException('Reply not found');
    let reveal = await this.prisma.usedContactReveal.findUnique({ where: { buyerUserId_wantedReplyId: { buyerUserId: userId, wantedReplyId: replyId } } });
    if (!reveal) {
      const settings = await this.market.settings();
      const used = await this.prisma.usedContactReveal.count({ where: { buyerUserId: userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } } });
      if (used >= settings.revealsPerDay) throw usedError(HttpStatus.TOO_MANY_REQUESTS, 'USED_REVEAL_CAP', locale, 'used.err.revealCap', { limit: settings.revealsPerDay });
      try {
        reveal = await this.prisma.usedContactReveal.create({ data: { buyerUserId: userId, sellerUserId: reply.sellerUserId, wantedReplyId: replyId } });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
        reveal = await this.prisma.usedContactReveal.findUnique({ where: { buyerUserId_wantedReplyId: { buyerUserId: userId, wantedReplyId: replyId } } });
      }
    }
    const u = await this.prisma.user.findUnique({
      where: { id: reply.sellerUserId },
      select: { loginPhone: true, phone: true, traderProfile: { select: { phone: true, whatsappPhone: true } } },
    });
    const phone = bestPhone(u?.traderProfile?.phone, u?.loginPhone, u?.phone);
    const whatsapp = bestPhone(u?.traderProfile?.whatsappPhone, u?.loginPhone, u?.traderProfile?.phone, u?.phone);
    return {
      revealId: reveal!.id,
      revealedAt: reveal!.createdAt,
      rateableAt: rateableAt(reveal!.createdAt, marketLimits()),
      seller,
      phone,
      whatsapp,
      whatsappUrl: whatsapp ? waLink(whatsapp) : null,
      note: reply.note,
      listingId: reply.listingId,
    };
  }

  /** Sellers' own replies (my answers to wanted ads). */
  async myReplies(userId: string, q: PageDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const [rows, total] = await Promise.all([
      this.prisma.usedWantedReply.findMany({ where: { sellerUserId: userId }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit, include: { wanted: true } }),
      this.prisma.usedWantedReply.count({ where: { sellerUserId: userId } }),
    ]);
    const locale = await this.locale(userId);
    const placeholder = t(locale, 'market.contactHidden');
    return {
      items: rows.map((r) => ({ id: r.id, listingId: r.listingId, note: r.note, createdAt: r.createdAt, wanted: this.view(r.wanted, false, placeholder) })),
      total,
      page,
      limit,
    };
  }
}
