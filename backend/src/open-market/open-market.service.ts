import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PushService } from './push.service';
import { GeoService } from '../geo/geo.service';
import { formatMoney, localizedName, t } from '../i18n/i18n';
import type { MessageKey } from '../i18n/messages/ar';
import { waLink } from '../common/phone/international-phone';
import { track } from '../analytics/track';
import {
  AdminPartRequestQueryDto,
  CreatePartRequestBatchDto,
  CreatePartRequestDto,
  ListQueryDto,
  RateOfferDto,
  SubmitOfferDto,
  TraderInboxQueryDto,
  UpdatePartRequestDto,
} from './dto/open-market.dto';
import {
  bestPhone,
  cleanOptions,
  minPrice,
  newRequestReference,
  offerValidUntil,
} from './open-market.util';
import {
  DAY_MS,
  appendPriceHistory,
  aggregateRatings,
  marketLimits,
  offerCap,
  percent,
  previousMinPrice,
  rateableAt,
  ratingDecision,
  requestCap,
  samePrices,
} from './market-policy';
import { maskContacts, maskText } from './contact-mask';
import { foreignMedia, isOwnMediaUrl, mediaBases } from './media-url';
import { OpenMarketDispatcher } from './open-market.dispatcher';
import { IntegrationOutboxService } from '../integration/integration-outbox.service';
import { VISIBLE_OFFER, assertCanOffer, assertRequestVisibleToTrader } from './open-market-admin.filters';
import {
  RequestLine,
  autoTitle,
  mediaTitle,
  cleanLines,
  cleanOfferLines,
  coverage,
  keepKnownCategories,
  lineImages,
  linesSumOf,
  maskLine,
  maskOfferLines,
  offerTotal,
  pricingMode,
  requestLines,
  sameLinePrices,
  storedOfferLines,
  unionCategoryIds,
} from './market-lines';
import { MarketFileRef, marketFileName } from './market-files';
import { MarketFilesService } from './market-files.service';
import { requestHeadline } from './market-text';
import { notifyMarket } from './market-notify';
import { MarketInsightsService } from './market-insights.service';
import { DEAL_ASK_DELAY_MS, DEAL_OUTCOMES, NO_REVEAL_OUTCOMES, TRADER_DEAL_REPORT_SELECT, endedAt, isFinalOutcome, showDealCard, traderDealReport } from './market-deals';
import { regionDistances } from '../geo/region-distances';
import { openingStatus, readOpeningHours } from '../traders/opening-hours';
import { DEFAULT_MARKET_SETTINGS, marketTimings, rankOffers } from './market-phase';
import { readMarketSettings } from './market-settings';
import { isManagedOffer, managedOfferColumns, managedMoveBlocked, paymentView, priceManagedOffer, requestMode, resolveMarketMode, traderManagedDealView } from './managed-market';
import { MONTRA_TRADER_ID, costPriceHistory, montraContact, montraContactCard, montraDealLocked, montraTraderCard, traderOwnOffer, withoutInternals } from './concierge-offers';
import { rankFeatured } from './market-featured';
import { CatalogItemRow, acceptUsedOf, batchSizes, capUsage, catalogImages, catalogSnapshot, conditionOf, mergeImages, ownExtraImages } from './market-batch';

/** A store item as the request pages show it (the «من كتالوج مونترا» card). */
type CatalogCard = { id: string; name: string; image: string | null };
/** A catalog-linked request's locked part, read from the store item. */
type CatalogLock = { id: string; title: string; description: string | null; categoryId: string | null; images: string[] };
/** Store item fields read for snapshots and cards. */
const CATALOG_ITEM_SELECT = { id: true, name: true, nameAr: true, description: true, descriptionAr: true, categoryId: true, images: true } as const;

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

/** An expired request may be extended (once) up to this long after it expired. */
const EXTEND_EXPIRED_WINDOW_MS = 7 * DAY_MS;
/** How long a draft opened by an integration client waits for its buyer before it is cancelled. */
export const DRAFT_TTL_MS = 14 * DAY_MS;

/** The integration link a draft is created with (IntegrationRfqOrigin columns). */
export interface DraftOrigin {
  clientId: string;
  linkId: string;
  externalTenantId: string;
  externalRef: string;
}

/** What a customer sees of a trader before and after tapping "contact". */
const TRADER_PUBLIC = {
  id: true,
  companyName: true,
  logo: true,
  rating: true,
  ratingCount: true,
  isVerified: true,
  isFoundingTrader: true,
  countryCode: true,
  governorate: true,
  city: true,
} satisfies Prisma.TraderProfileSelect;

/** The trader fields behind «تواصل»: only ever sent to a customer who revealed the contact. */
const TRADER_CONTACT = {
  phone: true,
  whatsappPhone: true,
  address: true,
  openingHours: true,
  countryRef: { select: { timezone: true } },
  user: { select: { loginPhone: true, phone: true } },
} satisfies Prisma.TraderProfileSelect;
const TRADER_CONTACT_KEYS = Object.keys(TRADER_CONTACT) as Array<keyof typeof TRADER_CONTACT>;

type TraderContactRow = {
  phone?: string | null;
  whatsappPhone?: string | null;
  address?: string | null;
  openingHours?: unknown;
  countryRef?: { timezone: string | null } | null;
  user?: { loginPhone: string | null; phone: string | null } | null;
};

/** Phone/WhatsApp (international, E.164) + address and hours, as POST /market/offers/:id/contact returns them. */
export function traderContactCard(tr: TraderContactRow, now: Date) {
  const phone = bestPhone(tr.phone, tr.user?.loginPhone, tr.user?.phone);
  const whatsapp = bestPhone(tr.whatsappPhone, tr.user?.loginPhone, tr.phone, tr.user?.phone);
  // Optional weekly hours, with «مفتوح حتى 9 م» worked out in the trader's country time zone.
  const hours = readOpeningHours(tr.openingHours);
  return {
    phone,
    whatsapp,
    whatsappUrl: whatsapp ? waLink(whatsapp) : null,
    address: tr.address ?? null,
    openingHours: hours,
    openingStatus: openingStatus(hours, tr.countryRef?.timezone, now),
  };
}

/** The trader object without its contact fields (they never leave in `trader`). */
function withoutContact<T extends object>(tr: T): Omit<T, keyof typeof TRADER_CONTACT> {
  const out = { ...tr } as Record<string, unknown>;
  for (const k of TRADER_CONTACT_KEYS) delete out[k];
  return out as Omit<T, keyof typeof TRADER_CONTACT>;
}

/** «سعر PRO» may be offered only to a verified technician/company (proType is set on approval). */
export function proPriceAllowed(u: { proType: string | null; proVerifiedAt: Date | null } | null | undefined): boolean {
  return !!(u?.proType && u?.proVerifiedAt);
}

/** Where a request is, as both sides see it. */
const REQUEST_PLACE = {
  countryCode: true,
  city: true,
  region: { select: { id: true, nameAr: true, nameEn: true } },
  country: { select: { code: true, nameAr: true, nameEn: true, currency: true, currencyDecimals: true } },
} satisfies Prisma.PartRequestSelect;

/**
 * What a trader sees of the customer: never their name or phone (the customer
 * makes contact), only whether they are a verified technician or company and
 * how active they are, so the trader can price accordingly.
 */
const REQUESTER_BADGE = {
  select: {
    proType: true,
    proVerifiedAt: true,
    proCompanyName: true,
    _count: { select: { partRequests: true } },
  },
} satisfies Prisma.UserDefaultArgs;

/** proVerifiedAt is read for proPriceAllowed only; requesterView never sends it. */
type Badge = {
  proType: 'TECHNICIAN' | 'COMPANY' | null;
  proVerifiedAt: Date | null;
  proCompanyName: string | null;
  _count: { partRequests: number };
};

function requesterView(u: Badge) {
  return {
    proType: u.proType,
    companyName: u.proType === 'COMPANY' ? u.proCompanyName : null,
    requestsCount: u._count.partRequests,
  };
}

type Place = {
  city: string | null;
  region: { nameAr: string; nameEn: string } | null;
  country: { nameAr: string; nameEn: string };
};

/** "المنوفية، مصر" / "Riyadh, Saudi Arabia" — for notifications. */
export function placeLabel(p: Place, locale: string): string {
  const parts = [p.city, p.region ? localizedName(p.region, locale) : null, localizedName(p.country, locale)].filter(Boolean);
  return [...new Set(parts)].join(locale === 'ar' ? '، ' : ', ');
}

type Options = Array<{ label: string; price: number }>;

/** Stored file references, tolerant of odd JSON. */
export function fileRefs(v: unknown): MarketFileRef[] {
  return (Array.isArray(v) ? v : v ? [v] : []).filter(
    (f): f is MarketFileRef => !!f && typeof (f as MarketFileRef).url === 'string' && typeof (f as MarketFileRef).name === 'string',
  );
}

/** File names typed by the other side, masked like text (the file content itself cannot be). */
export function maskFiles(v: unknown, placeholder: string): MarketFileRef[] {
  return fileRefs(v).map((f) => ({ ...f, name: maskText(f.name, placeholder) ?? '' }));
}

/** Offer text the customer sees before "contact": phones/links/e-mails masked. */
export function maskOffer<T extends { note: string | null; origin: string | null; options: unknown; lineItems?: unknown; attachment?: unknown }>(
  o: T,
  placeholder: string,
) {
  const note = o.note ? maskContacts(o.note, placeholder) : null;
  const origin = o.origin ? maskContacts(o.origin, placeholder) : null;
  const options = Array.isArray(o.options)
    ? (o.options as Options).map((op) => ({ ...op, label: maskText(op.label, placeholder) ?? '' }))
    : o.options;
  const lines = maskOfferLines(o.lineItems, placeholder);
  const files = fileRefs(o.attachment);
  const maskedFiles = maskFiles(o.attachment, placeholder);
  const masked =
    !!note?.masked ||
    !!origin?.masked ||
    lines.masked ||
    JSON.stringify(options) !== JSON.stringify(o.options) ||
    JSON.stringify(files) !== JSON.stringify(maskedFiles);
  return {
    ...o,
    note: note?.text ?? null,
    origin: origin?.text ?? null,
    options,
    lineItems: lines.items,
    attachment: maskedFiles[0] ?? null,
    contactMasked: masked,
  };
}

/** Total, lines sum, discount and "covers N/M lines" of an offer, for both sides. */
export function offerFigures(o: { minPrice: unknown; lineItems?: unknown }, lineCount: number) {
  const total = Number(o.minPrice);
  const linesSum = linesSumOf(o.lineItems);
  return {
    total,
    linesSum,
    discount: linesSum != null && linesSum > total ? Math.round((linesSum - total) * 1000) / 1000 : 0,
    coverage: coverage(o.lineItems, lineCount),
  };
}

const LINE_ERROR_KEYS: Record<string, MessageKey> = {
  NO_PRICES: 'market.offer.noPrices',
  UNKNOWN_LINE: 'market.offer.unknownLine',
  DUPLICATE_LINE: 'market.offer.duplicateLine',
  BAD_PRICE: 'market.offer.badPrice',
  BAD_TOTAL: 'market.offer.badTotal',
  TOTAL_ABOVE_SUM: 'market.offer.totalAboveSum',
  LINES_REQUIRED: 'market.offer.linesRequired',
  ONE_PRICING_MODE: 'market.offer.onePricingMode',
};

/** Masks contact details in every string value of a free-form JSON (request specs). */
function maskJsonStrings(value: unknown, placeholder: string, depth = 0): any {
  if (typeof value === 'string') return maskText(value, placeholder);
  if (depth > 4 || value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => maskJsonStrings(v, placeholder, depth + 1));
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, maskJsonStrings(v, placeholder, depth + 1)]));
}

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
    private readonly geo: GeoService,
    private readonly dispatcher: OpenMarketDispatcher,
    private readonly files: MarketFilesService,
    // Optional so unit tests that build the service by hand keep working.
    @Optional() private readonly insights?: MarketInsightsService,
    // Optional for the same reason: events for requests an integration client (ERP) opened.
    @Optional() private readonly outbox?: IntegrationOutboxService,
  ) {}

  /** The admin-configured timings (`market.*` settings), defaults when the insights service is absent (hand-built unit tests). */
  private async timings() {
    return marketTimings(this.insights ? await this.insights.settings() : DEFAULT_MARKET_SETTINGS);
  }

  /** 400 MANAGED_MULTI_LINE: quote requests with several lines are not supported in the managed mode (docs/OPEN_MARKET.md). */
  private managedMultiLine(locale: string): never {
    throw new BadRequestException({ statusCode: 400, code: 'MANAGED_MULTI_LINE', message: t(locale, 'market.managed.multiLine') });
  }

  private async localeOf(userId: string): Promise<string> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
    return u?.locale ?? 'ar';
  }

  private async traderUserId(traderId: string): Promise<string | null> {
    const tr = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { userId: true } });
    return tr?.userId ?? null;
  }

  private async traderLocale(traderId: string): Promise<string> {
    const tr = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { user: { select: { locale: true } } } });
    return tr?.user?.locale ?? 'ar';
  }

  /**
   * 400 unless every photo (general and per line) and voice note is one of our
   * own uploads: a public `/uploads` file (older apps), or (security audit
   * 2026-12-07) a private market file THIS user uploaded through
   * POST /market/files/photo|voice.
   */
  private async assertOwnMedia(userId: string, images: string[] | undefined, voiceNoteUrl: string | undefined | null, locale: string, lines?: RequestLine[] | null) {
    const all = [...(images ?? []), ...(lines ? lineImages(lines) : [])];
    const priv = (u: string | null | undefined) => !!u && !!marketFileName(u);
    const bad = foreignMedia(all.filter((u) => !priv(u)), priv(voiceNoteUrl) ? null : voiceNoteUrl, mediaBases());
    const privateImages = all.filter((u) => priv(u));
    if (privateImages.length || priv(voiceNoteUrl)) {
      bad.push(...(await this.files.foreignPrivateMedia(userId, privateImages, priv(voiceNoteUrl) ? voiceNoteUrl : null)));
    }
    if (bad.length) {
      throw new BadRequestException({ statusCode: 400, code: 'MEDIA_NOT_ALLOWED', message: t(locale, 'market.media.invalid'), urls: bad });
    }
  }

  /**
   * 429 MARKET_REQUEST_CAP when the customer already posted their daily
   * number of requests (rolling 24 h). A quote-cart batch counts once.
   */
  private async assertRequestCap(userId: string, user: { proType: string | null; proVerifiedAt: Date | null } | null, locale: string, now: Date) {
    const limits = marketLimits();
    const cap = requestCap(limits, !!(user?.proType && user?.proVerifiedAt));
    const rows = await this.prisma.partRequest.findMany({
      // Drafts opened by an integration client count when the buyer publishes them, not before.
      where: { userId, status: { not: 'DRAFT' }, createdAt: { gte: new Date(now.getTime() - DAY_MS) } },
      select: { batchId: true },
    });
    if (capUsage(rows) >= cap) {
      throw new HttpException(
        { statusCode: 429, code: 'MARKET_REQUEST_CAP', message: t(locale, 'market.cap.requests', { limit: cap }), limit: cap },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * The catalog part of catalog-linked requests (title, description snapshot,
   * active category, catalog photos), by store item id. 400
   * STORE_ITEM_NOT_FOUND for an unknown or hidden item.
   */
  private async catalogLocks(ids: string[], locale: string): Promise<Map<string, CatalogLock>> {
    const wanted = [...new Set(ids)];
    const out = new Map<string, CatalogLock>();
    if (!wanted.length) return out;
    const items = (await this.prisma.item.findMany({
      where: { id: { in: wanted }, isActive: true },
      select: CATALOG_ITEM_SELECT,
    })) as CatalogItemRow[];
    const missing = wanted.filter((id) => !items.some((i) => i.id === id));
    if (missing.length) {
      throw new BadRequestException({ statusCode: 400, code: 'STORE_ITEM_NOT_FOUND', message: t(locale, 'market.batch.storeItemNotFound'), storeItemIds: missing });
    }
    // An inactive catalog category is dropped (the request then goes out uncategorized).
    const catIds = [...new Set(items.map((i) => i.categoryId).filter((c): c is string => !!c))];
    const active = new Set(
      catIds.length ? (await this.prisma.category.findMany({ where: { id: { in: catIds }, isActive: true }, select: { id: true } })).map((c) => c.id) : [],
    );
    for (const it of items) {
      const snap = catalogSnapshot(it, locale);
      out.set(it.id, { id: it.id, ...snap, categoryId: snap.categoryId && active.has(snap.categoryId) ? snap.categoryId : null });
    }
    return out;
  }

  /** «من كتالوج مونترا» cards (name in the reader's language, first photo), by store item id. Deleted items are left out. */
  private async catalogCards(ids: Array<string | null | undefined>, locale: string): Promise<Map<string, CatalogCard>> {
    const wanted = [...new Set(ids.filter((x): x is string => !!x))];
    if (!wanted.length) return new Map();
    const items = (await this.prisma.item.findMany({ where: { id: { in: wanted } }, select: CATALOG_ITEM_SELECT })) as CatalogItemRow[];
    return new Map(items.map((it) => [it.id, { id: it.id, name: catalogSnapshot(it, locale).title, image: catalogImages(it.images, 1)[0] ?? null }]));
  }

  /** How many requests each batch holds (only batches present in `ids`). */
  private async batchSizesOf(ids: Array<string | null | undefined>): Promise<Map<string, number>> {
    const wanted = [...new Set(ids.filter((x): x is string => !!x))];
    if (!wanted.length) return new Map();
    const rows = await this.prisma.partRequest.groupBy({ by: ['batchId'], where: { batchId: { in: wanted } }, _count: { _all: true } });
    return batchSizes(rows as Array<{ batchId: string | null; _count: { _all?: number } }>);
  }

  /**
   * The other items of these batches that THIS trader also received (not
   * hidden by moderation), oldest first: { id, reference, title (masked), quantity }.
   */
  private async traderBatchSiblings(traderId: string, batchIds: Array<string | null | undefined>, placeholder: string) {
    const wanted = [...new Set(batchIds.filter((x): x is string => !!x))];
    const out = new Map<string, Array<{ id: string; reference: string; title: string; quantity: number }>>();
    if (!wanted.length) return out;
    const rows = await this.prisma.partRequestDispatch.findMany({
      where: { traderId, request: { batchId: { in: wanted }, hiddenAt: null } },
      select: { request: { select: { id: true, reference: true, title: true, quantity: true, batchId: true, createdAt: true } } },
    });
    const sorted = rows
      .map((r) => r.request)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.reference.localeCompare(b.reference));
    for (const r of sorted) {
      if (!r.batchId) continue;
      const list = out.get(r.batchId) ?? [];
      list.push({ id: r.id, reference: r.reference, title: maskText(r.title, placeholder) ?? '', quantity: r.quantity });
      out.set(r.batchId, list);
    }
    return out;
  }

  // ── customer ──────────────────────────────────────────────────────────────

  async createRequest(
    userId: string,
    dto: CreatePartRequestDto,
    now = new Date(),
    /** `createdByAdminId`: an admin opened it for the customer (concierge); the customer's own daily cap does not apply to that. */
    opts: { repostOfId?: string; createdByAdminId?: string; draft?: DraftOrigin } = {},
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { locale: true, proType: true, proVerifiedAt: true },
    });
    const locale = user?.locale ?? 'ar';

    // Daily cap (rolling 24 h), higher for verified technicians/companies. An admin opening
    // requests for a customer is limited per admin instead (ConciergeService).
    if (!opts.createdByAdminId && !opts.draft) await this.assertRequestCap(userId, user, locale, now);
    // Catalog-linked (quote cart): title, description, category and catalog photos come
    // from the store item; the customer's photos are extras and their note is customerNote.
    const catalog = dto.storeItemId ? (await this.catalogLocks([dto.storeItemId], locale)).get(dto.storeItemId)! : null;
    const ownImages = catalog ? ownExtraImages(dto.images, catalog.images) : dto.images;
    const lines = !catalog && dto.lines?.length ? cleanLines(dto.lines) : null;
    if (!catalog && dto.lines?.length && !lines?.length) throw new BadRequestException('Each line needs a name');
    const title = (
      catalog?.title ||
      dto.title?.trim() ||
      (lines ? autoTitle(lines) : mediaTitle(!!ownImages?.length || !!catalog?.images.length, !!dto.voiceNoteUrl))
    ).slice(0, 200);
    if (!title) throw new BadRequestException('Add a title or at least one line');
    await this.assertOwnMedia(userId, ownImages, dto.voiceNoteUrl, locale, lines);
    const attachments = await this.files.resolveOwn(userId, dto.attachments, locale);

    const country = await this.geo.enabledCountry(dto.countryCode);
    await this.geo.assertRegion(country.code, dto.regionId);
    // Matching uses the request category plus every line category.
    const requestCategoryId = catalog ? catalog.categoryId ?? undefined : dto.categoryId;
    const categoryIds = unionCategoryIds(requestCategoryId, lines ?? []);
    if (categoryIds.length && !catalog) {
      const found = await this.prisma.category.count({ where: { id: { in: categoryIds }, isActive: true } });
      if (found !== categoryIds.length) throw new BadRequestException('Unknown category');
    }
    if (!catalog && !lines && !dto.images?.length && !dto.description && !dto.voiceNoteUrl && !attachments.length && title.length < 5) {
      throw new BadRequestException('Add a photo, a voice note or a short description so traders know what you need');
    }
    const single = lines?.length === 1 ? lines[0] : null;
    const images = catalog ? mergeImages(catalog.images, ownImages ?? []) : dto.images;
    // Market mode (docs/OPEN_MARKET.md «وضع السوق»): stamped now and never changed by a later switch.
    const mode = resolveMarketMode(await readMarketSettings(this.prisma), country.code);
    if (mode === 'MANAGED' && (lines?.length ?? 1) > 1) this.managedMultiLine(locale);

    let request: { id: string; reference: string; title: string; categoryId: string | null } & Record<string, unknown> | null = null;
    for (let attempt = 0; attempt < 5 && !request; attempt++) {
      try {
        request = await this.prisma.partRequest.create({
          data: {
            reference: newRequestReference(),
            userId,
            categoryId: requestCategoryId ?? categoryIds[0] ?? null,
            title,
            description: catalog ? catalog.description : dto.description ?? null,
            images: images?.length ? images : undefined,
            storeItemId: catalog?.id ?? null,
            customerNote: dto.customerNote?.trim() || null,
            mode,
            voiceNoteUrl: dto.voiceNoteUrl ?? null,
            brand: dto.brand ?? single?.brand ?? null,
            specs: dto.specs ? (dto.specs as unknown as Prisma.InputJsonValue) : undefined,
            quantity: single?.quantity ?? dto.quantity ?? 1,
            lines: lines ? (lines as unknown as Prisma.InputJsonValue) : undefined,
            lineCount: lines?.length ?? 1,
            attachments: attachments.length ? (attachments as unknown as Prisma.InputJsonValue) : undefined,
            categories: categoryIds.length > 1 ? { createMany: { data: categoryIds.map((categoryId) => ({ categoryId })) } } : undefined,
            countryCode: country.code,
            regionId: dto.regionId ?? null,
            city: dto.city ?? null,
            source: dto.source ?? 'APP',
            acceptUsed: !!dto.acceptUsed,
            // A draft waits for its buyer for DRAFT_TTL_MS; the request clock starts when it is published.
            status: opts.draft ? 'DRAFT' : undefined,
            expiresAt: new Date(now.getTime() + (opts.draft ? DRAFT_TTL_MS : (await this.timings()).requestTtlMs)),
            repostOfId: opts.repostOfId ?? null,
            createdByAdminId: opts.createdByAdminId ?? null,
            integrationOrigin: opts.draft ? { create: opts.draft } : undefined,
          },
          select: { id: true, reference: true, title: true, categoryId: true, lineCount: true, storeItemId: true, customerNote: true, ...REQUEST_PLACE },
        });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    if (!request) throw new ConflictException('Could not create the request, please retry');
    track('market.request_posted', {
      userId,
      countryCode: country.code,
      props: {
        requestId: request.id,
        lineCount: lines?.length ?? 1,
        hasPhotos: !!images?.length,
        hasVoice: !!dto.voiceNoteUrl,
        source: dto.source ?? 'APP',
        repost: !!opts.repostOfId,
        ...(catalog ? { storeItemId: catalog.id } : {}),
      },
    });

    // A draft is not sent anywhere: its buyer publishes it (publishRequest).
    if (opts.draft) return { ...request, tradersNotified: 0 };

    // Next time the country is pre-selected.
    await this.prisma.user
      .update({ where: { id: userId }, data: { countryCode: country.code } })
      .catch(() => undefined);

    // Picks the traders and queues their rows; notices go out from the dispatcher.
    const traders = await this.dispatcher.enqueue(
      { id: request.id, userId, categoryId: request.categoryId, categoryIds, countryCode: country.code },
      now,
    );
    return { ...request, tradersNotified: traders };
  }

  /**
   * POST /market/requests/:id/publish: the buyer sends a draft (opened for them by
   * an integration client) to the traders. Same daily cap and fan-out as posting it
   * themselves; the request clock starts now. A client that opened it hears
   * `rfq.published` (in the same transaction as the status change).
   */
  async publishRequest(userId: string, id: string, now = new Date()) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true, proType: true, proVerifiedAt: true } });
    const locale = user?.locale ?? 'ar';
    const r = await this.prisma.partRequest.findFirst({
      where: { id, userId },
      select: { id: true, status: true, categoryId: true, countryCode: true, reference: true, lineCount: true, categories: { select: { categoryId: true } } },
    });
    if (!r) throw new NotFoundException('Request not found');
    if (r.status !== 'DRAFT') throw new ConflictException({ statusCode: 409, code: 'NOT_A_DRAFT', message: 'Only a draft can be published' });
    // A draft goes to traders now, so it takes the mode in force now (it was only a draft until this moment).
    const publishMode = resolveMarketMode(await readMarketSettings(this.prisma), r.countryCode);
    if (publishMode === 'MANAGED' && r.lineCount > 1) this.managedMultiLine(locale);
    await this.assertRequestCap(userId, user, locale, now);
    const expiresAt = new Date(now.getTime() + (await this.timings()).requestTtlMs);
    await this.prisma.$transaction(async (tx) => {
      // Conditional: two taps (or two devices) publish once.
      const res = await tx.partRequest.updateMany({ where: { id, userId, status: 'DRAFT' }, data: { status: 'OPEN', mode: publishMode, expiresAt, closedAt: null } });
      if (res.count !== 1) throw new ConflictException({ statusCode: 409, code: 'NOT_A_DRAFT', message: 'Only a draft can be published' });
      await this.outbox?.enqueueForRequest(tx, id, 'rfq.published', { requestId: id, reference: r.reference, status: 'OPEN', lineCount: r.lineCount, expiresAt: expiresAt.toISOString() }, now);
    });
    const categoryIds = [...new Set([r.categoryId, ...r.categories.map((c) => c.categoryId)].filter((c): c is string => !!c))];
    const tradersNotified = await this.dispatcher.enqueue({ id, userId, categoryId: r.categoryId, categoryIds, countryCode: r.countryCode }, now);
    track('market.request_posted', { userId, countryCode: r.countryCode, props: { requestId: id, lineCount: r.lineCount, source: 'DRAFT_PUBLISH' } });
    return { id, reference: r.reference, status: 'OPEN' as const, expiresAt, tradersNotified };
  }

  /**
   * Quote cart: POST /market/requests/batch. Every item becomes a normal
   * request (same expiry, place and voice note) sharing one `batchId`, and is
   * dispatched to its own category's traders. The daily cap counts the batch
   * once; the customer gets ONE confirmation notice; a trader matched by
   * several items gets one grouped notice (dispatcher).
   */
  async createBatch(userId: string, dto: CreatePartRequestBatchDto, now = new Date()) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { locale: true, proType: true, proVerifiedAt: true },
    });
    const locale = user?.locale ?? 'ar';
    await this.assertRequestCap(userId, user, locale, now);
    const catalog = await this.catalogLocks(dto.items.map((i) => i.storeItemId).filter((x): x is string => !!x), locale);

    // Per item: the locked catalog part or the customer's own title/description/category.
    const items = dto.items.map((it, index) => {
      const lock = it.storeItemId ? catalog.get(it.storeItemId)! : null;
      const own = lock ? ownExtraImages(it.images, lock.images) : ownExtraImages(it.images, []);
      const title = (lock?.title || it.title?.trim() || mediaTitle(own.length > 0, false)).slice(0, 200);
      if (!title) {
        throw new BadRequestException({ statusCode: 400, code: 'BATCH_ITEM_EMPTY', message: t(locale, 'market.batch.itemNeedsTitle'), index });
      }
      return {
        storeItemId: lock?.id ?? null,
        title,
        description: lock ? lock.description : it.description?.trim() || null,
        customerNote: it.customerNote?.trim() || null,
        categoryId: lock ? lock.categoryId : it.categoryId ?? null,
        own,
        images: lock ? mergeImages(lock.images, own) : own,
        quantity: it.quantity ?? 1,
        acceptUsed: acceptUsedOf(it.condition),
      };
    });

    // Same private-media rules as a single request: every photo and the voice note are ours.
    await this.assertOwnMedia(userId, items.flatMap((i) => i.own), dto.voiceNoteUrl, locale);
    const country = await this.geo.enabledCountry(dto.countryCode);
    await this.geo.assertRegion(country.code, dto.regionId);
    const freeCats = [...new Set(items.filter((i) => !i.storeItemId && i.categoryId).map((i) => i.categoryId as string))];
    if (freeCats.length) {
      const found = await this.prisma.category.count({ where: { id: { in: freeCats }, isActive: true } });
      if (found !== freeCats.length) throw new BadRequestException('Unknown category');
    }

    const batchId = randomUUID();
    const expiresAt = new Date(now.getTime() + (await this.timings()).requestTtlMs);
    const source = dto.source ?? 'APP';
    const batchMode = resolveMarketMode(await readMarketSettings(this.prisma), country.code);
    let rows: Array<{ id: string; reference: string; title: string; categoryId: string | null }> = [];
    // One INSERT for the whole batch (all or nothing); a reference clash is retried with new ones.
    for (let attempt = 0; attempt < 5 && !rows.length; attempt++) {
      const planned = items.map((i, n) => ({
        id: randomUUID(),
        reference: newRequestReference(),
        userId,
        batchId,
        storeItemId: i.storeItemId,
        categoryId: i.categoryId,
        title: i.title,
        description: i.description,
        customerNote: i.customerNote,
        images: i.images.length ? (i.images as unknown as Prisma.InputJsonValue) : undefined,
        voiceNoteUrl: dto.voiceNoteUrl ?? null,
        quantity: i.quantity,
        lineCount: 1,
        mode: batchMode,
        acceptUsed: i.acceptUsed,
        countryCode: country.code,
        regionId: dto.regionId ?? null,
        city: dto.city ?? null,
        source,
        expiresAt,
        // Keeps the cart order on every read (createdAt, then reference).
        createdAt: new Date(now.getTime() + n),
      }));
      if (new Set(planned.map((p) => p.reference)).size !== planned.length) continue;
      try {
        await this.prisma.partRequest.createMany({ data: planned });
        rows = planned.map((p) => ({ id: p.id, reference: p.reference, title: p.title, categoryId: p.categoryId }));
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    if (!rows.length) throw new ConflictException('Could not create the request, please retry');
    for (const [n, r] of rows.entries()) {
      track('market.request_posted', {
        userId,
        countryCode: country.code,
        props: {
          requestId: r.id,
          lineCount: 1,
          hasPhotos: items[n].images.length > 0,
          hasVoice: !!dto.voiceNoteUrl,
          source,
          repost: false,
          batchId,
          batchSize: rows.length,
          ...(items[n].storeItemId ? { storeItemId: items[n].storeItemId } : {}),
        },
      });
    }

    await this.prisma.user.update({ where: { id: userId }, data: { countryCode: country.code } }).catch(() => undefined);

    // Every item to its own category's traders, in one insert; the dispatcher groups a trader's items.
    const counts = await this.dispatcher.enqueueMany(
      rows.map((r) => ({ id: r.id, userId, categoryId: r.categoryId, categoryIds: r.categoryId ? [r.categoryId] : [], countryCode: country.code })),
      now,
    );
    const traders = await this.prisma.partRequestDispatch
      .findMany({ where: { requestId: { in: rows.map((r) => r.id) } }, select: { traderId: true }, distinct: ['traderId'] })
      .then((d) => d.length)
      .catch(() => Math.max(0, ...counts.values()));

    // ONE confirmation for the whole batch (not one per item).
    await notifyMarket(
      this.prisma,
      { userId },
      'market.batchPosted',
      { count: rows.length },
      `/market/batches/${batchId}`,
      { batchId, partRequestId: rows[0].id, reference: rows[0].reference, count: rows.length },
    );

    return {
      batchId,
      reference: rows[0].reference,
      requests: rows.map((r) => ({ id: r.id, reference: r.reference, title: r.title })),
      tradersNotified: traders,
    };
  }

  /** Edits the details of an open request that has not received any offer yet. */
  async updateRequest(userId: string, id: string, dto: UpdatePartRequestDto, now = new Date()) {
    const locale = await this.localeOf(userId);
    let lines: RequestLine[] | null = null;
    // Catalog-linked request (quote cart): title, description and catalog photos stay locked.
    let catalogImagesNow: string[] | null = null;
    if (dto.title !== undefined || dto.description !== undefined || dto.images !== undefined || dto.lines !== undefined) {
      const linked = await this.prisma.partRequest.findFirst({ where: { id, userId }, select: { storeItemId: true } });
      if (linked?.storeItemId) {
        const item = await this.prisma.item.findUnique({ where: { id: linked.storeItemId }, select: { images: true } });
        catalogImagesNow = catalogImages(item?.images);
        dto = { ...dto, title: undefined, description: undefined, lines: undefined } as UpdatePartRequestDto;
      }
    }
    const ownImages = catalogImagesNow && dto.images !== undefined ? ownExtraImages(dto.images, catalogImagesNow) : dto.images;
    if (dto.lines !== undefined) {
      const current = await this.prisma.partRequest.findFirst({
        where: { id, userId },
        select: { categoryId: true, categories: { select: { categoryId: true } } },
      });
      if (!current) throw new NotFoundException('Request not found');
      lines = cleanLines(dto.lines);
      if (!lines.length) throw new BadRequestException('Each line needs a name');
      // Matching stays as posted: line categories outside the current set are dropped.
      lines = keepKnownCategories(lines, [current.categoryId, ...current.categories.map((c) => c.categoryId)].filter((c): c is string => !!c));
    }
    await this.assertOwnMedia(userId, ownImages, dto.voiceNoteUrl, locale, lines);
    const attachments = dto.attachments !== undefined ? await this.files.resolveOwn(userId, dto.attachments, locale) : undefined;
    const data: Prisma.PartRequestUpdateManyMutationInput = { editedAt: now };
    if (lines) {
      data.lines = lines as unknown as Prisma.InputJsonValue;
      data.lineCount = lines.length;
      if (lines.length === 1) data.quantity = lines[0].quantity;
    }
    if (attachments !== undefined) data.attachments = attachments.length ? (attachments as unknown as Prisma.InputJsonValue) : Prisma.DbNull;
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description || null;
    if (ownImages !== undefined) {
      const images = catalogImagesNow ? mergeImages(catalogImagesNow, ownImages) : ownImages;
      data.images = images.length ? images : Prisma.DbNull;
    }
    if (dto.customerNote !== undefined) data.customerNote = dto.customerNote.trim() || null;
    if (dto.voiceNoteUrl !== undefined) data.voiceNoteUrl = dto.voiceNoteUrl || null;
    if (dto.brand !== undefined) data.brand = dto.brand || null;
    if (dto.specs !== undefined) data.specs = dto.specs as unknown as Prisma.InputJsonValue;
    if (dto.quantity !== undefined) data.quantity = dto.quantity;
    if (dto.city !== undefined) data.city = dto.city || null;
    const r = await this.prisma.partRequest.updateMany({
      where: { id, userId, status: { in: ['OPEN', 'DRAFT'] }, expiresAt: { gt: now }, offers: { none: {} } },
      data,
    });
    if (r.count !== 1) {
      const exists = await this.prisma.partRequest.findFirst({ where: { id, userId }, select: { id: true } });
      if (!exists) throw new NotFoundException('Request not found');
      throw new ConflictException({ statusCode: 409, code: 'REQUEST_LOCKED', message: t(locale, 'market.edit.locked') });
    }
    return this.getMyRequest(userId, id);
  }

  /**
   * One more request period (`market.requestTtlHours`), once: an open request gets it on
   * top of its current expiry; a request that expired in the last 7 days opens
   * again (its traders see it again).
   */
  async extendRequest(userId: string, id: string, now = new Date()) {
    const locale = await this.localeOf(userId);
    const r = await this.prisma.partRequest.findFirst({
      where: { id, userId },
      select: { id: true, status: true, expiresAt: true, closedAt: true, extendedAt: true },
    });
    if (!r) throw new NotFoundException('Request not found');
    const used = () => new ConflictException({ statusCode: 409, code: 'EXTEND_USED', message: t(locale, 'market.extend.used') });
    if (r.extendedAt) throw used();
    const recentlyExpired =
      r.status === 'EXPIRED' && (r.closedAt ?? r.expiresAt).getTime() >= now.getTime() - EXTEND_EXPIRED_WINDOW_MS;
    if (r.status !== 'OPEN' && !recentlyExpired) throw new ConflictException('Only an open or recently expired request can be extended');
    const base = Math.max(now.getTime(), r.expiresAt.getTime());
    const expiresAt = new Date(base + (await this.timings()).requestTtlMs);
    const res = await this.prisma.partRequest.updateMany({
      where: { id, userId, extendedAt: null, status: r.status },
      data: { expiresAt, extendedAt: now, status: 'OPEN', closedAt: null, expiryNoticeAt: null },
    });
    if (res.count !== 1) throw used();
    return { id, status: 'OPEN' as const, expiresAt };
  }

  /** Posts an ended request (expired, closed or cancelled) again as a new one. */
  async repostRequest(userId: string, id: string, now = new Date()) {
    const r = await this.prisma.partRequest.findFirst({
      where: { id, userId },
      select: {
        status: true,
        title: true,
        description: true,
        images: true,
        voiceNoteUrl: true,
        categoryId: true,
        brand: true,
        specs: true,
        quantity: true,
        countryCode: true,
        regionId: true,
        city: true,
        source: true,
        lines: true,
        attachments: true,
        acceptUsed: true,
        storeItemId: true,
        customerNote: true,
        categories: { select: { categoryId: true } },
      },
    });
    if (!r) throw new NotFoundException('Request not found');
    if (r.status === 'OPEN' || r.status === 'DRAFT') throw new ConflictException('This request is still open');
    // Catalog-linked: reposted against the catalog again when the item is still listed
    // (its photos are re-added by createRequest); otherwise as a free request.
    const stillListed = r.storeItemId
      ? !!(await this.prisma.item.findFirst({ where: { id: r.storeItemId, isActive: true }, select: { id: true } }))
      : false;
    const bases = mediaBases();
    // Old rows may hold links from before the allow-list: keep only our own files.
    // Private market files (same owner) are kept too; createRequest re-checks ownership.
    const own = (u: string, kind: 'image' | 'voice') => isOwnMediaUrl(u, kind, bases) || !!marketFileName(u);
    const images = (Array.isArray(r.images) ? (r.images as string[]) : []).filter((u) => own(u, 'image'));
    const voice = r.voiceNoteUrl && own(r.voiceNoteUrl, 'voice') ? r.voiceNoteUrl : undefined;
    let categoryId: string | undefined;
    if (r.categoryId) {
      const cat = await this.prisma.category.findFirst({ where: { id: r.categoryId, isActive: true }, select: { id: true } });
      categoryId = cat?.id;
    }
    // Lines (new-style requests only): own photos only, inactive categories dropped.
    let lines: CreatePartRequestDto['lines'];
    if (Array.isArray(r.lines) && r.lines.length) {
      const stored = requestLines({ ...r, lines: r.lines });
      const lineCats = [...new Set(stored.map((l) => l.categoryId).filter((c): c is string => !!c))];
      const active = new Set(
        lineCats.length
          ? (await this.prisma.category.findMany({ where: { id: { in: lineCats }, isActive: true }, select: { id: true } })).map((c) => c.id)
          : [],
      );
      lines = stored.map(({ no: _no, categoryId: cat, images: imgs, unit, brand, partNumber, notes, ...l }) => ({
        ...l,
        unit: unit ?? undefined,
        brand: brand ?? undefined,
        partNumber: partNumber ?? undefined,
        notes: notes ?? undefined,
        images: imgs.filter((u) => own(u, 'image')),
        categoryId: cat && active.has(cat) ? cat : undefined,
      }));
    }
    const dto: CreatePartRequestDto = {
      title: r.title,
      lines,
      // Same owner: their own files can be attached again.
      attachments: fileRefs(r.attachments).map((f) => f.url),
      description: r.description ?? undefined,
      images: images.length ? images : undefined,
      voiceNoteUrl: voice,
      categoryId,
      brand: r.brand ?? undefined,
      specs: (r.specs as unknown as CreatePartRequestDto['specs']) ?? undefined,
      quantity: r.quantity,
      countryCode: r.countryCode,
      regionId: r.regionId ?? undefined,
      city: r.city ?? undefined,
      source: r.source === 'WEB' ? 'WEB' : 'APP',
      acceptUsed: r.acceptUsed,
      storeItemId: stillListed ? r.storeItemId ?? undefined : undefined,
      customerNote: r.customerNote ?? undefined,
    };
    return this.createRequest(userId, dto, now, { repostOfId: id });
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
          lineCount: true,
          images: true,
          status: true,
          // Counted live so offers hidden by moderation are left out
          // (the stored offersCount includes them).
          _count: { select: { offers: { where: { status: 'ACTIVE', ...VISIBLE_OFFER } } } },
          expiresAt: true,
          extendedAt: true,
          repostOfId: true,
          batchId: true,
          storeItemId: true,
          customerNote: true,
          createdAt: true,
          ...REQUEST_PLACE,
          offers: {
            where: { status: 'ACTIVE', ...VISIBLE_OFFER },
            orderBy: { minPrice: 'asc' },
            take: 1,
            select: { minPrice: true, currency: true },
          },
        },
      }),
      this.prisma.partRequest.count({ where }),
    ]);
    const sizes = await this.batchSizesOf(items.map((r) => r.batchId));
    return {
      items: items.map(({ offers, _count, ...r }) => ({
        ...r,
        // Quote cart: how many requests were sent together (1 for a single request).
        batchSize: r.batchId ? sizes.get(r.batchId) ?? 1 : 1,
        offersCount: _count.offers,
        bestPrice: offers[0]?.minPrice ?? null,
      })),
      total,
      page,
      limit,
    };
  }

  /** GET /market/requests/batches/:batchId — my quote-cart batch: its requests (cart order) with offers count and status. */
  async getMyBatch(userId: string, batchId: string) {
    const rows = await this.prisma.partRequest.findMany({
      where: { userId, batchId },
      orderBy: [{ createdAt: 'asc' }, { reference: 'asc' }],
      select: {
        id: true,
        reference: true,
        title: true,
        quantity: true,
        acceptUsed: true,
        images: true,
        voiceNoteUrl: true,
        storeItemId: true,
        customerNote: true,
        status: true,
        hiddenAt: true,
        expiresAt: true,
        createdAt: true,
        ...REQUEST_PLACE,
        _count: { select: { offers: { where: { status: 'ACTIVE', ...VISIBLE_OFFER } } } },
        offers: { where: { status: 'ACTIVE', ...VISIBLE_OFFER }, orderBy: { minPrice: 'asc' }, take: 1, select: { minPrice: true, currency: true } },
      },
    });
    if (!rows.length) throw new NotFoundException('Request not found');
    const first = rows[0];
    const requests = rows.map(({ offers, _count, acceptUsed, hiddenAt, voiceNoteUrl: _voice, ...r }) => ({
      ...r,
      condition: conditionOf(acceptUsed),
      hidden: !!hiddenAt,
      batchId,
      batchSize: rows.length,
      offersCount: _count.offers,
      bestPrice: offers[0]?.minPrice ?? null,
    }));
    return {
      batchId,
      reference: first.reference,
      createdAt: first.createdAt,
      countryCode: first.countryCode,
      city: first.city,
      region: first.region,
      country: first.country,
      voiceNoteUrl: first.voiceNoteUrl,
      batchSize: rows.length,
      offersCount: requests.reduce((n, r) => n + r.offersCount, 0),
      requests,
    };
  }

  /** How far a request got: traders it was sent to, how many looked at it (opened or declined), and its active offers. */
  async requestReach(requestId: string, offersCount: number) {
    const [sentTo, seenBy] = await Promise.all([
      this.prisma.partRequestDispatch.count({ where: { requestId } }),
      this.prisma.partRequestDispatch.count({ where: { requestId, OR: [{ seenAt: { not: null } }, { declinedAt: { not: null } }] } }),
    ]);
    return { sentTo, seenBy: Math.min(seenBy, sentTo), offers: offersCount };
  }

  async getMyRequest(userId: string, id: string, now = new Date()) {
    const [request, locale] = await Promise.all([
      this.prisma.partRequest.findFirst({
        where: { id, userId },
        include: {
          category: { select: { id: true, name: true, nameAr: true } },
          region: REQUEST_PLACE.region,
          country: REQUEST_PLACE.country,
          _count: { select: { offers: true } },
          offers: {
            where: { status: { in: ['ACTIVE', 'EXPIRED'] }, ...VISIBLE_OFFER },
            orderBy: [{ status: 'asc' }, { minPrice: 'asc' }],
            include: {
              // Contact fields are read for every offer but sent only for contacted ones (`contact` below).
              trader: { select: { ...TRADER_PUBLIC, regionId: true, ...TRADER_CONTACT } },
              reveals: { where: { userId }, select: { createdAt: true } },
              reviews: { where: { userId }, select: { rating: true, comment: true, excludedReason: true } },
            },
          },
        },
      }),
      this.localeOf(userId),
    ]);
    if (!request) throw new NotFoundException('Request not found');
    const limits = marketLimits();
    const placeholder = t(locale, 'market.contactHidden');
    // hiddenById / createdByAdminId are admins' user ids: never sent to the customer.
    const { _count, offers: sortedOffers, hiddenById: _hiddenBy, createdByAdminId: _createdBy, lines: storedLines, attachments, ...rest } = request;
    const ended = (request.closedAt ?? request.expiresAt).getTime();
    const reqLines = requestLines({ ...request, lines: storedLines });
    // Profit switch (SUBSCRIPTION): subscribed traders first; deal confirmation; price hints.
    const extras = await this.customerExtras(request, reqLines, sortedOffers, now);
    const offers = extras.offers;
    // «3 كم»: requester region ↔ trader region centres (null when either is unknown).
    const distances = await regionDistances(
      this.prisma,
      request.regionId,
      sortedOffers.map((o) => [o.traderId, o.trader.regionId] as [string, string | null]),
    );
    const firstRevealAt = sortedOffers.reduce<Date | null>((min, o) => {
      const at = o.reveals[0]?.createdAt;
      return at && (!min || at < min) ? at : min;
    }, null);
    const batchSize = request.batchId ? (await this.batchSizesOf([request.batchId])).get(request.batchId) ?? 1 : 1;
    const reach = await this.requestReach(request.id, request.offersCount);
    // Only read when a Montra offer is on the page: the number the customer reaches Montra on.
    const montraNumber = sortedOffers.some((o) => o.montraBranded) ? montraContact(await readMarketSettings(this.prisma), request.countryCode) : null;
    // Managed mode: where the customer's order through Montra stands (payment, fulfilment). No trader, no cost, no margin.
    const managedOrder = requestMode(request) === 'MANAGED' ? await this.managedOrderView(request.id) : null;
    return {
      ...rest,
      mode: requestMode(request),
      managedOrder,
      batchSize,
      // «اتبعت لـ N تاجر، شافه M، وجالك K عرض»: counts only, never trader identities.
      reach,
      // When the «اشتريت؟» question comes (DEAL_ASK_DELAY_MS after the first contact), for the UI copy.
      dealAskDelayMs: DEAL_ASK_DELAY_MS,
      // null once the customer gave a final answer (only NOT_YET keeps the question open).
      dealAskAt: firstRevealAt && !isFinalOutcome(extras.deal?.outcome ?? null) ? new Date(firstRevealAt.getTime() + DEAL_ASK_DELAY_MS) : null,
      deal: extras.deal,
      dealCard: extras.dealCard,
      revealedTraders: extras.revealedTraders,
      lines: reqLines,
      attachments: fileRefs(attachments),
      canEdit: (request.status === 'OPEN' || request.status === 'DRAFT') && request.expiresAt > now && _count.offers === 0,
      // A draft opened by a linked system (ERP) waits for the buyer to publish it.
      canPublish: request.status === 'DRAFT' && request.expiresAt > now,
      canExtend:
        !request.extendedAt &&
        (request.status === 'OPEN' || (request.status === 'EXPIRED' && ended >= now.getTime() - EXTEND_EXPIRED_WINDOW_MS)),
      canRepost: request.status !== 'OPEN' && request.status !== 'DRAFT',
      offers: offers.map(({ reveals, reviews, priceHistory, ...raw }) => {
        const contactedAt = reveals[0]?.createdAt ?? null;
        // Admin-only columns (source, cost, sell, margin, who entered it) never leave in a customer payload.
        const montra = raw.montraBranded === true;
        // A managed offer is a trader's own offer shown as Montra's: the customer never reaches the trader,
        // so what the trader typed (note, origin, labels, file) stays masked even after the order.
        const managedOffer = isManagedOffer(raw);
        const o = withoutInternals(raw);
        const base = {
          ...o,
          // «مونترا»: no real trader id, name, rating, region distance or ranking hints.
          montra,
          managed: managedOffer,
          traderId: montra ? MONTRA_TRADER_ID : o.traderId,
          contacted: !!contactedAt,
          contactedAt,
          rateableAt: contactedAt ? rateableAt(contactedAt, limits) : null,
          previousMinPrice: o.priceUpdatedAt ? previousMinPrice(priceHistory) : null,
          myReview: reviews[0] ?? null,
          ...offerFigures(o, request.lineCount),
          subscriber: !montra && extras.subscribers.has(o.traderId),
          // «مميز»: the trader is featured in this request's category (only while the feature is on).
          featured: !montra && extras.featured.has(o.traderId),
          // «صفقة مؤكدة»: I confirmed buying from this trader (my rating carries the badge).
          confirmedDeal: montra
            ? extras.deal?.outcome === 'BOUGHT' && extras.deal.offerId === o.id
            : extras.deal?.outcome === 'BOUGHT' && extras.deal.traderId === o.traderId,
          trader: montra
            ? montraTraderCard(request.countryCode, locale)
            : { ...withoutContact(o.trader), confirmedDeals: extras.confirmed.get(o.traderId) ?? 0 },
          marketHints: extras.hintsFor(o),
          proPrice: !!o.proPrice,
          distanceKm: montra ? null : distances.get(o.traderId) ?? null,
        };
        // Phones typed in the note show only once the customer chose to contact.
        // Already contacted: the numbers come with the page, so the app never has to
        // re-reveal (POST …/contact) just to show them again. Not contacted: `contact` is null.
        if (managedOffer) {
          return {
            ...maskOffer({ ...base, lineItems: null, attachment: null }, placeholder),
            attachment: null,
            contact: contactedAt ? montraContactCard(montraNumber) : null,
          };
        }
        return contactedAt
          ? {
              ...base,
              lineItems: storedOfferLines(o.lineItems),
              attachment: fileRefs(o.attachment)[0] ?? null,
              contactMasked: false,
              contact: montra ? montraContactCard(montraNumber) : traderContactCard(o.trader, now),
            }
          : { ...maskOffer(base, placeholder), contact: null };
      }),
    };
  }

  /** My managed deal on a request (only when the customer ordered MY offer): own price, status, payable. */
  private async traderManagedDeal(requestId: string, traderId: string) {
    const d = await this.prisma.marketDeal.findFirst({
      where: { requestId, managed: true, traderId },
      select: { fulfilmentStatus: true, paymentStatus: true, costAmount: true, currency: true, payableBookedAt: true },
    });
    return d ? traderManagedDealView(d) : null;
  }

  /** The customer's Montra order on a managed request, or null before they order. Sell price only. */
  private async managedOrderView(requestId: string) {
    const deal = await this.prisma.marketDeal.findFirst({
      where: { requestId, managed: true },
      select: { id: true, offerId: true, sellAmount: true, currency: true, fulfilmentStatus: true, fulfilmentNote: true, paymentStatus: true, paymentChargeId: true, paidAt: true, answeredAt: true },
    });
    if (!deal) return null;
    const charge = deal.paymentChargeId
      ? await this.prisma.platformCharge.findUnique({ where: { id: deal.paymentChargeId }, select: { id: true, status: true, method: true, rejectionReason: true, referenceCode: true, proofImageUrl: true } })
      : null;
    const pay = paymentView(charge);
    return {
      dealId: deal.id,
      offerId: deal.offerId,
      amount: Number(deal.sellAmount ?? 0),
      currency: deal.currency,
      fulfilmentStatus: deal.fulfilmentStatus,
      payment: {
        chargeId: charge?.id ?? null,
        referenceCode: charge?.referenceCode ?? null,
        status: deal.paymentStatus === 'PAID' ? 'PAID' : pay.status,
        method: pay.method,
        rejectionReason: pay.rejectionReason,
        hasReceipt: !!charge?.proofImageUrl,
        paidAt: deal.paidAt,
      },
      orderedAt: deal.answeredAt,
    };
  }

  /**
   * What the request page adds around the offers: subscriber ranking (phase
   * SUBSCRIPTION), the deal-confirmation answer and card, revealed traders
   * (the «من مين؟» choices), confirmed deals per trader and the «قريب من متوسط
   * السوق» hint per priced line. Without MarketInsightsService (unit tests)
   * everything is neutral.
   */
  private async customerExtras<
    O extends {
      traderId: string;
      status: string;
      minPrice: unknown;
      lineItems: unknown;
      options: unknown;
      reveals: Array<{ createdAt: Date }>;
      trader: { id: string; companyName: string };
      montraBranded?: boolean;
    },
  >(
    request: {
      id: string;
      status: string;
      expiresAt: Date;
      closedAt: Date | null;
      countryCode: string;
      categoryId: string | null;
      quantity: number;
      dealAskCount: number;
    },
    lines: RequestLine[],
    offers: O[],
    now: Date,
  ) {
    const revealed = offers.filter((o) => o.reveals.length);
    // A Montra-branded offer never names the real trader («مونترا» instead).
    const revealedTraders = revealed.map((o) =>
      o.montraBranded ? { id: MONTRA_TRADER_ID, companyName: montraTraderCard(request.countryCode, 'ar').companyName } : { id: o.traderId, companyName: o.trader.companyName },
    );
    const firstRevealAt = revealed.length ? new Date(Math.min(...revealed.map((o) => o.reveals[0].createdAt.getTime()))) : null;
    if (!this.insights) {
      return {
        offers,
        deal: null,
        dealCard: false,
        revealedTraders,
        subscribers: new Set<string>(),
        featured: new Set<string>(),
        confirmed: new Map<string, number>(),
        hintsFor: () => [] as unknown[],
      };
    }
    const traderIds = offers.map((o) => o.traderId);
    const [settings, subscribers, featured, confirmed, deal, stats] = await Promise.all([
      this.insights.settings(),
      this.insights.subscriberIds(traderIds, now),
      // «ظهور مميز»: empty while market.featuredEnabled is off.
      this.insights.featuredIds(traderIds, request.categoryId, request.countryCode, now),
      this.insights.confirmedDeals(traderIds),
      this.prisma.marketDeal.findUnique({
        where: { requestId: request.id },
        select: { outcome: true, traderId: true, offerId: true, amount: true, currency: true, answeredAt: true, source: true },
      }),
      offers.length ? this.insights.lineMarketStats(request.countryCode, lines, now) : Promise.resolve({} as Record<number, { median: number; count: number; currency: string }>),
    ]);
    const hintsFor = (o: { lineItems: unknown; options: unknown }) => {
      const items = storedOfferLines(o.lineItems);
      const out: Array<{ line: number; near: true; median: number; count: number }> = [];
      if (items) {
        for (const it of items) {
          const h = it.alternative ? null : this.insights!.hintFor(it.unitPrice, stats[it.line]);
          if (h) out.push({ line: it.line, ...h });
        }
      } else if (lines.length === 1) {
        const prices = (Array.isArray(o.options) ? (o.options as Array<{ price: number }>) : []).map((x) => Number(x.price)).filter((n) => n > 0);
        if (prices.length) {
          const h = this.insights!.hintFor(Math.min(...prices) / Math.max(1, request.quantity || 1), stats[1]);
          if (h) out.push({ line: 1, ...h });
        }
      }
      return out;
    };
    return {
      // Subscribers first (phase SUBSCRIPTION), then featured traders right after
      // the cheapest active offer, which always stays first (market-featured.ts).
      offers: rankFeatured(
        rankOffers(offers, settings.phase, subscribers),
        featured,
        settings.featuredEnabled,
        (o) => Number(o.minPrice),
        (o) => o.status === 'ACTIVE',
      ),
      // A deal on a Montra offer names «مونترا», never the real trader.
      deal: deal
        ? (({ source, ...d }) => ({ ...d, traderId: source === 'CONCIERGE' ? MONTRA_TRADER_ID : d.traderId, amount: d.amount === null ? null : Number(d.amount) }))(deal)
        : null,
      dealCard: showDealCard({ firstRevealAt, outcome: deal?.outcome ?? null, status: endedAt(request, now) && request.status === 'OPEN' ? 'EXPIRED' : request.status, dealAskCount: request.dealAskCount }, now),
      // Without a reveal the card offers only «اشتريت من مكان آخر / لم أشترِ بعد / عدلت عن الشراء».
      dealOutcomes: firstRevealAt ? DEAL_OUTCOMES : NO_REVEAL_OUTCOMES,
      revealedTraders,
      subscribers,
      featured,
      confirmed,
      hintsFor,
    };
  }

  /** "Contact the trader": the trader's numbers, and the record that this offer won the customer's attention. */
  async revealContact(userId: string, offerId: string) {
    const offer = await this.prisma.partOffer.findUnique({
      where: { id: offerId },
      include: {
        request: { select: { userId: true, countryCode: true, title: true, lineCount: true } },
        trader: { select: { ...TRADER_PUBLIC, ...TRADER_CONTACT } },
      },
    });
    if (!offer || offer.request.userId !== userId || offer.hiddenAt) throw new NotFoundException('Offer not found');
    // Managed mode: no contact, no phone, no WhatsApp link: the customer orders through Montra instead.
    if (isManagedOffer(offer)) {
      throw new ConflictException({ statusCode: 409, code: 'MANAGED_NO_CONTACT', message: t(await this.localeOf(userId), 'market.managed.noContact') });
    }
    if (offer.montraBranded) return this.revealMontraOffer(userId, offer);

    const firstReveal = await this.prisma.partOfferContactReveal
      .create({ data: { offerId, userId } })
      .then(() => {
        track('market.contact_revealed', { userId, countryCode: offer.request.countryCode, props: { requestId: offer.requestId, offerId } });
        return true;
      })
      .catch((err) => {
        if (!isUniqueViolation(err)) throw err;
        return false;
      });
    if (firstReveal) {
      // «عميل اطّلع على رقمك»: the trader (owner + SALES team) hears about it once; never the customer's phone.
      await notifyMarket(
        this.prisma,
        { traderId: offer.traderId },
        'market.revealed',
        { title: requestHeadline(offer.request.title, offer.request.lineCount, 'ar') },
        `/dashboard/market/${offer.requestId}`,
        { partRequestId: offer.requestId, offerId, audience: 'work' },
      );
    }

    const tr = offer.trader;
    // International (E.164): the customer may be calling from another country.
    const card = traderContactCard(tr, new Date());
    return {
      trader: {
        id: tr.id,
        companyName: tr.companyName,
        logo: tr.logo,
        rating: tr.rating,
        ratingCount: tr.ratingCount,
        isVerified: tr.isVerified,
        isFoundingTrader: tr.isFoundingTrader,
        countryCode: tr.countryCode,
        address: card.address,
        openingHours: card.openingHours,
        openingStatus: card.openingStatus,
      },
      // «بعد … سنسألك: هل اشتريت؟» — the deal question comes this long after the first contact.
      dealAskDelayMs: DEAL_ASK_DELAY_MS,
      phone: card.phone,
      whatsapp: card.whatsapp,
      whatsappUrl: card.whatsappUrl,
      // The offer text unmasked, now that the customer chose this trader.
      note: offer.note,
      options: offer.options,
      origin: offer.origin,
      lineItems: storedOfferLines(offer.lineItems),
      attachment: fileRefs(offer.attachment)[0] ?? null,
    };
  }

  /**
   * «اطلب عبر مونترا»: choosing a Montra-branded offer (concierge item 3). The customer gets Montra's number,
   * never the trader's; the choice is recorded as a BOUGHT deal at the sell price with the margin and a
   * fulfilment status Montra tracks (PENDING_PICKUP → PICKED_UP → DELIVERED). The real trader is not told, not asked
   * «هل تمت الصفقة؟» and not rated: the reveal row is created with those steps already marked done.
   */
  private async revealMontraOffer(
    userId: string,
    offer: {
      id: string;
      requestId: string;
      traderId: string;
      currency: string;
      note: string | null;
      options: unknown;
      origin: string | null;
      costAmount: Prisma.Decimal | null;
      sellAmount: Prisma.Decimal | null;
      marginAmount: Prisma.Decimal | null;
      request: { countryCode: string };
    },
  ) {
    const now = new Date();
    const first = await this.prisma.partOfferContactReveal
      .create({ data: { offerId: offer.id, userId, traderAskedAt: now, reviewRequestedAt: now } })
      .then(() => true)
      .catch((err) => {
        if (!isUniqueViolation(err)) throw err;
        return false;
      });
    // A Montra deal already on its way (picked up / delivered) is never replaced by choosing another Montra offer:
    // that would reset the fulfilment Montra is tracking and swap the recorded price and margin.
    const current = first
      ? await this.prisma.marketDeal.findUnique({ where: { requestId: offer.requestId }, select: { source: true, fulfilmentStatus: true } })
      : null;
    if (first && !montraDealLocked(current)) {
      track('market.contact_revealed', { userId, countryCode: offer.request.countryCode, props: { requestId: offer.requestId, offerId: offer.id, montra: true } });
      const money ={ amount: offer.sellAmount, currency: offer.currency, costAmount: offer.costAmount, sellAmount: offer.sellAmount, marginAmount: offer.marginAmount };
      await this.prisma.marketDeal.upsert({
        where: { requestId: offer.requestId },
        create: {
          market: 'OPEN', userId, requestId: offer.requestId, offerId: offer.id, traderId: offer.traderId, outcome: 'BOUGHT',
          countryCode: offer.request.countryCode, source: 'CONCIERGE', answeredAt: now, fulfilmentStatus: 'PENDING_PICKUP', fulfilmentUpdatedAt: now, ...money,
        },
        // The customer had answered «لسه» before: this choice replaces it.
        update: { offerId: offer.id, traderId: offer.traderId, outcome: 'BOUGHT', source: 'CONCIERGE', answeredAt: now, fulfilmentStatus: 'PENDING_PICKUP', fulfilmentUpdatedAt: now, ...money },
      });
    }
    const card = montraContactCard(montraContact(await readMarketSettings(this.prisma), offer.request.countryCode));
    const trader = montraTraderCard(offer.request.countryCode, await this.localeOf(userId));
    return {
      trader: { ...trader, address: null, openingHours: null, openingStatus: null },
      montra: true,
      dealAskDelayMs: DEAL_ASK_DELAY_MS,
      phone: card.phone,
      whatsapp: card.whatsapp,
      whatsappUrl: card.whatsappUrl,
      note: offer.note,
      options: offer.options,
      origin: offer.origin,
      lineItems: null,
      attachment: null,
    };
  }

  async closeRequest(userId: string, id: string, status: 'CLOSED' | 'CANCELLED', now = new Date()) {
    // A draft can be cancelled (dismissed) but not "closed": nothing was ever asked of traders.
    const statuses = status === 'CANCELLED' ? (['OPEN', 'DRAFT'] as const) : (['OPEN'] as const);
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.partRequest.updateMany({
        where: { id, userId, status: { in: [...statuses] } },
        data: { status, closedAt: now },
      });
      if (r.count !== 1) throw new NotFoundException('Open request not found');
      const offersCount = await tx.partOffer.count({ where: { requestId: id, status: 'ACTIVE' } });
      await this.outbox?.enqueueForRequest(tx, id, 'rfq.closed', { requestId: id, status, reason: status === 'CANCELLED' ? 'CANCELLED_BY_BUYER' : 'CLOSED_BY_BUYER', offersCount }, now);
    });
    return { id, status };
  }

  /**
   * Rates the trader of an offer the customer contacted. One review per
   * (customer, offer). See market-policy.ts `ratingDecision` for who may rate
   * and which ratings count.
   */
  async rateOffer(userId: string, offerId: string, dto: RateOfferDto, now = new Date()) {
    const reveal = await this.prisma.partOfferContactReveal.findUnique({
      where: { offerId_userId: { offerId, userId } },
      select: {
        createdAt: true,
        user: { select: { id: true, createdAt: true, proVerifiedAt: true, loginPhone: true, phone: true, locale: true } },
        offer: {
          select: {
            traderId: true,
            montraBranded: true,
            trader: { select: { userId: true, phone: true, whatsappPhone: true, user: { select: { loginPhone: true, phone: true } } } },
          },
        },
      },
    });
    if (!reveal) throw new ForbiddenException('You can rate a trader after contacting them');
    // A Montra offer has no trader to rate: Montra answers for it.
    if (reveal.offer.montraBranded) throw new ForbiddenException('This offer is fulfilled by Montra and cannot be rated');
    const limits = marketLimits();
    const tr = reveal.offer.trader;
    const locale = reveal.user.locale ?? 'ar';
    const decision = ratingDecision(
      {
        now,
        revealedAt: reveal.createdAt,
        rater: {
          id: reveal.user.id,
          createdAt: reveal.user.createdAt,
          proVerifiedAt: reveal.user.proVerifiedAt,
          phones: [reveal.user.loginPhone, reveal.user.phone],
        },
        trader: { userId: tr.userId, phones: [tr.phone, tr.whatsappPhone, tr.user?.loginPhone, tr.user?.phone] },
      },
      limits,
    );
    if (decision.allowed === false) {
      const message =
        decision.reason === 'TOO_SOON'
          ? t(locale, 'market.rating.tooSoon', { hours: Math.round(limits.ratingMinDelayMs / 3_600_000) })
          : decision.reason === 'OWN_TRADER'
            ? t(locale, 'market.rating.ownTrader')
            : t(locale, 'market.rating.samePhone');
      throw new ForbiddenException({ statusCode: 403, code: `RATING_${decision.reason}`, message, retryAt: decision.retryAt ?? null });
    }
    try {
      await this.prisma.review.create({
        data: {
          userId,
          traderId: reveal.offer.traderId,
          partOfferId: offerId,
          rating: dto.rating,
          comment: dto.comment ?? null,
          isVerified: true,
          excludedReason: decision.excludedReason,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException('You already rated this offer');
      throw err;
    }
    await this.refreshTraderRating(reveal.offer.traderId).catch((err) =>
      this.logger.warn(`Trader rating refresh failed: ${(err as Error).message}`),
    );
    return { rated: true, counted: !decision.excludedReason };
  }

  /**
   * Recomputes TraderProfile.rating and ratingCount: hidden (isPublic=false)
   * and excluded reviews are left out, each customer counts once. Public so
   * moderation (hide/unhide a review) can call it.
   */
  async refreshTraderRating(traderId: string): Promise<{ average: number; count: number }> {
    const rows = await this.prisma.review.findMany({
      where: { traderId },
      select: { userId: true, rating: true, createdAt: true, isPublic: true, excludedReason: true },
    });
    const agg = aggregateRatings(rows);
    await this.prisma.traderProfile.update({ where: { id: traderId }, data: { rating: agg.average, ratingCount: agg.count } });
    return agg;
  }

  // ── trader ────────────────────────────────────────────────────────────────

  async traderIdFor(userId: string): Promise<string> {
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId }, select: { id: true, isActive: true } });
    if (!trader || !trader.isActive) throw new NotFoundException('Trader profile not found');
    return trader.id;
  }

  /**
   * Sends a trader the open requests matching its categories/countries (after
   * sign-up, activation or a settings change). Bounded and asynchronous: the
   * dispatcher picks it up within seconds.
   */
  async queueBackfill(traderId: string): Promise<void> {
    await this.dispatcher.queueBackfill(traderId);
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
    await this.queueBackfill(traderId).catch((err) => this.logger.warn(`Backfill queue failed: ${(err as Error).message}`));
    return this.getTraderCategories(traderId);
  }

  async getServedCountries(traderId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { countryCode: true, servedCountries: { select: { countryCode: true } } },
    });
    return { home: trader?.countryCode ?? null, exportsTo: trader?.servedCountries.map((c) => c.countryCode) ?? [] };
  }

  /** Countries a trader exports to, beyond its own (whose requests it always gets). */
  async setServedCountries(traderId: string, countryCodes: string[]) {
    const all = await this.geo.countries(true);
    const known = new Set(all.map((c) => c.code));
    const codes = [...new Set(countryCodes.map((c) => c.toUpperCase()))];
    for (const c of codes) if (!known.has(c)) throw new BadRequestException(`Unknown country ${c}`);
    await this.prisma.$transaction([
      this.prisma.traderServedCountry.deleteMany({ where: { traderId, countryCode: { notIn: codes } } }),
      this.prisma.traderServedCountry.createMany({
        data: codes.map((countryCode) => ({ traderId, countryCode })),
        skipDuplicates: true,
      }),
    ]);
    await this.queueBackfill(traderId).catch((err) => this.logger.warn(`Backfill queue failed: ${(err as Error).message}`));
    return this.getServedCountries(traderId);
  }

  /**
   * Requests sent to this trader, newest first.
   *  - (no tab) open requests; `new`: open, not offered yet; `offered`: open, with my offer;
   *  - `closed`: requests that are no longer open (expired, closed, cancelled);
   *  - `history`: every request I sent an offer on, any status (my past offers).
   */
  async traderInbox(traderId: string, q: TraderInboxQueryDto, now = new Date()) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const open: Prisma.PartRequestWhereInput = { status: 'OPEN', expiresAt: { gt: now } };
    const ended: Prisma.PartRequestWhereInput = { OR: [{ status: { not: 'OPEN' } }, { expiresAt: { lte: now } }] };
    let request: Prisma.PartRequestWhereInput;
    let declinedAt: null | undefined = null;
    switch (q.tab) {
      case 'new':
        request = { ...open, offers: { none: { traderId } } };
        break;
      case 'offered':
        request = { ...open, offers: { some: { traderId } } };
        break;
      case 'closed':
        request = ended;
        declinedAt = undefined;
        break;
      case 'history':
        request = { offers: { some: { traderId } } };
        declinedAt = undefined;
        break;
      default:
        request = open;
    }
    const where: Prisma.PartRequestDispatchWhereInput = {
      traderId,
      ...(declinedAt === null ? { declinedAt: null } : {}),
      request: { ...request, hiddenAt: null },
    };
    const [rows, total, locale] = await Promise.all([
      this.prisma.partRequestDispatch.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          seenAt: true,
          declinedAt: true,
          backfill: true,
          request: {
            select: {
              id: true,
              reference: true,
              title: true,
              lineCount: true,
              images: true,
              brand: true,
              quantity: true,
              status: true,
              ...REQUEST_PLACE,
              offersCount: true,
              expiresAt: true,
              createdAt: true,
              batchId: true,
              // OPEN | MANAGED: «طلب عبر مونترا» badge in the inbox.
              mode: true,
              user: REQUESTER_BADGE,
              offers: {
                where: { traderId },
                select: {
                  id: true,
                  minPrice: true,
                  // Montra-branded offers: the trader is shown the price they quoted (cost), never the sell price.
                  montraBranded: true,
                  costAmount: true,
                  currency: true,
                  status: true,
                  createdAt: true,
                  priceUpdatedAt: true,
                  lineItems: true,
                  _count: { select: { reveals: true } },
                  // The trader's own deal answer sits on the earliest reveal (reportTraderDeal).
                  reveals: { orderBy: { createdAt: 'asc' }, take: 1, select: TRADER_DEAL_REPORT_SELECT },
                },
              },
            },
          },
        },
      }),
      this.prisma.partRequestDispatch.count({ where }),
      this.traderLocale(traderId),
    ]);
    const placeholder = t(locale, 'market.contactHidden');
    // «صفقة مؤكدة»: the customer said they bought from me.
    const dealRows = await this.prisma.marketDeal.findMany({
      where: { requestId: { in: rows.filter((x) => x.request.offers.length).map((x) => x.request.id) } },
      select: { requestId: true, traderId: true, outcome: true, amount: true, currency: true },
    });
    const deals = new Map(dealRows.map((d) => [d.requestId, d]));
    // Quote cart: «ضمن طلب من N قطع» and the items of the batch I also received.
    const batchIds = rows.map((x) => x.request.batchId);
    const [sizes, siblings] = await Promise.all([this.batchSizesOf(batchIds), this.traderBatchSiblings(traderId, batchIds, placeholder)]);
    return {
      items: rows.map(({ seenAt, declinedAt: declined, backfill, request: { offers, user, title, ...r } }) => {
        const mine = offers[0];
        const deal = deals.get(r.id);
        return {
          ...r,
          batchSize: r.batchId ? sizes.get(r.batchId) ?? 1 : 1,
          batchSiblings: r.batchId ? (siblings.get(r.batchId) ?? []).filter((x) => x.id !== r.id) : [],
          title: maskText(title, placeholder) ?? '',
          status: r.status === 'OPEN' && r.expiresAt <= now ? ('EXPIRED' as const) : r.status,
          requester: requesterView(user as Badge),
          seen: !!seenAt,
          declined: !!declined,
          backfill,
          myOffer: mine
            ? {
                id: mine.id,
                minPrice: mine.montraBranded && mine.costAmount != null ? mine.costAmount : mine.minPrice,
                currency: mine.currency,
                status: mine.status,
                createdAt: mine.createdAt,
                priceUpdatedAt: mine.priceUpdatedAt,
                contacted: mine._count.reveals > 0,
                // BOUGHT from me → confirmed (with the amount when given); BOUGHT from someone else → lost.
                deal: deal
                  ? deal.outcome === 'BOUGHT'
                    ? deal.traderId === traderId
                      ? {
                          status: 'CONFIRMED' as const,
                          amount: mine.montraBranded && mine.costAmount != null ? Number(mine.costAmount) : deal.amount === null ? null : Number(deal.amount),
                          currency: deal.currency,
                        }
                      : { status: 'LOST' as const }
                    : deal.outcome === 'BOUGHT_ELSEWHERE' || deal.outcome === 'GAVE_UP'
                      ? { status: 'LOST' as const }
                      : null
                  : null,
                dealConfirmed: deal?.outcome === 'BOUGHT' && deal.traderId === traderId,
                // My «هل تمت الصفقة؟» answer (SOLD / NOT_SOLD): «تم الإبلاغ» instead of asking again.
                dealReport: traderDealReport(mine.reveals[0], mine.currency),
                total: Number(mine.montraBranded && mine.costAmount != null ? mine.costAmount : mine.minPrice),
                coverage: coverage(mine.lineItems, r.lineCount),
              }
            : null,
        };
      }),
      total,
      page,
      limit,
    };
  }

  /** Simple numbers for the trader's market page. */
  async traderStats(traderId: string, now = new Date()) {
    const since30 = new Date(now.getTime() - 30 * DAY_MS);
    const [received, received30, declined, offersSent, offers30, contacted, profile] = await Promise.all([
      this.prisma.partRequestDispatch.count({ where: { traderId } }),
      this.prisma.partRequestDispatch.count({ where: { traderId, createdAt: { gte: since30 } } }),
      this.prisma.partRequestDispatch.count({ where: { traderId, declinedAt: { not: null }, request: { offers: { none: { traderId } } } } }),
      this.prisma.partOffer.count({ where: { traderId } }),
      this.prisma.partOffer.count({ where: { traderId, createdAt: { gte: since30 } } }),
      this.prisma.partOffer.count({ where: { traderId, reveals: { some: {} } } }),
      this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { rating: true, ratingCount: true } }),
    ]);
    const confirmedDeals = await this.prisma.marketDeal.count({ where: { traderId, outcome: 'BOUGHT' } });
    // Requests that came through this trader's own shop QR sticker (growth item 5).
    const [shopRequests, shopRequests30, scansAgg] = await Promise.all([
      this.prisma.partRequestAttribution.count({ where: { shopTraderId: traderId } }),
      this.prisma.partRequestAttribution.count({ where: { shopTraderId: traderId, createdAt: { gte: since30 } } }),
      this.prisma.growthQrCode.aggregate({ where: { kind: 'SHOP', traderId }, _sum: { scans: true } }),
    ]);
    return {
      /** Requests from customers who scanned my shop's QR sticker. */
      shopRequests,
      shopRequests30d: shopRequests30,
      shopScans: scansAgg._sum.scans ?? 0,
      /** Customers who confirmed they bought from me («صفقات مؤكدة»). */
      confirmedDeals,
      requestsReceived: received,
      requestsReceived30d: received30,
      offersSent,
      offersSent30d: offers30,
      declined,
      /** Offers that the customer opened the contact of. */
      contacted,
      /** Share of received requests answered with an offer, %. */
      responseRate: percent(offersSent, received),
      /** Share of my offers whose contact was revealed, %. */
      contactRate: percent(contacted, offersSent),
      rating: profile?.rating ?? 0,
      ratingCount: profile?.ratingCount ?? 0,
    };
  }

  /**
   * One request as a trader sees it (never the customer's identity or phone;
   * phones typed in the text are masked). Opening it marks the dispatch seen,
   * which cancels the WhatsApp fallback.
   */
  async traderGetRequest(traderId: string, id: string, now = new Date()) {
    const dispatch = await this.prisma.partRequestDispatch.findUnique({
      where: { requestId_traderId: { requestId: id, traderId } },
      select: { seenAt: true },
    });
    if (!dispatch) throw new NotFoundException('Request not found');
    await assertRequestVisibleToTrader(this.prisma, id);
    if (!dispatch.seenAt) {
      await this.prisma.partRequestDispatch.update({
        where: { requestId_traderId: { requestId: id, traderId } },
        data: { seenAt: now },
      });
    }
    const [request, locale] = await Promise.all([
      this.prisma.partRequest.findUnique({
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
          categoryId: true,
          lines: true,
          lineCount: true,
          attachments: true,
          batchId: true,
          storeItemId: true,
          customerNote: true,
          mode: true,
          ...REQUEST_PLACE,
          user: REQUESTER_BADGE,
          status: true,
          offersCount: true,
          expiresAt: true,
          editedAt: true,
          createdAt: true,
          category: { select: { id: true, name: true, nameAr: true } },
          offers: {
            where: { traderId },
            include: {
              _count: { select: { reveals: true } },
              // The trader's own deal answer sits on the earliest reveal (reportTraderDeal).
              reveals: { orderBy: { createdAt: 'asc' }, take: 1, select: TRADER_DEAL_REPORT_SELECT },
            },
          },
        },
      }),
      this.traderLocale(traderId),
    ]);
    if (!request) throw new NotFoundException('Request not found');
    const placeholder = t(locale, 'market.contactHidden');
    const { offers, user, title, description, brand, specs, lines, attachments, customerNote, ...rest } = request;
    const { _count: mineCount, reveals: mineReveals, ...mine } = offers[0] ?? ({} as never);
    const hasOffer = offers.length > 0;
    const managedRequest = requestMode(request) === 'MANAGED';
    // «طلب عبر مونترا»: the deal and the payable of my managed offer (my own price only; never the customer's price or margin).
    const managedDeal = managedRequest && hasOffer ? await this.traderManagedDeal(id, traderId) : null;
    // Quote cart: batch chip + the items of the batch I also received; the catalog card.
    const [sizes, siblings, cards] = await Promise.all([
      this.batchSizesOf([request.batchId]),
      this.traderBatchSiblings(traderId, [request.batchId], placeholder),
      this.catalogCards([request.storeItemId], locale),
    ]);
    return {
      ...rest,
      mode: requestMode(request),
      managed: managedRequest,
      batchSize: request.batchId ? sizes.get(request.batchId) ?? 1 : 1,
      batchSiblings: request.batchId ? (siblings.get(request.batchId) ?? []).filter((x) => x.id !== request.id) : [],
      catalogItem: request.storeItemId ? cards.get(request.storeItemId) ?? null : null,
      customerNote: maskText(customerNote, placeholder),
      lines: requestLines({ ...request, lines }).map((l) => maskLine(l, placeholder)),
      // The customer's file names masked; the file content cannot be (see docs/OPEN_MARKET.md).
      attachments: maskFiles(attachments, placeholder),
      title: maskText(title, placeholder) ?? '',
      description: maskText(description, placeholder),
      brand: maskText(brand, placeholder),
      specs: maskJsonStrings(specs, placeholder),
      requester: requesterView(user as Badge),
      // The «سعر PRO» switch on the offer form: same rule as submitOffer enforces.
      proPriceAllowed: proPriceAllowed(user as Badge),
      myOffer: hasOffer
        ? {
            // The trader's own row, minus the admin-only columns; a Montra-branded offer shows the quoted price.
            ...traderOwnOffer(mine),
            lineItems: storedOfferLines(mine.lineItems),
            attachment: fileRefs(mine.attachment)[0] ?? null,
            // Managed offers keep the customer's earlier price in the history: the trader reads their own (`cost`).
            previousMinPrice: mine.priceUpdatedAt ? previousMinPrice(mine.montraBranded ? costPriceHistory(mine.priceHistory) : mine.priceHistory) : null,
            ...offerFigures({ ...mine, minPrice: mine.montraBranded && mine.costAmount != null ? mine.costAmount : mine.minPrice }, request.lineCount),
            managedDeal,
            // Same as the list: the customer revealed my contact on this offer.
            contacted: (mineCount?.reveals ?? 0) > 0,
            // My «هل تمت الصفقة؟» answer (SOLD / NOT_SOLD + amount + reportedAt), else null.
            dealReport: traderDealReport(mineReveals?.[0], mine.currency),
          }
        : null,
    };
  }

  async submitOffer(traderId: string, requestId: string, dto: SubmitOfferDto, now = new Date()) {
    const dispatch = await this.prisma.partRequestDispatch.findUnique({
      where: { requestId_traderId: { requestId, traderId } },
      include: {
        request: {
          select: {
            id: true,
            userId: true,
            status: true,
            expiresAt: true,
            title: true,
            lineCount: true,
            lines: true,
            quantity: true,
            brand: true,
            categoryId: true,
            countryCode: true,
            mode: true,
            country: { select: { currency: true, currencyDecimals: true } },
            user: { select: { proType: true, proVerifiedAt: true } },
          },
        },
      },
    });
    if (!dispatch) throw new NotFoundException('Request not found');
    const req = dispatch.request;
    if (req.status !== 'OPEN' || req.expiresAt <= now) throw new ConflictException('This request no longer accepts offers');
    await assertCanOffer(this.prisma, traderId, requestId, now);

    // Prices are always in the request country's currency.
    const { currency, currencyDecimals } = req.country;
    const locale = await this.traderLocale(traderId);
    const fail = (code: string, extra: Record<string, number> = {}): never => {
      throw new BadRequestException({ statusCode: 400, code, message: t(locale, LINE_ERROR_KEYS[code] ?? 'market.offer.noPrices', extra), ...extra });
    };
    // «سعر PRO» only for a verified technician/company requester (docs/API_V2.md).
    const proAllowed = proPriceAllowed(req.user);
    if (dto.proPrice === true && !proAllowed) {
      throw new BadRequestException({ statusCode: 400, code: 'PRO_PRICE_NOT_ALLOWED', message: t(locale, 'market.offer.proPriceNotAllowed') });
    }
    const mode = pricingMode(req.lineCount, !!dto.options?.length, !!dto.lines?.length);
    if (mode.ok === false) return fail(mode.code);
    let options: Options;
    let lineItems: ReturnType<typeof storedOfferLines> = null;
    if (mode.ok && mode.mode === 'LINES') {
      const cleaned = cleanOfferLines(dto.lines, requestLines(req), currencyDecimals);
      if (cleaned.ok === false) return fail(cleaned.code, cleaned.line ? { line: cleaned.line } : {});
      const total = offerTotal(cleaned.items, dto.total, currencyDecimals);
      if (total.ok === false) return fail(total.code, { linesSum: total.linesSum });
      lineItems = cleaned.items;
      // Older apps read `options`: one price, the total.
      options = [{ label: '', price: total.total }];
    } else {
      options = cleanOptions(dto.options ?? [], currencyDecimals);
      if (!options.length) fail('NO_PRICES');
    }
    // PUT semantics for the file: `attachments` omitted → the offer keeps its file; `[]` → removed; `[url]` → replaced.
    const attachment =
      dto.attachments === undefined
        ? undefined
        : (await this.files.resolveOwn((await this.traderUserId(traderId)) ?? '', dto.attachments, locale))[0] ?? null;

    const existing = await this.prisma.partOffer.findUnique({
      where: { requestId_traderId: { requestId, traderId } },
      select: { id: true, status: true, source: true, options: true, lineItems: true, minPrice: true, priceHistory: true, priceUpdatedAt: true, costAmount: true, montraBranded: true },
    });
    // An offer an admin entered for the trader (concierge) is changed by that admin only.
    if (existing?.source === 'CONCIERGE') throw new ConflictException('This offer was entered by Montra on your behalf; ask Montra to change it');

    // Managed mode: the customer is quoted trader price + Montra's margin as «مونترا»; the trader's own price
    // stays in the admin-only cost columns. One price per part (the customer sees one Montra price).
    const managed = requestMode(req) === 'MANAGED';
    let customerOptions: Options = options;
    let managedCols: ReturnType<typeof managedOfferColumns> | null = null;
    if (managed) {
      if (lineItems || options.length !== 1) {
        throw new BadRequestException({ statusCode: 400, code: 'MANAGED_ONE_PRICE', message: t(locale, 'market.managed.onePrice') });
      }
      const priced = priceManagedOffer(await readMarketSettings(this.prisma, true), req.countryCode, options[0].price, currencyDecimals);
      if (priced.ok === false) {
        throw new ConflictException({ statusCode: 409, code: 'MANAGED_MARGIN_MISSING', message: t(locale, 'market.managed.noMargin') });
      }
      managedCols = managedOfferColumns(priced);
      customerOptions = managedCols.options;
      // Once the customer ordered this offer through Montra the price is settled: it cannot change under them.
      if (existing) {
        const ordered = await this.prisma.marketDeal.count({ where: { requestId, managed: true, offerId: existing.id, NOT: { fulfilmentStatus: 'CANCELLED' } } });
        if (ordered) throw new ConflictException({ statusCode: 409, code: 'MANAGED_LOCKED', message: t(locale, 'market.managed.locked') });
      }
    }

    const limits = marketLimits();
    if (!existing) {
      // Profit switch (market.phase QUOTA/SUBSCRIPTION): monthly quota on NEW offers, 402 with an upsell.
      await this.insights?.assertCanSendNew(traderId, locale, now);
      // Daily cap on new offers (edits are free).
      const trader = await this.prisma.traderProfile.findUnique({
        where: { id: traderId },
        select: { isVerified: true, user: { select: { locale: true } } },
      });
      const cap = offerCap(limits, !!trader?.isVerified);
      // Offers an admin entered for the trader (concierge) do not use the trader's daily allowance.
      const used = await this.prisma.partOffer.count({ where: { traderId, source: 'TRADER', createdAt: { gte: new Date(now.getTime() - DAY_MS) } } });
      if (used >= cap) {
        throw new HttpException(
          { statusCode: 429, code: 'MARKET_OFFER_CAP', message: t(trader?.user?.locale, 'market.cap.offers', { limit: cap }), limit: cap },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const priceChanged =
      !!existing &&
      (managedCols && existing.montraBranded
        ? Number(existing.minPrice) !== managedCols.minPrice || Number(existing.costAmount) !== options[0].price
        : !samePrices(existing.options as unknown as Options, options) || !sameLinePrices(existing.lineItems, lineItems));
    const data = {
      options: customerOptions as unknown as Prisma.InputJsonValue,
      // The offer total for line offers (sorting and price history), else the cheapest option.
      minPrice: minPrice(customerOptions),
      ...(managedCols ? { montraBranded: true, costAmount: managedCols.costAmount, sellAmount: managedCols.sellAmount, marginAmount: managedCols.marginAmount } : {}),
      lineItems: lineItems ? (lineItems as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
      ...(attachment === undefined
        ? {}
        : { attachment: attachment ? (attachment as unknown as Prisma.InputJsonValue) : Prisma.DbNull }),
      currency,
      isAgent: dto.isAgent ?? null,
      origin: dto.origin ?? null,
      warrantyMonths: dto.warrantyMonths ?? null,
      deliveryDays: dto.deliveryDays ?? null,
      note: dto.note ?? null,
      validUntil: offerValidUntil(dto.validUntil, now),
      status: 'ACTIVE' as const,
      // Omitted on an edit keeps the current flag (older apps do not send it), unless
      // the requester is no longer a verified pro: then the flag is cleared.
      ...(!proAllowed ? { proPrice: false } : dto.proPrice === undefined ? {} : { proPrice: dto.proPrice }),
      ...(existing && priceChanged
        ? {
            priceHistory: appendPriceHistory(existing.priceHistory, {
              at: now.toISOString(),
              minPrice: Number(existing.minPrice),
              options: existing.options as unknown as Options,
              // Managed: this snapshot is the customer's; the trader's own earlier price rides along under `cost`.
              ...(managed && existing.costAmount != null
                ? { cost: { minPrice: Number(existing.costAmount), options: [{ label: '', price: Number(existing.costAmount) }] } }
                : {}),
              ...(storedOfferLines(existing.lineItems)
                ? { lines: storedOfferLines(existing.lineItems)!.map((i) => ({ line: i.line, unitPrice: i.unitPrice })) }
                : {}),
            }) as unknown as Prisma.InputJsonValue,
            priceUpdatedAt: now,
          }
        : {}),
    };

    let offer;
    if (existing) {
      // Re-activating a withdrawn/expired offer counts it again (and the buyer's system hears about it).
      offer = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.partOffer.update({ where: { id: existing.id }, data });
        if (existing.status !== 'ACTIVE') {
          await tx.partRequest.update({ where: { id: requestId }, data: { offersCount: { increment: 1 } } });
          await this.emitOfferReceived(tx, requestId, updated, currency, coverage(lineItems, req.lineCount), now);
        }
        return updated;
      });
    } else {
      try {
        offer = await this.prisma.$transaction(async (tx) => {
          // Quota re-check under the trader row lock (count + insert atomic):
          // two offers sent at once cannot both pass a quota with one slot left.
          await this.insights?.assertCanSendNew(traderId, locale, now, tx);
          const created = await tx.partOffer.create({ data: { ...data, requestId, traderId } });
          await tx.partRequest.update({ where: { id: requestId }, data: { offersCount: { increment: 1 } } });
          await this.emitOfferReceived(tx, requestId, created, currency, coverage(lineItems, req.lineCount), now);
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
      track('market.offer_sent', { countryCode: req.countryCode, props: { requestId, offerId: offer.id, optionCount: options.length } });
      await this.announceOffer(req, offer.id, customerOptions, currency, currencyDecimals, now, coverage(lineItems, req.lineCount));
    } else if (priceChanged) {
      // Prices of an offer the customer already saw (and maybe contacted) changed.
      const recent = existing.priceUpdatedAt && now.getTime() - existing.priceUpdatedAt.getTime() < limits.priceNoticeMinGapMs;
      if (!recent) {
        await this.announcePriceChange(req, traderId, offer.id, Number(existing.minPrice), minPrice(customerOptions), currency, currencyDecimals, managed).catch(
          (err) => this.logger.warn(`Price-change notice failed: ${(err as Error).message}`),
        );
      }
    }
    // A managed offer carries the customer's price and Montra's margin in its columns: the trader gets their own view.
    return managed ? traderOwnOffer(offer) : offer;
  }

  /**
   * `rfq.offer_received` for an integration client's request, inside the offer's transaction.
   * Allow-listed on purpose: an opaque offer id, the total and the coverage. Never the trader,
   * the cost or the margin (customers do not see suppliers, docs/MONTRA_ECOSYSTEM_ARCHITECTURE ARCH-16).
   */
  private async emitOfferReceived(
    tx: Prisma.TransactionClient,
    requestId: string,
    offer: { id: string; minPrice: unknown; currency: string | null; deliveryDays?: number | null },
    currency: string,
    cover: { priced: number; of: number },
    now: Date,
  ) {
    await this.outbox?.enqueueForRequest(
      tx,
      requestId,
      'rfq.offer_received',
      {
        requestId,
        offerId: offer.id,
        total: Number(offer.minPrice),
        currency: offer.currency ?? currency,
        coverage: { priced: cover.priced, of: cover.of, full: cover.priced >= cover.of },
        deliveryDays: offer.deliveryDays ?? null,
      },
      now,
    );
  }

  /** In-app + push to the customer for a new offer (also used when an admin enters one: concierge). */
  async announceOffer(
    req: { id: string; userId: string; title: string; lineCount: number },
    offerId: string,
    options: Options,
    currency: string,
    currencyDecimals: number,
    now: Date,
    cover: { priced: number; of: number },
  ) {
    const texts = (locale: string) => {
      const price = formatMoney(minPrice(options), currency, currencyDecimals, locale);
      const title = requestHeadline(req.title, req.lineCount, locale);
      return {
        title: t(locale, 'market.newOffer.title'),
        body:
          req.lineCount > 1
            ? t(locale, 'market.newOffer.bodyLines', { title: req.title, priced: cover.priced, count: cover.of, price })
            : options.length > 1
              ? t(locale, 'market.newOffer.bodyMany', { title, count: options.length, price })
              : t(locale, 'market.newOffer.body', { title, price }),
      };
    };
    const notified = await this.push.sendToUsers([req.userId], (locale) => ({
      ...texts(locale),
      data: { screen: 'request', id: req.id },
    }));
    const inApp = texts(await this.localeOf(req.userId));
    await this.notifications
      .create({
        userId: req.userId,
        type: 'PART_OFFER_RECEIVED',
        title: inApp.title,
        message: inApp.body,
        link: `/market/requests/${req.id}`,
        metadata: { partRequestId: req.id, offerId },
      })
      .catch(() => undefined);
    if (notified.has(req.userId)) {
      // Counted as announced so the WhatsApp batch skips it.
      await this.prisma.partRequest.update({
        where: { id: req.id },
        data: { offersNotified: { increment: 1 }, lastCustomerNoticeAt: now },
      });
    }
  }

  /** In-app + push (no WhatsApp template exists for this; see docs/OPEN_MARKET.md). */
  private async announcePriceChange(
    req: { id: string; userId: string; title: string; lineCount: number },
    traderId: string,
    offerId: string,
    previous: number,
    current: number,
    currency: string,
    currencyDecimals: number,
    /** Managed request: the offer is Montra's, never name the trader. */
    asMontra = false,
  ) {
    const trader = asMontra ? null : await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { companyName: true } });
    const texts = (locale: string) => ({
      title: asMontra ? (locale === 'en' ? 'Montra updated its price' : 'عدّلت مونترا سعر عرضها') : t(locale, 'market.offerUpdated.title'),
      body: t(locale, 'market.offerUpdated.body', {
        title: requestHeadline(req.title, req.lineCount, locale),
        name: asMontra ? (locale === 'en' ? 'Montra' : 'مونترا') : trader?.companyName ?? '',
        price: formatMoney(current, currency, currencyDecimals, locale),
        previous: formatMoney(previous, currency, currencyDecimals, locale),
      }),
    });
    await this.push.sendToUsers([req.userId], (locale) => ({ ...texts(locale), data: { screen: 'request', id: req.id, offerId } }));
    const inApp = texts(await this.localeOf(req.userId));
    await this.notifications
      .create({
        userId: req.userId,
        // No dedicated type (enum change avoided); `metadata.kind` tells them apart.
        type: 'PART_OFFER_RECEIVED',
        title: inApp.title,
        message: inApp.body,
        link: `/market/requests/${req.id}`,
        metadata: { partRequestId: req.id, offerId, kind: 'OFFER_UPDATED', previousMinPrice: previous, minPrice: current },
      })
      .catch(() => undefined);
  }

  async withdrawOffer(traderId: string, requestId: string) {
    const offer = await this.prisma.partOffer.findUnique({
      where: { requestId_traderId: { requestId, traderId } },
      select: { id: true, status: true, source: true, montraBranded: true },
    });
    if (!offer || offer.status !== 'ACTIVE') throw new NotFoundException('Active offer not found');
    // A managed offer the customer already ordered through Montra cannot be withdrawn under them.
    if (offer.montraBranded) {
      const ordered = await this.prisma.marketDeal.count({ where: { requestId, managed: true, offerId: offer.id, NOT: { fulfilmentStatus: 'CANCELLED' } } });
      if (ordered) throw new ConflictException({ statusCode: 409, code: 'MANAGED_LOCKED', message: t(await this.traderLocale(traderId), 'market.managed.locked') });
    }
    if (offer.source === 'CONCIERGE') throw new ConflictException('This offer was entered by Montra on your behalf; ask Montra to withdraw it');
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
  async declineRequest(
    traderId: string,
    requestId: string,
    now = new Date(),
    why: { reason?: string; note?: string } = {},
  ) {
    const r = await this.prisma.partRequestDispatch.updateMany({
      where: { requestId, traderId },
      data: {
        declinedAt: now,
        seenAt: now,
        // Optional, for supply analytics (which categories lack stock, prices nobody knows).
        declineReason: why.reason ?? null,
        declineNote: why.reason ? why.note?.slice(0, 500) ?? null : null,
      },
    });
    if (r.count !== 1) throw new NotFoundException('Request not found');
    return { declined: true, reason: why.reason ?? null };
  }

  /**
   * «هل تمت الصفقة؟» from the trader's side: from `market.traderDealAskHours` after a
   * customer revealed the trader's contact on this offer, the trader may say
   * SOLD (optional approximate amount, request currency) or NOT_SOLD. Stored
   * on the reveal row, beside the customer's own MarketDeal answer (the
   * customer's answer stays the reference for GMV). Re-answering overwrites.
   */
  async reportTraderDeal(traderId: string, offerId: string, dto: { outcome: 'SOLD' | 'NOT_SOLD'; amount?: number }, now = new Date()) {
    const reveal = await this.prisma.partOfferContactReveal.findFirst({
      where: { offerId, offer: { traderId } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, createdAt: true, offer: { select: { request: { select: { country: { select: { currency: true, currencyDecimals: true } } } } } } },
    });
    if (!reveal) throw new NotFoundException('No customer contacted you on this offer');
    const { traderDealAskMs } = await this.timings();
    if (now.getTime() - reveal.createdAt.getTime() < traderDealAskMs) {
      throw new BadRequestException({ statusCode: 400, code: 'DEAL_REPORT_TOO_SOON', message: `You can report the deal ${Math.round(traderDealAskMs / 3_600_000)} hours after the customer contacted you`, retryAt: new Date(reveal.createdAt.getTime() + traderDealAskMs) });
    }
    const decimals = reveal.offer?.request?.country?.currencyDecimals ?? 2;
    const amount =
      dto.outcome === 'SOLD' && dto.amount != null && Number.isFinite(dto.amount) && dto.amount > 0
        ? Math.round(dto.amount * 10 ** decimals) / 10 ** decimals
        : null;
    await this.prisma.partOfferContactReveal.update({
      where: { id: reveal.id },
      data: { traderOutcome: dto.outcome, traderAmount: amount, traderReportedAt: now },
    });
    return { offerId, outcome: dto.outcome, amount, currency: reveal.offer?.request?.country?.currency ?? null };
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList(q: AdminPartRequestQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.PartRequestWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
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
          user: { select: { id: true, name: true, loginPhone: true, phone: true, proType: true, proCompanyName: true } },
          category: { select: { id: true, name: true, nameAr: true } },
          region: REQUEST_PLACE.region,
          country: REQUEST_PLACE.country,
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
        user: { select: { id: true, name: true, loginPhone: true, phone: true, proType: true, proCompanyName: true } },
        category: { select: { id: true, name: true, nameAr: true } },
        region: REQUEST_PLACE.region,
        country: REQUEST_PLACE.country,
        offers: { include: { trader: { select: TRADER_PUBLIC }, reveals: true, reviews: true } },
        dispatches: { include: { trader: { select: { id: true, companyName: true } } } },
      },
    });
    if (!request) throw new NotFoundException('Request not found');
    // Admins see everything unmasked: the lines (legacy rows read as one line),
    // the customer's files, and per offer its line prices, totals and file.
    const { attachments, offers, ...rest } = request;
    const [deal, batchSiblings, cards] = await Promise.all([
      this.prisma.marketDeal.findUnique({ where: { requestId: id } }),
      // Quote cart: every other request of the batch (admins see them all).
      request.batchId
        ? this.prisma.partRequest.findMany({
            where: { batchId: request.batchId, id: { not: id } },
            orderBy: [{ createdAt: 'asc' }, { reference: 'asc' }],
            select: { id: true, reference: true, title: true, quantity: true, status: true, offersCount: true, storeItemId: true, hiddenAt: true },
          })
        : Promise.resolve([]),
      this.catalogCards([request.storeItemId], 'ar'),
    ]);
    return {
      ...rest,
      batchSize: request.batchId ? batchSiblings.length + 1 : 1,
      batchSiblings,
      catalogItem: request.storeItemId ? cards.get(request.storeItemId) ?? null : null,
      deal: deal ? { ...deal, amount: deal.amount === null ? null : Number(deal.amount) } : null,
      lines: requestLines(request),
      attachments: fileRefs(attachments),
      offers: offers.map((o) => ({
        ...o,
        lineItems: storedOfferLines(o.lineItems),
        attachment: fileRefs(o.attachment)[0] ?? null,
        ...offerFigures(o, request.lineCount),
      })),
    };
  }
}
