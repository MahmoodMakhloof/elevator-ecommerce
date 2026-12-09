import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { isContactProbe } from '../common/search-guard';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MarketFilesService } from '../open-market/market-files.service';
import { MarketFileRef } from '../open-market/market-files';
import { isOwnMediaUrl, mediaBases } from '../open-market/media-url';
import { bestPhone } from '../open-market/open-market.util';
import { aggregateRatings, marketLimits, rateableAt, ratingDecision } from '../open-market/market-policy';
import { waLink } from '../common/phone/international-phone';
import { t } from '../i18n/i18n';
import { REPORTS_PER_DAY_KEY } from '../market-reports/reports.util';
import { AUTO_HIDE_REPORTS_KEY, shouldAutoHide } from '../ops/approvals-rules';
import { readRegistryNumber } from '../settings/settings-reader';
import { duplicateDecision, uploadFilename } from './used-duplicates';
import {
  BrowseListingsDto,
  CreateListingDto,
  CreateUsedReportDto,
  ListingStatusDto,
  MyListingsDto,
  ReviewDto,
  UpdateListingDto,
} from './dto/used-market.dto';
import {
  DAY_MS,
  LIVE_STATUSES,
  ListingStatus,
  PUBLIC_STATUSES,
  SellerKind,
  UsedSettings,
  Viewer,
  canRenew,
  expiresAtFrom,
  capBlock,
  makeReference,
  maskListingText,
  needsReReview,
  normalizePrice,
  safetyGate,
  sellerBadge,
  sellerDisplayName,
  sellerMuted,
  sellerTransitionAllowed,
} from './used-policy';
import { isUniqueViolation, notifyAdmins, notifyUsed, readUsedSettings, toNum, usedError } from './used-market.util';
import { track } from '../analytics/track';
import { soldDetails } from './used-sold';

export interface SellerInfo {
  userId: string;
  name: string;
  kind: SellerKind;
  verified: boolean;
  logo: string | null;
  rating: number;
  ratingCount: number;
  muted: boolean;
  memberSince: string;
}

type ListingRow = Prisma.UsedListingGetPayload<{}>;
type Me = { id: string; role?: string } | null | undefined;

const SELLER_SELECT = {
  id: true,
  role: true,
  isActive: true,
  name: true,
  locale: true,
  createdAt: true,
  proType: true,
  proVerifiedAt: true,
  proCompanyName: true,
  loginPhone: true,
  phone: true,
  traderProfile: { select: { companyName: true, logo: true, isActive: true, isVerified: true, isCabinManufacturer: true, phone: true, whatsappPhone: true, countryCode: true } },
  serviceProviderProfile: { select: { id: true, displayName: true, logo: true } },
} satisfies Prisma.UserSelect;

/** Listings any buyer may see. */
export const VISIBLE_LISTING: Prisma.UsedListingWhereInput = {
  status: { in: PUBLIC_STATUSES },
  hiddenAt: null,
  removedAt: null,
  fraudAt: null,
};

/**
 * سوق المستعمل: listings, search, favorites, «تواصل» reveals, seller ratings
 * and reports. Montra is not a party: the reveal is the only record of a
 * contact. Rules live in used-policy.ts (pure, specs).
 */
@Injectable()
export class UsedMarketService {
  private readonly logger = new Logger(UsedMarketService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: MarketFilesService,
  ) {}

  settings(): Promise<UsedSettings> {
    return readUsedSettings(this.prisma);
  }

  private async locale(userId: string | null | undefined): Promise<string> {
    if (!userId) return 'ar';
    return (await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }))?.locale ?? 'ar';
  }

  // ── sellers ───────────────────────────────────────────────────────────────

  async sellers(userIds: string[], now = new Date()): Promise<Map<string, SellerInfo>> {
    const ids = [...new Set(userIds.filter(Boolean))];
    const out = new Map<string, SellerInfo>();
    if (!ids.length) return out;
    const [users, stats] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: ids } }, select: SELLER_SELECT }),
      this.prisma.usedSeller.findMany({ where: { userId: { in: ids } } }),
    ]);
    const byUser = new Map(stats.map((s) => [s.userId, s]));
    for (const u of users) {
      const badge = sellerBadge({ role: String(u.role), isActive: u.isActive, proType: u.proType, proVerifiedAt: u.proVerifiedAt, trader: u.traderProfile });
      const s = byUser.get(u.id);
      out.set(u.id, {
        userId: u.id,
        name:
          badge.kind === 'TRADER' || badge.kind === 'FACTORY'
            ? sellerDisplayName({ traderName: u.traderProfile?.companyName, name: u.name })
            : sellerDisplayName({ proCompanyName: u.serviceProviderProfile?.displayName ?? (badge.verified ? u.proCompanyName : null), name: u.name }),
        kind: badge.kind,
        verified: badge.verified,
        logo: u.traderProfile?.logo ?? u.serviceProviderProfile?.logo ?? null,
        rating: s?.rating ?? 0,
        ratingCount: s?.ratingCount ?? 0,
        muted: sellerMuted(s, now),
        memberSince: u.createdAt.toISOString(),
      });
    }
    return out;
  }

  async mutedSellerIds(now = new Date()): Promise<string[]> {
    const rows = await this.prisma.usedSeller.findMany({
      where: { mutedAt: { not: null }, OR: [{ mutedUntil: null }, { mutedUntil: { gt: now } }] },
      select: { userId: true },
      take: 5000,
    });
    return rows.map((r) => r.userId);
  }

  /** GET /used/me/eligibility: anyone may sell; the same anti-spam caps for everyone. */
  async eligibility(userId: string, now = new Date()) {
    const [settings, info, live, today] = await Promise.all([
      this.settings(),
      this.sellers([userId]),
      this.prisma.usedListing.count({ where: { sellerUserId: userId, status: { in: LIVE_STATUSES }, removedAt: null } }),
      this.prisma.usedListing.count({ where: { sellerUserId: userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } } }),
    ]);
    const me = info.get(userId);
    const block = capBlock(live, today, settings);
    return {
      enabled: settings.enabled,
      seller: me ?? null,
      verified: !!me?.verified,
      liveCount: live,
      cap: settings.maxActive,
      postedToday: today,
      dailyCap: settings.postsPerDay,
      canList: settings.enabled && !me?.muted && !block,
      blockedBy: !settings.enabled ? 'USED_DISABLED' : me?.muted ? 'SELLER_MUTED' : block,
      muted: !!me?.muted,
      safetyPolicy: settings.safetyPolicy,
      listingDays: settings.listingDays,
    };
  }

  /** Active categories, admin order (GET /used/categories). */
  categories() {
    return this.prisma.usedCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }],
      select: { id: true, slug: true, nameAr: true, nameEn: true, icon: true, safetyCritical: true },
    });
  }

  // ── views ─────────────────────────────────────────────────────────────────

  private async lookups(rows: Array<{ categoryId: string; regionId: string | null; countryCode: string }>) {
    const catIds = [...new Set(rows.map((r) => r.categoryId).filter((x): x is string => !!x))];
    const regIds = [...new Set(rows.map((r) => r.regionId).filter((x): x is string => !!x))];
    const codes = [...new Set(rows.map((r) => r.countryCode))];
    const [cats, regs, countries] = await Promise.all([
      catIds.length
        ? this.prisma.usedCategory.findMany({ where: { id: { in: catIds } }, select: { id: true, slug: true, nameAr: true, nameEn: true, icon: true, safetyCritical: true } })
        : [],
      regIds.length ? this.prisma.region.findMany({ where: { id: { in: regIds } }, select: { id: true, nameAr: true, nameEn: true } }) : [],
      codes.length ? this.prisma.country.findMany({ where: { code: { in: codes } }, select: { code: true, nameAr: true, nameEn: true } }) : [],
    ]);
    return {
      cat: new Map(cats.map((c) => [c.id, c] as const)),
      reg: new Map(regs.map((r) => [r.id, r] as const)),
      country: new Map(countries.map((c) => [c.code, c] as const)),
    };
  }

  /** The listing as `viewer` may see it. Documents only for the seller, admins and buyers after a reveal. */
  view(
    l: ListingRow,
    viewer: Viewer,
    ctx: {
      seller?: SellerInfo | null;
      lookups?: Awaited<ReturnType<UsedMarketService['lookups']>>;
      isFavorite?: boolean;
      reveal?: { id: string; createdAt: Date; reviewed: boolean } | null;
      placeholder?: string;
      now?: Date;
    } = {},
  ) {
    const now = ctx.now ?? new Date();
    const masked = maskListingText({ title: l.title, description: l.description, brand: l.brand, model: l.model }, viewer, ctx.placeholder);
    const docs = (Array.isArray(l.documents) ? (l.documents as unknown as MarketFileRef[]) : []).filter((d) => d && typeof d.url === 'string');
    const own = viewer === 'seller' || viewer === 'admin';
    const limits = marketLimits();
    return {
      id: l.id,
      reference: l.reference,
      title: masked.title,
      description: masked.description,
      brand: masked.brand ?? null,
      model: masked.model ?? null,
      contactMasked: masked.contactMasked,
      safetyCritical: l.safetyCritical,
      categoryId: l.categoryId,
      category: ctx.lookups?.cat.get(l.categoryId) ?? null,
      year: l.year,
      condition: l.condition,
      quantity: l.quantity,
      priceMode: l.priceMode,
      price: toNum(l.price),
      currency: l.currency,
      currencyDecimals: l.currencyDecimals,
      countryCode: l.countryCode,
      country: ctx.lookups?.country.get(l.countryCode) ?? null,
      regionId: l.regionId,
      region: l.regionId ? ctx.lookups?.reg.get(l.regionId) ?? null : null,
      city: l.city,
      images: Array.isArray(l.images) ? (l.images as string[]) : [],
      status: l.status,
      featured: !!l.featuredUntil && l.featuredUntil > now,
      publishedAt: l.publishedAt,
      expiresAt: l.expiresAt,
      createdAt: l.createdAt,
      updatedAt: l.updatedAt,
      favoritesCount: l.favoritesCount,
      seller: ctx.seller ?? null,
      documentsCount: docs.length,
      documents: viewer === 'other' ? [] : docs,
      isMine: viewer === 'seller',
      // «مباع» details: the seller's own word, for the seller and admins only.
      sold: own && l.status === 'SOLD'
        ? { soldAt: l.soldAt, soldPrice: toNum((l as any).soldPrice), buyerRevealId: (l as any).soldRevealId ?? null, outside: (l as any).soldOutside ?? null }
        : null,
      isFavorite: !!ctx.isFavorite,
      reveal: ctx.reveal
        ? { id: ctx.reveal.id, createdAt: ctx.reveal.createdAt, rateableAt: rateableAt(ctx.reveal.createdAt, limits), reviewed: ctx.reveal.reviewed }
        : null,
      ...(own
        ? {
            viewsCount: l.viewsCount,
            revealsCount: l.revealsCount,
            rejectionReason: l.rejectionReason,
            hiddenAt: l.hiddenAt,
            hiddenReason: l.hiddenReason,
            fraudAt: l.fraudAt,
            removedAt: l.removedAt,
            canRenew: !l.removedAt && canRenew({ status: l.status as ListingStatus, expiresAt: l.expiresAt, hiddenAt: l.hiddenAt }, now),
            featuredUntil: l.featuredUntil,
            safetyFlag: l.safetyFlag,
            // Admin hint only (the seller is not told which listing matched).
            ...(viewer === 'admin' ? { duplicateFlag: l.duplicateFlag, duplicateOfId: l.duplicateOfId } : {}),
          }
        : {}),
    };
  }

  private async views(rows: ListingRow[], me: Me, opts: { viewer?: Viewer } = {}) {
    const [sellers, lookups, favs, locale] = await Promise.all([
      this.sellers(rows.map((r) => r.sellerUserId)),
      this.lookups(rows),
      me?.id && rows.length
        ? this.prisma.usedFavorite.findMany({ where: { userId: me.id, listingId: { in: rows.map((r) => r.id) } }, select: { listingId: true } })
        : [],
      this.locale(me?.id),
    ]);
    const favSet = new Set(favs.map((f) => f.listingId));
    const placeholder = t(locale, 'market.contactHidden');
    return rows.map((r) =>
      this.view(r, opts.viewer ?? (me?.id === r.sellerUserId ? 'seller' : 'other'), {
        seller: sellers.get(r.sellerUserId) ?? null,
        lookups,
        isFavorite: favSet.has(r.id),
        placeholder,
      }),
    );
  }

  // ── browse ────────────────────────────────────────────────────────────────

  async browse(q: BrowseListingsDto, me: Me) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const muted = await this.mutedSellerIds();
    const and: Prisma.UsedListingWhereInput[] = [VISIBLE_LISTING];
    if (muted.length) and.push({ sellerUserId: { notIn: muted } });
    if (q.categoryId) and.push({ categoryId: q.categoryId });
    if (q.condition) and.push({ condition: q.condition });
    if (q.countryCode) and.push({ countryCode: q.countryCode });
    if (q.regionId) and.push({ regionId: q.regionId });
    if (q.sellerId) and.push({ sellerUserId: q.sellerId });
    if (q.brand) and.push({ brand: { contains: q.brand } });
    if (q.minPrice != null) and.push({ price: { gte: q.minPrice } });
    if (q.maxPrice != null) and.push({ price: { lte: q.maxPrice } });
    for (const word of (q.q ?? '').split(/\s+/).filter((w) => w.length >= 2 && !isContactProbe(w)).slice(0, 5)) {
      and.push({ OR: [{ title: { contains: word } }, { brand: { contains: word } }, { model: { contains: word } }, { description: { contains: word } }] });
    }
    const where: Prisma.UsedListingWhereInput = { AND: and };
    const orderBy: Prisma.UsedListingOrderByWithRelationInput[] =
      q.sort === 'priceAsc' ? [{ price: 'asc' }, { createdAt: 'desc' }] : q.sort === 'priceDesc' ? [{ price: 'desc' }, { createdAt: 'desc' }] : [{ publishedAt: 'desc' }, { createdAt: 'desc' }];
    if (q.sort === 'priceAsc' || q.sort === 'priceDesc') and.push({ price: { not: null } });
    const [rows, total] = await Promise.all([
      this.prisma.usedListing.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit }),
      this.prisma.usedListing.count({ where }),
    ]);
    return { items: await this.views(rows, me), total, page, limit };
  }

  /** GET /used/listings/:id (public; masked unless the viewer is the seller or revealed). */
  async detail(id: string, me: Me) {
    const l = await this.prisma.usedListing.findUnique({ where: { id } });
    if (!l) throw new NotFoundException('Listing not found');
    const isSeller = !!me?.id && me.id === l.sellerUserId;
    const isAdmin = me?.role === 'ADMIN';
    const visible = PUBLIC_STATUSES.includes(l.status as ListingStatus) && !l.hiddenAt && !l.removedAt && !l.fraudAt;
    if (!visible && !isSeller && !isAdmin) {
      // Sold/expired listings stay readable for buyers who contacted the seller (rating, history).
      const had = me?.id ? await this.prisma.usedContactReveal.findUnique({ where: { buyerUserId_listingId: { buyerUserId: me.id, listingId: id } } }) : null;
      if (!had || l.hiddenAt || l.removedAt || l.fraudAt || l.status === 'PENDING_REVIEW' || l.status === 'REJECTED') throw new NotFoundException('Listing not found');
    }
    const [sellers, lookups, fav, reveal, locale] = await Promise.all([
      this.sellers([l.sellerUserId]),
      this.lookups([l]),
      me?.id ? this.prisma.usedFavorite.findUnique({ where: { userId_listingId: { userId: me.id, listingId: id } } }) : null,
      me?.id && !isSeller ? this.prisma.usedContactReveal.findUnique({ where: { buyerUserId_listingId: { buyerUserId: me.id, listingId: id } } }) : null,
      this.locale(me?.id),
    ]);
    const seller = sellers.get(l.sellerUserId) ?? null;
    if (seller?.muted && !isSeller && !isAdmin && !reveal) throw new NotFoundException('Listing not found');
    const reviewed = reveal ? !!(await this.prisma.usedSellerReview.findUnique({ where: { revealId: reveal.id }, select: { id: true } })) : false;
    if (!isSeller) {
      await this.prisma.usedListing.update({ where: { id }, data: { viewsCount: { increment: 1 } } }).catch(() => undefined);
    }
    const viewer: Viewer = isSeller ? 'seller' : isAdmin ? 'admin' : reveal ? 'revealed' : 'other';
    return this.view(l, viewer, {
      seller,
      lookups,
      isFavorite: !!fav,
      reveal: reveal ? { id: reveal.id, createdAt: reveal.createdAt, reviewed } : null,
      placeholder: t(locale, 'market.contactHidden'),
    });
  }

  /** Public seller page: badge, rating, live listings, latest public reviews. No contact data. */
  async sellerPage(userId: string, me: Me) {
    const info = (await this.sellers([userId])).get(userId);
    if (!info || info.muted) throw new NotFoundException('Seller not found');
    const [listings, reviews] = await Promise.all([
      this.browse({ sellerId: userId, limit: 30 } as BrowseListingsDto, me),
      this.prisma.usedSellerReview.findMany({
        where: { sellerUserId: userId, isPublic: true, excludedReason: null },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, rating: true, comment: true, createdAt: true, buyerUserId: true },
      }),
    ]);
    const authors = await this.prisma.user.findMany({ where: { id: { in: reviews.map((r) => r.buyerUserId) } }, select: { id: true, name: true } });
    const nameOf = new Map(authors.map((a) => [a.id, sellerDisplayName({ name: a.name })]));
    return {
      seller: info,
      listings: listings.items,
      listingsTotal: listings.total,
      reviews: reviews.map(({ buyerUserId, ...r }) => ({ ...r, author: nameOf.get(buyerUserId) ?? null })),
    };
  }

  /** Sitemap rows (public, visible listings only). */
  async sitemap() {
    const muted = await this.mutedSellerIds();
    return this.prisma.usedListing.findMany({
      where: { AND: [VISIBLE_LISTING, ...(muted.length ? [{ sellerUserId: { notIn: muted } }] : [])] },
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 5000,
    });
  }

  // ── seller: create / edit / status ────────────────────────────────────────

  private async countryFor(code: string, regionId: string | null | undefined, locale: string) {
    const country = await this.prisma.country.findUnique({ where: { code }, select: { code: true, isEnabled: true, currency: true, currencyDecimals: true } });
    if (!country || !country.isEnabled) throw usedError(HttpStatus.BAD_REQUEST, 'COUNTRY_NOT_AVAILABLE', locale, 'used.err.country');
    if (regionId) {
      const region = await this.prisma.region.findUnique({ where: { id: regionId }, select: { countryCode: true } });
      if (!region || region.countryCode !== code) throw new BadRequestException('Region is not in this country');
    }
    return country;
  }

  private checkImages(images: string[], locale: string) {
    const bases = mediaBases();
    const bad = images.filter((u) => !isOwnMediaUrl(u, 'image', bases));
    if (bad.length) throw usedError(HttpStatus.BAD_REQUEST, 'MEDIA_NOT_ALLOWED', locale, 'market.media.invalid', {}, { urls: bad });
    return [...new Set(images)];
  }

  /** SHA-256 of each photo, read from uploaded_assets (every upload records it). Unknown files are skipped. */
  private async photoHashes(images: string[]): Promise<string[]> {
    const names = images.map(uploadFilename).filter((n): n is string => !!n);
    if (!names.length) return [];
    const rows = await this.prisma.uploadedAsset.findMany({ where: { filename: { in: names } }, select: { sha256: true } });
    return [...new Set(rows.map((r) => r.sha256))];
  }

  /**
   * Duplicate photos (used-duplicates.ts): 409 USED_DUPLICATE_PHOTO when the
   * seller reuses a photo of one of their own live listings; otherwise the
   * listing id of another seller's listing with the same photo (flag), or null.
   */
  private async checkDuplicates(userId: string, hashes: string[], locale: string, excludeId?: string): Promise<string | null> {
    if (!hashes.length) return null;
    const rows = await this.prisma.usedListingImageHash.findMany({
      where: { sha256: { in: hashes }, ...(excludeId ? { listingId: { not: excludeId } } : {}) },
      select: { listingId: true, sellerUserId: true, sha256: true },
      take: 50,
    });
    if (!rows.length) return null;
    const listings = await this.prisma.usedListing.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.listingId))] } },
      select: { id: true, reference: true, status: true, removedAt: true, hiddenAt: true },
    });
    const byId = new Map(listings.map((l) => [l.id, l]));
    const decision = duplicateDecision(
      hashes,
      rows.map((r) => {
        const l = byId.get(r.listingId);
        return { ...r, live: !!l && LIVE_STATUSES.includes(l.status as ListingStatus) && !l.removedAt && !l.hiddenAt };
      }),
      userId,
    );
    if (decision.block === true) {
      const ref = byId.get(decision.listingId)?.reference ?? '';
      throw usedError(HttpStatus.CONFLICT, 'USED_DUPLICATE_PHOTO', locale, 'used.err.duplicatePhoto', { reference: ref }, { listingId: decision.listingId });
    }
    return decision.flagOf;
  }

  /** Stores the photo hashes of a listing; flags it (and tells the admins) when another seller has the same photo. */
  private async recordPhotos(l: { id: string; sellerUserId: string; reference: string; title: string }, hashes: string[], flagOf: string | null) {
    await this.prisma.usedListingImageHash.deleteMany({ where: { listingId: l.id, sha256: { notIn: hashes.length ? hashes : ['-'] } } });
    if (hashes.length) {
      await this.prisma.usedListingImageHash.createMany({
        data: hashes.map((sha256) => ({ listingId: l.id, sellerUserId: l.sellerUserId, sha256 })),
        skipDuplicates: true,
      });
    }
    await this.prisma.usedListing.update({ where: { id: l.id }, data: { duplicateFlag: !!flagOf, duplicateOfId: flagOf } });
    if (flagOf) {
      await notifyAdmins(
        this.prisma,
        'صورة مكررة في سوق المستعمل',
        `${l.reference} — ${l.title}: إحدى صوره مطابقة لإعلان بائع آخر`,
        `/dashboard/used-market/${l.id}`,
        { usedListingId: l.id, duplicateOfId: flagOf },
      );
    }
  }

  private async checkCategory(categoryId: string, locale: string) {
    const c = await this.prisma.usedCategory.findUnique({ where: { id: categoryId }, select: { id: true, isActive: true, safetyCritical: true } });
    if (!c || !c.isActive) throw usedError(HttpStatus.BAD_REQUEST, 'UNKNOWN_CATEGORY', locale, 'used.err.category');
    return c;
  }

  private async assertNotMuted(userId: string, locale: string) {
    const row = await this.prisma.usedSeller.findUnique({ where: { userId } });
    if (sellerMuted(row)) throw usedError(HttpStatus.FORBIDDEN, 'SELLER_MUTED', locale, 'used.err.muted');
  }

  /** The same anti-spam caps for everyone: live listings and new posts in 24 h (new posts only when `countNew`). */
  private async assertUnderCap(userId: string, settings: UsedSettings, locale: string, opts: { excludeId?: string; countNew?: boolean } = {}, now = new Date()) {
    const [live, today] = await Promise.all([
      this.prisma.usedListing.count({
        where: { sellerUserId: userId, status: { in: LIVE_STATUSES }, removedAt: null, ...(opts.excludeId ? { id: { not: opts.excludeId } } : {}) },
      }),
      opts.countNew ? this.prisma.usedListing.count({ where: { sellerUserId: userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } } }) : 0,
    ]);
    const block = capBlock(live, today, settings);
    if (block === 'USED_LISTING_CAP') {
      throw usedError(HttpStatus.TOO_MANY_REQUESTS, block, locale, 'used.err.cap', { limit: settings.maxActive }, { limit: settings.maxActive });
    }
    if (block === 'USED_DAILY_CAP') {
      throw usedError(HttpStatus.TOO_MANY_REQUESTS, block, locale, 'used.err.daily', { limit: settings.postsPerDay }, { limit: settings.postsPerDay });
    }
  }

  private gateOrThrow(input: Parameters<typeof safetyGate>[0], settings: UsedSettings, locale: string) {
    const gate = safetyGate(input, settings.safetyPolicy);
    if (gate.allowed === false) throw usedError(HttpStatus.BAD_REQUEST, gate.code, locale, 'used.err.safetyBlocked');
    return gate;
  }

  async create(userId: string, dto: CreateListingDto, now = new Date()) {
    const [settings, locale] = await Promise.all([this.settings(), this.locale(userId)]);
    if (!settings.enabled) throw usedError(HttpStatus.FORBIDDEN, 'USED_DISABLED', locale, 'used.err.disabled');
    await this.assertNotMuted(userId, locale);
    const country = await this.countryFor(dto.countryCode, dto.regionId, locale);
    const images = this.checkImages(dto.images, locale);
    const hashes = await this.photoHashes(images);
    const duplicateOf = await this.checkDuplicates(userId, hashes, locale);
    const documents = await this.files.resolveOwn(userId, dto.documents, locale);
    const category = await this.checkCategory(dto.categoryId, locale);
    await this.assertUnderCap(userId, settings, locale, { countNew: true }, now);
    const gate = this.gateOrThrow({ categorySafety: category.safetyCritical, title: dto.title, description: dto.description }, settings, locale);
    const price = normalizePrice(dto.price, country.currencyDecimals);
    if (price.ok === false) throw usedError(HttpStatus.BAD_REQUEST, price.code, locale, price.code === 'PRICE_REQUIRED' ? 'used.err.priceRequired' : 'used.err.badPrice');

    const status: ListingStatus = gate.needsReview ? 'PENDING_REVIEW' : 'ACTIVE';
    const data = {
      sellerUserId: userId,
      title: dto.title,
      description: dto.description ?? null,
      safetyCritical: gate.critical,
      safetyFlag: gate.flag,
      categoryId: category.id,
      brand: dto.brand ?? null,
      model: dto.model ?? null,
      year: dto.year ?? null,
      condition: dto.condition ?? null,
      quantity: dto.quantity ?? 1,
      priceMode: dto.priceMode ?? 'FIXED',
      price: price.price,
      currency: country.currency,
      currencyDecimals: country.currencyDecimals,
      countryCode: country.code,
      regionId: dto.regionId ?? null,
      city: dto.city ?? null,
      images,
      documents: documents.length ? (documents as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
      status,
      publishedAt: status === 'ACTIVE' ? now : null,
      expiresAt: expiresAtFrom(now, settings.listingDays),
    };
    let row: ListingRow | null = null;
    for (let i = 0; i < 5 && !row; i++) {
      try {
        row = await this.prisma.usedListing.create({ data: { ...data, reference: makeReference('UL') } });
      } catch (err) {
        if (!isUniqueViolation(err) || i === 4) throw err;
      }
    }
    track('used.listing_posted', { userId, countryCode: country.code, props: { listingId: row!.id } });
    if (status === 'PENDING_REVIEW') await this.alertPending(row!);
    await this.recordPhotos(row!, hashes, duplicateOf).catch((err) => this.logger.warn(`Photo hashes for ${row!.id} failed: ${(err as Error).message}`));
    return (await this.views([row!], { id: userId }))[0];
  }

  private alertPending(l: ListingRow) {
    return notifyAdmins(
      this.prisma,
      'إعلان مستعمل بانتظار المراجعة',
      `${l.reference} — ${l.title} (${l.countryCode})`,
      `/dashboard/used-market?tab=pending`,
      { usedListingId: l.id },
    );
  }

  private async ownListing(userId: string, id: string) {
    const l = await this.prisma.usedListing.findUnique({ where: { id } });
    if (!l || l.sellerUserId !== userId || l.removedAt) throw new NotFoundException('Listing not found');
    return l;
  }

  async update(userId: string, id: string, dto: UpdateListingDto, now = new Date()) {
    const [settings, locale, l] = await Promise.all([this.settings(), this.locale(userId), this.ownListing(userId, id)]);
    if (l.status === 'SOLD' || l.hiddenAt || l.fraudAt) throw usedError(HttpStatus.CONFLICT, 'LISTING_LOCKED', locale, 'used.err.locked');
    await this.assertNotMuted(userId, locale);
    const changed: string[] = [];
    const data: Prisma.UsedListingUpdateInput = {};
    const set = <K extends keyof UpdateListingDto>(k: K, v: unknown) => {
      (data as any)[k] = v;
      changed.push(k as string);
    };
    for (const k of ['title', 'description', 'brand', 'model', 'year', 'condition', 'quantity', 'city', 'regionId'] as const) {
      if (dto[k] !== undefined && dto[k] !== (l as any)[k]) set(k, dto[k] ?? null);
    }
    if (dto.regionId !== undefined && dto.regionId) await this.countryFor(l.countryCode, dto.regionId, locale);
    const category = await this.checkCategory(dto.categoryId ?? l.categoryId, locale);
    if (dto.categoryId !== undefined && dto.categoryId !== l.categoryId) set('categoryId', category.id);
    let photos: { hashes: string[]; flagOf: string | null } | null = null;
    if (dto.images) {
      const images = this.checkImages(dto.images, locale);
      if (JSON.stringify(images) !== JSON.stringify(l.images)) {
        set('images', images);
        const hashes = await this.photoHashes(images);
        photos = { hashes, flagOf: await this.checkDuplicates(userId, hashes, locale, id) };
      }
    }
    if (dto.documents !== undefined) {
      const documents = await this.files.resolveOwn(userId, dto.documents, locale);
      if (JSON.stringify(documents) !== JSON.stringify(l.documents ?? [])) set('documents', documents.length ? documents : Prisma.DbNull);
    }
    if (dto.priceMode !== undefined && dto.priceMode !== l.priceMode) set('priceMode', dto.priceMode);
    if (dto.price !== undefined) {
      const price = normalizePrice(dto.price, l.currencyDecimals);
      if (price.ok === false) throw usedError(HttpStatus.BAD_REQUEST, price.code, locale, price.code === 'PRICE_REQUIRED' ? 'used.err.priceRequired' : 'used.err.badPrice');
      data.price = price.price;
    }
    const gate = this.gateOrThrow(
      { categorySafety: category.safetyCritical, title: dto.title ?? l.title, description: dto.description !== undefined ? dto.description : l.description },
      settings,
      locale,
    );
    data.safetyCritical = gate.critical;
    data.safetyFlag = gate.flag;
    const status = l.status as ListingStatus;
    let next: ListingStatus = status;
    if (gate.needsReview && needsReReview({ safetyCritical: l.safetyCritical, status }, changed, true)) next = 'PENDING_REVIEW';
    else if (!gate.needsReview && (status === 'PENDING_REVIEW' || status === 'REJECTED')) next = 'ACTIVE';
    if (next !== status) {
      if ((status === 'EXPIRED' || status === 'REJECTED') && LIVE_STATUSES.includes(next)) await this.assertUnderCap(userId, settings, locale, { excludeId: id });
      data.status = next;
      if (next === 'ACTIVE') data.publishedAt = l.publishedAt ?? now;
      if (next === 'PENDING_REVIEW') {
        data.rejectionReason = null;
        data.reviewedAt = null;
        data.reviewedById = null;
      }
    }
    const row = await this.prisma.usedListing.update({ where: { id }, data });
    if (next === 'PENDING_REVIEW' && status !== 'PENDING_REVIEW') await this.alertPending(row);
    if (photos) await this.recordPhotos(row, photos.hashes, photos.flagOf).catch((err) => this.logger.warn(`Photo hashes for ${id} failed: ${(err as Error).message}`));
    return (await this.views([row], { id: userId }))[0];
  }

  async setStatus(userId: string, id: string, dto: ListingStatusDto, now = new Date()) {
    const [locale, l] = await Promise.all([this.locale(userId), this.ownListing(userId, id)]);
    if (l.hiddenAt || l.fraudAt || !sellerTransitionAllowed(l.status as ListingStatus, dto.status)) {
      throw usedError(HttpStatus.CONFLICT, 'BAD_TRANSITION', locale, 'used.err.transition');
    }
    // SOLD: optional price and buyer (a contact who revealed my number here, or outside Montra).
    let sold: Record<string, unknown> = {};
    if (dto.status === 'SOLD') {
      const wantsBuyer = !!dto.buyerRevealId;
      const reveals = wantsBuyer
        ? await this.prisma.usedContactReveal.findMany({ where: { listingId: id, sellerUserId: userId }, select: { id: true, buyerUserId: true } })
        : [];
      const clean = soldDetails(dto, reveals, l.currencyDecimals);
      if (clean.ok === false) {
        if (clean.code === 'BUYER_NOT_REVEALED' || clean.code === 'BOTH') throw usedError(HttpStatus.BAD_REQUEST, `SOLD_${clean.code}`, locale, 'used.err.soldBuyer');
        throw usedError(HttpStatus.BAD_REQUEST, 'SOLD_PRICE', locale, 'used.err.badPrice');
      }
      sold = { soldPrice: clean.soldPrice, soldRevealId: clean.soldRevealId, soldBuyerUserId: clean.soldBuyerUserId, soldOutside: clean.soldOutside };
    }
    const row = await this.prisma.usedListing.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.status === 'RESERVED' ? { reservedAt: now } : {}),
        ...(dto.status === 'SOLD' ? { soldAt: now, ...sold } : {}),
        ...(dto.status === 'ACTIVE' ? { reservedAt: null } : {}),
      },
    });
    if (dto.status === 'SOLD') track('used.listing_sold', { userId, countryCode: l.countryCode, props: { listingId: id } });
    return (await this.views([row], { id: userId }))[0];
  }

  /** Contacts on my listing (reveal id, first name, when), newest first: the «مباع لمن؟» choices. */
  async listingBuyers(userId: string, id: string) {
    await this.ownListing(userId, id);
    const reveals = await this.prisma.usedContactReveal.findMany({
      where: { listingId: id, sellerUserId: userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, buyerUserId: true, createdAt: true },
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: reveals.map((r) => r.buyerUserId) } }, select: { id: true, name: true } });
    const name = new Map(users.map((u) => [u.id, u.name]));
    // First name only: enough to recognise who called, nothing more.
    return { items: reveals.map((r) => ({ revealId: r.id, name: String(name.get(r.buyerUserId) ?? '').trim().split(/\s+/)[0] || null, contactedAt: r.createdAt })) };
  }

  async renew(userId: string, id: string, now = new Date()) {
    const [settings, locale, l] = await Promise.all([this.settings(), this.locale(userId), this.ownListing(userId, id)]);
    if (!canRenew({ status: l.status as ListingStatus, expiresAt: l.expiresAt, hiddenAt: l.hiddenAt }, now) || l.fraudAt) {
      throw usedError(HttpStatus.CONFLICT, 'CANNOT_RENEW', locale, 'used.err.renew');
    }
    // «إعادة النشر»: a sold or expired listing comes back as live (a safety listing approved before stays approved).
    const relist = l.status === 'EXPIRED' || l.status === 'SOLD';
    if (relist) {
      await this.assertNotMuted(userId, locale);
      await this.assertUnderCap(userId, settings, locale, { excludeId: id });
    }
    const row = await this.prisma.usedListing.update({
      where: { id },
      data: {
        status: relist ? (l.safetyCritical && !l.reviewedAt ? 'PENDING_REVIEW' : 'ACTIVE') : l.status,
        ...(relist ? { soldAt: null, soldPrice: null, soldRevealId: null, soldBuyerUserId: null, soldOutside: null, reservedAt: null } : {}),
        expiresAt: expiresAtFrom(now, settings.listingDays),
        renewedAt: now,
        expiryWarnedAt: null,
        expiredNotifiedAt: null,
      },
    });
    return (await this.views([row], { id: userId }))[0];
  }

  async remove(userId: string, id: string, now = new Date()) {
    await this.ownListing(userId, id);
    await this.prisma.usedListing.update({ where: { id }, data: { removedAt: now } });
    await this.prisma.usedFavorite.deleteMany({ where: { listingId: id } });
    return { ok: true };
  }

  async mine(userId: string, q: MyListingsDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where: Prisma.UsedListingWhereInput = { sellerUserId: userId, removedAt: null, ...(q.status ? { status: q.status } : {}) };
    const [rows, total, grouped] = await Promise.all([
      this.prisma.usedListing.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.usedListing.count({ where }),
      this.prisma.usedListing.groupBy({ by: ['status'], where: { sellerUserId: userId, removedAt: null }, _count: { _all: true } }),
    ]);
    const counts: Record<string, number> = {};
    for (const g of grouped) counts[g.status] = g._count._all;
    // «مباع» + the buyers' confirmation: how many buyers said they bought it.
    const confirmed = await this.prisma.marketDeal.groupBy({
      by: ['listingId'],
      where: { listingId: { in: rows.map((r) => r.id) }, outcome: 'BOUGHT' },
      _count: { _all: true },
    });
    const byListing = new Map(confirmed.map((c) => [c.listingId, c._count._all]));
    const items = await this.views(rows, { id: userId }, { viewer: 'seller' });
    return { items: items.map((v: any) => ({ ...v, confirmedBuyers: byListing.get(v.id) ?? 0 })), total, page, limit, counts };
  }

  // ── favorites ─────────────────────────────────────────────────────────────

  async favorite(userId: string, id: string) {
    const l = await this.prisma.usedListing.findFirst({ where: { id, ...VISIBLE_LISTING }, select: { id: true } });
    if (!l) throw new NotFoundException('Listing not found');
    try {
      await this.prisma.usedFavorite.create({ data: { userId, listingId: id } });
      await this.prisma.usedListing.update({ where: { id }, data: { favoritesCount: { increment: 1 } } });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
    return { favorite: true };
  }

  async unfavorite(userId: string, id: string) {
    const r = await this.prisma.usedFavorite.deleteMany({ where: { userId, listingId: id } });
    if (r.count) await this.prisma.usedListing.updateMany({ where: { id, favoritesCount: { gt: 0 } }, data: { favoritesCount: { decrement: 1 } } });
    return { favorite: false };
  }

  async favorites(userId: string, q: { page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where: Prisma.UsedFavoriteWhereInput = { userId, listing: { removedAt: null, hiddenAt: null, fraudAt: null } };
    const [rows, total] = await Promise.all([
      this.prisma.usedFavorite.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit, include: { listing: true } }),
      this.prisma.usedFavorite.count({ where }),
    ]);
    return { items: await this.views(rows.map((r) => r.listing), { id: userId }), total, page, limit };
  }

  // ── «تواصل» ───────────────────────────────────────────────────────────────

  private async contactOf(sellerUserId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: sellerUserId }, select: SELLER_SELECT });
    if (!u) throw new NotFoundException('Seller not found');
    const tr = u.traderProfile;
    const phone = bestPhone(tr?.phone, u.loginPhone, u.phone);
    const whatsapp = bestPhone(tr?.whatsappPhone, u.loginPhone, tr?.phone, u.phone);
    return { phone, whatsapp, whatsappUrl: whatsapp ? waLink(whatsapp) : null };
  }

  private async assertRevealBudget(userId: string, settings: UsedSettings, locale: string, now: Date) {
    const used = await this.prisma.usedContactReveal.count({ where: { buyerUserId: userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } } });
    if (used >= settings.revealsPerDay) {
      throw usedError(HttpStatus.TOO_MANY_REQUESTS, 'USED_REVEAL_CAP', locale, 'used.err.revealCap', { limit: settings.revealsPerDay });
    }
  }

  /** POST /used/listings/:id/contact: the seller's numbers, the unmasked text and documents; records the reveal. */
  async reveal(userId: string, id: string, now = new Date()) {
    const [settings, locale] = await Promise.all([this.settings(), this.locale(userId)]);
    const l = await this.prisma.usedListing.findFirst({ where: { id, ...VISIBLE_LISTING } });
    if (!l) throw new NotFoundException('Listing not found');
    if (l.sellerUserId === userId) throw usedError(HttpStatus.BAD_REQUEST, 'OWN_LISTING', locale, 'used.err.own');
    const sellers = await this.sellers([l.sellerUserId]);
    const seller = sellers.get(l.sellerUserId) ?? null;
    if (!seller || seller.muted) throw new NotFoundException('Listing not found');

    let reveal = await this.prisma.usedContactReveal.findUnique({ where: { buyerUserId_listingId: { buyerUserId: userId, listingId: id } } });
    if (!reveal) {
      await this.assertRevealBudget(userId, settings, locale, now);
      try {
        reveal = await this.prisma.usedContactReveal.create({ data: { buyerUserId: userId, sellerUserId: l.sellerUserId, listingId: id } });
        track('used.contact_revealed', { userId, countryCode: l.countryCode, props: { listingId: id } });
        await this.prisma.usedListing.update({ where: { id }, data: { revealsCount: { increment: 1 } } });
        await notifyUsed(this.prisma, l.sellerUserId, 'contacted', { title: l.title, reference: l.reference }, { listingId: l.id });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
        reveal = await this.prisma.usedContactReveal.findUnique({ where: { buyerUserId_listingId: { buyerUserId: userId, listingId: id } } });
      }
    }
    const contact = await this.contactOf(l.sellerUserId);
    return {
      revealId: reveal!.id,
      revealedAt: reveal!.createdAt,
      rateableAt: rateableAt(reveal!.createdAt, marketLimits()),
      seller,
      ...contact,
      title: l.title,
      description: l.description,
      brand: l.brand,
      model: l.model,
      documents: Array.isArray(l.documents) ? l.documents : [],
    };
  }

  /** My contacts (listings and wanted-ad replies I revealed), newest first, with rating state. */
  async myContacts(userId: string, q: { page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where = { buyerUserId: userId };
    const [rows, total] = await Promise.all([
      this.prisma.usedContactReveal.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.usedContactReveal.count({ where }),
    ]);
    const [listings, reviews, sellers] = await Promise.all([
      this.prisma.usedListing.findMany({
        where: { id: { in: rows.map((r) => r.listingId).filter((x): x is string => !!x) } },
        select: { id: true, reference: true, title: true, images: true, status: true, price: true, priceMode: true, currency: true, currencyDecimals: true },
      }),
      this.prisma.usedSellerReview.findMany({ where: { revealId: { in: rows.map((r) => r.id) } }, select: { revealId: true, rating: true, comment: true } }),
      this.sellers(rows.map((r) => r.sellerUserId)),
    ]);
    // «اشتريت الإعلان ده؟» answers (market_deals, one per listing and buyer).
    const dealRows = await this.prisma.marketDeal.findMany({
      where: { userId, listingId: { in: rows.map((r) => r.listingId).filter((x): x is string => !!x) } },
      select: { listingId: true, outcome: true, amount: true, currency: true },
    });
    const dealByListing = new Map(dealRows.map((d) => [d.listingId, { ...d, amount: toNum(d.amount) }]));
    const byListing = new Map(listings.map((l) => [l.id, l]));
    const byReveal = new Map(reviews.map((r) => [r.revealId, r]));
    const limits = marketLimits();
    return {
      items: rows.map((r) => {
        const l = r.listingId ? byListing.get(r.listingId) : null;
        return {
          id: r.id,
          createdAt: r.createdAt,
          rateableAt: rateableAt(r.createdAt, limits),
          wantedReplyId: r.wantedReplyId,
          listing: l ? { ...l, price: toNum(l.price), images: Array.isArray(l.images) ? (l.images as string[]).slice(0, 1) : [] } : null,
          seller: sellers.get(r.sellerUserId) ?? null,
          review: byReveal.get(r.id) ?? null,
          deal: r.listingId ? dealByListing.get(r.listingId) ?? null : null,
          // The «اشتريت الإعلان ده؟» card: listing reveals without a final answer, after an ask, an hour, or «مباع».
          dealCard:
            !!r.listingId &&
            !['BOUGHT', 'BOUGHT_ELSEWHERE', 'GAVE_UP'].includes(dealByListing.get(r.listingId)?.outcome ?? '') &&
            (r.dealAskCount > 0 || l?.status === 'SOLD' || Date.now() - r.createdAt.getTime() >= 3_600_000),
        };
      }),
      total,
      page,
      limit,
    };
  }

  /** POST /used/reveals/:id/review — the buyer rates the seller (market rating rules). */
  async review(userId: string, revealId: string, dto: ReviewDto, now = new Date()) {
    const locale = await this.locale(userId);
    const reveal = await this.prisma.usedContactReveal.findUnique({ where: { id: revealId } });
    if (!reveal || reveal.buyerUserId !== userId) throw new NotFoundException('Contact not found');
    const [rater, seller] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, createdAt: true, proVerifiedAt: true, loginPhone: true, phone: true } }),
      this.prisma.user.findUnique({ where: { id: reveal.sellerUserId }, select: { id: true, loginPhone: true, phone: true, traderProfile: { select: { phone: true, whatsappPhone: true } } } }),
    ]);
    if (!rater || !seller) throw new NotFoundException('Contact not found');
    const limits = marketLimits();
    const decision = ratingDecision(
      {
        now,
        revealedAt: reveal.createdAt,
        rater: { id: rater.id, createdAt: rater.createdAt, proVerifiedAt: rater.proVerifiedAt, phones: [rater.loginPhone, rater.phone] },
        trader: { userId: seller.id, phones: [seller.loginPhone, seller.phone, seller.traderProfile?.phone, seller.traderProfile?.whatsappPhone] },
      },
      limits,
    );
    if (decision.allowed === false) {
      if (decision.reason === 'TOO_SOON') {
        throw usedError(HttpStatus.FORBIDDEN, 'RATING_TOO_SOON', locale, 'market.rating.tooSoon', { hours: Math.round(limits.ratingMinDelayMs / 3_600_000) }, { retryAt: decision.retryAt });
      }
      throw usedError(HttpStatus.FORBIDDEN, decision.reason === 'OWN_TRADER' ? 'RATING_OWN_SELLER' : 'RATING_SAME_PHONE', locale, decision.reason === 'OWN_TRADER' ? 'used.err.own' : 'market.rating.samePhone');
    }
    try {
      await this.prisma.usedSellerReview.create({
        data: {
          sellerUserId: reveal.sellerUserId,
          buyerUserId: userId,
          revealId,
          listingId: reveal.listingId,
          rating: dto.rating,
          comment: dto.comment ?? null,
          excludedReason: decision.excludedReason,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw usedError(HttpStatus.CONFLICT, 'ALREADY_RATED', locale, 'used.err.rated');
      throw err;
    }
    await this.refreshSellerRating(reveal.sellerUserId);
    return { ok: true, counted: !decision.excludedReason };
  }

  async refreshSellerRating(sellerUserId: string) {
    const rows = await this.prisma.usedSellerReview.findMany({
      where: { sellerUserId },
      select: { buyerUserId: true, rating: true, createdAt: true, isPublic: true, excludedReason: true },
    });
    const agg = aggregateRatings(rows.map((r) => ({ userId: r.buyerUserId, rating: r.rating, createdAt: r.createdAt, isPublic: r.isPublic, excludedReason: r.excludedReason })));
    await this.prisma.usedSeller.upsert({
      where: { userId: sellerUserId },
      create: { userId: sellerUserId, rating: agg.average, ratingCount: agg.count },
      update: { rating: agg.average, ratingCount: agg.count },
    });
  }

  // ── reports ───────────────────────────────────────────────────────────────

  async report(userId: string, dto: CreateUsedReportDto, now = new Date()) {
    let target: { listingId: string | null; wantedId: string | null; sellerUserId: string | null; countryCode: string | null };
    if (dto.targetType === 'LISTING') {
      if (!dto.listingId) throw new BadRequestException('listingId is required');
      const l = await this.prisma.usedListing.findUnique({ where: { id: dto.listingId }, select: { id: true, sellerUserId: true, countryCode: true, removedAt: true } });
      if (!l || l.removedAt) throw new NotFoundException('Listing not found');
      if (l.sellerUserId === userId) throw new ForbiddenException('You cannot report your own listing');
      target = { listingId: l.id, wantedId: null, sellerUserId: l.sellerUserId, countryCode: l.countryCode };
    } else if (dto.targetType === 'WANTED') {
      if (!dto.wantedId) throw new BadRequestException('wantedId is required');
      const w = await this.prisma.usedWantedAd.findUnique({ where: { id: dto.wantedId }, select: { id: true, buyerUserId: true, countryCode: true } });
      if (!w) throw new NotFoundException('Wanted ad not found');
      if (w.buyerUserId === userId) throw new ForbiddenException('You cannot report your own ad');
      target = { listingId: null, wantedId: w.id, sellerUserId: null, countryCode: w.countryCode };
    } else {
      const sellerUserId = dto.sellerUserId;
      if (!sellerUserId) throw new BadRequestException('sellerUserId is required');
      if (sellerUserId === userId) throw new ForbiddenException('You cannot report yourself');
      const has = await this.prisma.usedListing.findFirst({ where: { sellerUserId }, select: { countryCode: true }, orderBy: { createdAt: 'desc' } });
      if (!has) throw new NotFoundException('Seller not found');
      target = { listingId: dto.listingId ?? null, wantedId: null, sellerUserId, countryCode: has.countryCode };
    }
    const recent = await this.prisma.usedReport.count({ where: { reporterUserId: userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } } });
    if (recent >= (await readRegistryNumber(this.prisma, REPORTS_PER_DAY_KEY))) throw new HttpException('Too many reports today; Montra support will follow up', HttpStatus.TOO_MANY_REQUESTS);
    const existing = await this.prisma.usedReport.findFirst({
      where: { reporterUserId: userId, targetType: dto.targetType, status: 'OPEN', listingId: target.listingId, wantedId: target.wantedId, sellerUserId: target.sellerUserId },
      select: { id: true, status: true, createdAt: true },
    });
    if (existing) return existing;
    const report = await this.prisma.usedReport.create({
      data: { reporterUserId: userId, targetType: dto.targetType, reason: dto.reason, note: dto.note ?? null, ...target },
      select: { id: true, status: true, createdAt: true },
    });
    // «اتباع خلاص»: ask the seller to mark it sold (the listing stays until they or an admin act).
    if (dto.reason === 'ALREADY_SOLD' && target.listingId && target.sellerUserId) {
      const l = await this.prisma.usedListing.findUnique({ where: { id: target.listingId }, select: { title: true, reference: true, status: true } });
      if (l && l.status !== 'SOLD') await notifyUsed(this.prisma, target.sellerUserId, 'soldReported', { title: l.title, reference: l.reference }, { listingId: target.listingId });
    }
    // Optional safe auto-rule (approvals.autoHideReportedUsed, default off): enough distinct
    // reporters hide the listing until an admin looks; nothing is deleted, the seller is not penalised.
    if (target.listingId) await this.autoHideIfReported(target.listingId, now).catch(() => undefined);
    await notifyAdmins(
      this.prisma,
      'بلاغ جديد في سوق المستعمل',
      `${{ LISTING: 'إعلان', SELLER: 'بائع', WANTED: 'إعلان مطلوب' }[dto.targetType]} — ${dto.reason}${target.countryCode ? ` (${target.countryCode})` : ''}`,
      '/dashboard/used-market?tab=reports',
      { usedReportId: report.id },
    );
    return report;
  }

  /** Hide a listing once `approvals.autoHideReportedUsed` distinct people reported it (0 = off). */
  private async autoHideIfReported(listingId: string, now: Date): Promise<boolean> {
    const threshold = await readRegistryNumber(this.prisma, AUTO_HIDE_REPORTS_KEY);
    const reporters = await this.prisma.usedReport.groupBy({ by: ['reporterUserId'], where: { listingId, targetType: 'LISTING', status: 'OPEN' } });
    if (!shouldAutoHide(threshold, reporters.length)) return false;
    const r = await this.prisma.usedListing.updateMany({ where: { id: listingId, hiddenAt: null }, data: { hiddenAt: now } });
    return r.count > 0;
  }
}
