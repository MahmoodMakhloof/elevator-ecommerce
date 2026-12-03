import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ClientItemsService } from '../client-items/client-items.service';
import { maskText } from '../open-market/contact-mask';
import { UsedMarketService, VISIBLE_LISTING } from './used-market.service';
import { partTokens, pickNewEquivalent, rankUsedAlternatives, USED_ALT_LIMIT } from './store-used-match';

type Me = { id: string; role?: string } | null | undefined;

/**
 * The store ↔ used-market link (docs/USED_MARKET.md «ربط المتجر بالمستعمل»).
 * Read-only and thin: the store side goes through ClientItemsService (the
 * customer-facing price and stock, no supplier data), the used side through
 * the same visibility rule as the public browse (ACTIVE/RESERVED = approved,
 * not hidden/removed/fraud, seller not muted). Nothing here writes.
 */
@Injectable()
export class UsedStoreLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly items: ClientItemsService,
    private readonly market: UsedMarketService,
  ) {}

  /**
   * GET /used/alternatives?itemId=&countryCode=: used listings standing in for
   * a store product — only when the product is unavailable for this customer
   * (no purchasable stock). Safety-critical listings appear only once approved.
   */
  async alternativesForItem(itemId: string, countryCode: string | undefined, me: Me) {
    const item = await this.items.findOne(itemId, me?.id); // 404 for a disabled product
    const unavailable = !item.stockAvailability?.isAvailable;
    const empty = { itemId: item.id, unavailable, items: [] as unknown[] };
    if (!unavailable) return empty;
    const words = partTokens(item.name, item.nameAr).filter((w) => w.length >= 3).slice(0, 8);
    if (!words.length) return empty;
    const muted = await this.market.mutedSellerIds();
    const rows = await this.prisma.usedListing.findMany({
      where: {
        AND: [
          VISIBLE_LISTING,
          ...(countryCode ? [{ countryCode }] : []),
          ...(muted.length ? [{ sellerUserId: { notIn: muted } }] : []),
          { OR: words.flatMap((w) => [{ title: { contains: w } }, { brand: { contains: w } }, { model: { contains: w } }]) },
        ],
      },
      orderBy: { publishedAt: 'desc' },
      take: 80,
      select: {
        id: true,
        reference: true,
        title: true,
        brand: true,
        model: true,
        images: true,
        price: true,
        priceMode: true,
        currency: true,
        currencyDecimals: true,
        condition: true,
        safetyCritical: true,
        city: true,
        publishedAt: true,
      },
    });
    const ranked = rankUsedAlternatives({ id: item.id, name: item.name, nameAr: item.nameAr, brand: item.brand }, rows, USED_ALT_LIMIT);
    return {
      itemId: item.id,
      unavailable,
      items: ranked.map((l) => ({
        id: l.id,
        reference: l.reference,
        title: maskText(l.title) ?? l.title,
        brand: l.brand ? (maskText(l.brand) ?? l.brand) : null,
        model: l.model ? (maskText(l.model) ?? l.model) : null,
        image: Array.isArray(l.images) ? ((l.images as string[])[0] ?? null) : null,
        price: l.price === null ? null : Number(l.price),
        priceMode: l.priceMode,
        currency: l.currency,
        currencyDecimals: l.currencyDecimals,
        condition: l.condition,
        safetyCritical: l.safetyCritical,
        city: l.city,
        score: l.score,
      })),
    };
  }

  /**
   * GET /used/listings/:id/new-equivalent: the in-stock store product that
   * matches a visible used listing, with the customer's storefront price —
   * or `{ item: null }` (no match, out of stock, or the country has no store).
   */
  async newEquivalentForListing(listingId: string, me: Me) {
    const l = await this.prisma.usedListing.findFirst({
      where: { AND: [{ id: listingId }, VISIBLE_LISTING] },
      select: { id: true, title: true, brand: true, model: true, countryCode: true, sellerUserId: true, categoryId: true },
    });
    if (!l) throw new NotFoundException('Listing not found');
    const none = { listingId: l.id, item: null as null | Record<string, unknown> };
    const country = await this.prisma.country.findUnique({ where: { code: l.countryCode }, select: { storeEnabled: true, currency: true } });
    if (!country?.storeEnabled) return none;
    const query = partTokens(l.title, l.brand, l.model).slice(0, 8).join(' ');
    if (!query) return none;
    const res = await this.items.findAll({ search: query.slice(0, 120), page: 1, limit: 8, sort: 'recommended' }, me?.id);
    const candidates = res.items.map((i) => ({
      id: i.id,
      slug: i.slug ?? null,
      name: i.name,
      nameAr: i.nameAr ?? null,
      brand: i.brand ?? null,
      image: i.images?.[0] ?? null,
      price: i.finalPrice,
      inStock: !!i.stockAvailability?.isAvailable,
    }));
    const best = pickNewEquivalent(l, candidates);
    if (!best) return none;
    return {
      listingId: l.id,
      item: { id: best.id, slug: best.slug, name: best.name, nameAr: best.nameAr, brand: best.brand, image: best.image, price: best.price, currency: country.currency, inStock: true },
    };
  }
}
