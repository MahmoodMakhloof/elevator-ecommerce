import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import type { ProPricingContext } from '../pricing-engine/pro-discount';
import { DecimalLike, toDecimal } from '../common/money.util';
import { CartLineAvailability } from './dto/check-availability.dto';
import { CatalogSearchService } from './catalog-search.service';
import { CatalogRankingService } from './catalog-ranking.service';
import { ShelfFacetsService } from './shelf-facets.service';
import type { WantedPart } from './wanted-parts';

export interface ClientItemDto {
  id: string;
  slug?: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  category: {
    id: string;
    name: string;
    nameAr?: string;
    /** The shelf's own page, and how the product finds the guide of its part (packages/guides/store.ts). */
    slug?: string;
  };
  brand?: string;
  /** The manufacturer's storefront page, when the product is linked to one. */
  brandRef?: { slug: string; name: string; nameAr?: string | null } | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  specifications?: Record<string, any>;
  images?: string[];
  // Client-visible pricing
  finalPrice: number;
  /**
   * Verified pro discount (pricing-engine/pro-discount.ts): present only for a
   * signed-in verified technician/company when Montra waives part of its
   * commission. Then finalPrice is their price and regularPrice what others
   * pay; proDiscountType picks the badge («سعر الفنيين» / «سعر الشركات»).
   */
  proDiscountType?: "TECHNICIAN" | "COMPANY";
  regularPrice?: number;
  stockAvailability: {
    totalStock: number;
    lowestLeadTime: number;
    isAvailable: boolean;
  };
  // Supplier info is HIDDEN from client
}

/** One part a fault names: its shelf, how many products fit, and the first few. Null when the store has no such shelf. */
export interface WantedPartResult {
  shelf: { id: string; slug: string; name: string; nameAr: string | null; image: string | null };
  total: number;
  items: Pick<ClientItemDto, 'id' | 'slug' | 'name' | 'nameAr' | 'images' | 'finalPrice' | 'regularPrice' | 'proDiscountType' | 'stockAvailability' | 'category'>[];
}

@Injectable()
export class ClientItemsService {
  constructor(
    private prisma: PrismaService,
    private pricingEngine: PricingEngineService,
    private catalogSearch: CatalogSearchService,
    private ranking: CatalogRankingService,
    private shelves: ShelfFacetsService,
  ) {}

  /**
   * The given category plus every category beneath it, so a filter on a parent
   * includes its children's items. Walks level by level rather than recursing
   * per node: the tree is two deep today but this stays correct if it grows,
   * at one query per level instead of one per category.
   */
  private async categoryWithDescendants(categoryId: string): Promise<string[]> {
    const collected = [categoryId];
    let frontier = [categoryId];
    // Bounded so a cycle in the data cannot spin forever.
    for (let depth = 0; depth < 10 && frontier.length > 0; depth++) {
      const children = await this.prisma.category.findMany({
        where: { parentId: { in: frontier } },
        select: { id: true },
      });
      frontier = children.map((c) => c.id).filter((id) => !collected.includes(id));
      collected.push(...frontier);
    }
    return collected;
  }

  async findAll(filters: {
    categoryId?: string;
    /** Choices of that shelf (shelf-facets.ts): «italian», «10-hp». A product must answer to every one. */
    facets?: string[];
    /** Brand slug: the brand landing page lists its products through this. */
    brand?: string;
    search?: string;
    page: number;
    limit: number;
    featured?: boolean;
    /** Only items with purchasable stock right now (what the stock badge calls "in stock"). */
    inStock?: boolean;
    /**
     * 'recommended' (default): purchasable and selling products first — see
     * CatalogRankingService. 'newest': plain createdAt order.
     */
    sort?: 'recommended' | 'newest';
    /**
     * Exactly these ids (≤ 50), in this order: how a client refreshes the
     * prices of a server-rendered (anonymous, shared-cache) grid for a
     * signed-in pro. Other filters still apply.
     */
    ids?: string[];
  }, clientId?: string): Promise<{
    items: ClientItemDto[];
    total: number;
    page: number;
    limit: number;
    /** The corrected query, when the search only matched after fixing a typo. */
    didYouMean?: string;
  }> {
    // Disabled products are invisible to customers everywhere: list, search,
    // category browse, detail, and the sitemap. Internal reads (orders, supplier
    // listings, stock, assignment) deliberately do NOT filter on this, so
    // disabling a product never breaks an in-flight order.
    const where: any = { isActive: true };

    // A signed-in verified pro sees their pro price in lists too. Resolved
    // ONCE per request (cached pro type + cached settings); each item is then
    // priced the regular way and the pro price overlaid on that result, so a
    // page costs no extra query per item. Guests/unverified: null, unchanged.
    const pro = clientId ? await this.pricingEngine.getProPricingContext(clientId) : null;

    if (filters.categoryId) {
      // Items hang off leaf categories, so an exact match on a parent returns
      // nothing — browsing "Doors" would show zero results even though its
      // subcategories hold hundreds. Match the category or any descendant.
      const categoryIds = await this.categoryWithDescendants(filters.categoryId);
      where.categoryId = { in: categoryIds };
      // Beside `id`, not in it: search and "in stock" set `where.id` themselves.
      if (filters.facets?.length) where.AND = [{ id: { in: await this.shelves.idsOf(filters.categoryId, filters.facets) } }];
    }

    if (filters.brand) {
      where.brandRef = { slug: filters.brand, isActive: true };
    }

    // Search is typo-tolerant ("قلون" finds "كالون"), so matching and ranking
    // happen in CatalogSearchService, not in SQL. The DB still applies every
    // other filter; the page is then cut from the ranked ids.
    const hit = filters.search ? await this.catalogSearch.search(filters.search) : null;

    // "In stock" is decided exactly as the pricing engine decides the stock
    // badge (ACTIVE listings of active, verified suppliers, net of
    // reservations) — which SQL cannot express through Prisma, so the ids come
    // from the ranking snapshot. It used to be a client-side tick over the
    // page already loaded, which on the live catalogue (3 purchasable items
    // out of ~1,200, none on the first page) always came back empty.
    const purchasable = filters.inStock ? (await this.ranking.rank()).inStockIds : null;
    const empty = { items: [], total: 0, page: filters.page, limit: filters.limit };
    if (purchasable) {
      if (purchasable.size === 0) return hit?.didYouMean ? { ...empty, didYouMean: hit.didYouMean } : empty;
      if (!hit) where.id = { in: [...purchasable] };
    }

    if (filters.ids?.length) {
      const wanted = Array.from(new Set(filters.ids))
        .slice(0, 50)
        .filter((id) => !purchasable || purchasable.has(id));
      const allowed = await this.prisma.item.findMany({
        where: { ...where, id: { in: wanted } },
        select: { id: true },
      });
      const allowedIds = new Set(allowed.map((r) => r.id));
      return this.findPageOfIds(wanted.filter((id) => allowedIds.has(id)), {}, { ...filters, page: 1, limit: 50 }, pro);
    }

    if (hit) {
      const ids = purchasable ? hit.ids.filter((id) => purchasable.has(id)) : hit.ids;
      return this.findSearchPage(where, ids, hit.didYouMean, filters, pro);
    }

    // The default order is the merchandising one: what can be bought now and
    // what sells leads, the unpriced bulk of the scraped catalogue trails.
    // Brand pages (listed by name, as a range) and the home page's featured
    // strip keep their own orders.
    const useRanking = filters.sort !== 'newest' && !filters.brand && !filters.featured;
    if (useRanking) return this.findRankedPage(where, filters, pro);

    // For featured items, we'll get items that have supplier listings (popular items)
    // A brand page reads as a range (6 hp, 7.5 hp, 9 hp …), so it is listed
    // by name; everything else keeps newest-first.
    let orderBy: any = filters.brand ? { nameAr: 'asc' } : { createdAt: 'desc' };
    
    if (filters.featured) {
      // Order by items with most supplier listings (most popular)
      orderBy = [
        { supplierListings: { _count: 'desc' } },
        { createdAt: 'desc' },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.item.findMany({
        where,
        include: {
          category: true,
          brandRef: { select: { slug: true, name: true, nameAr: true, isActive: true } },
          _count: {
            select: { supplierListings: true },
          },
        },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
        orderBy,
      }),
      this.prisma.item.count({ where }),
    ]);

    // Get pricing for each item
    const itemsWithPricing = await Promise.all(
      items.map((item) => this.enrichItem(item, undefined, pro)),
    );

    return {
      items: itemsWithPricing,
      total,
      page: filters.page,
      limit: filters.limit,
    };
  }

  /**
   * One page of the items matching `where`, in recommended order. Reads the
   * matching ids (cheap: id only) and sorts them by the ranking snapshot; an
   * id the snapshot has not seen yet — a product created seconds ago — is
   * appended rather than dropped, so nothing is ever hidden by the cache.
   */
  private async findRankedPage(
    where: any,
    filters: { page: number; limit: number },
    pro: ProPricingContext | null = null,
  ) {
    const [ranking, allowed] = await Promise.all([
      this.ranking.rank(),
      this.prisma.item.findMany({ where, select: { id: true } }),
    ]);
    const unranked = ranking.orderedIds.length;
    const ordered = allowed
      .map((r) => r.id)
      .sort(
        (a, b) =>
          (ranking.position.get(a) ?? unranked) - (ranking.position.get(b) ?? unranked),
      );
    return this.findPageOfIds(ordered, {}, filters, pro);
  }

  /**
   * The page cut from an already-filtered, already-ordered id list, loaded and
   * priced in that order.
   */
  private async findPageOfIds(
    ordered: string[],
    extra: { didYouMean?: string },
    filters: { page: number; limit: number },
    pro: ProPricingContext | null = null,
  ) {
    const empty = { items: [], total: 0, page: filters.page, limit: filters.limit, ...extra };
    const start = (filters.page - 1) * filters.limit;
    const pageIds = ordered.slice(start, start + filters.limit);
    if (!pageIds.length) return { ...empty, total: ordered.length };

    const rows = await this.prisma.item.findMany({
      where: { id: { in: pageIds } },
      include: {
        category: true,
        brandRef: { select: { slug: true, name: true, nameAr: true, isActive: true } },
      },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const items = await Promise.all(
      pageIds.filter((id) => byId.has(id)).map((id) => this.enrichItem(byId.get(id)!, undefined, pro)),
    );
    return { items, total: ordered.length, page: filters.page, limit: filters.limit, ...extra };
  }

  /** The search hits that pass `where`, paged in search-rank order. */
  private async findSearchPage(
    where: any,
    rankedIds: string[],
    didYouMean: string | undefined,
    filters: { page: number; limit: number },
    pro: ProPricingContext | null = null,
  ) {
    const extra = didYouMean ? { didYouMean } : {};
    const empty = { items: [], total: 0, page: filters.page, limit: filters.limit, ...extra };
    if (!rankedIds.length) return empty;

    const allowed = await this.prisma.item.findMany({
      where: { ...where, id: { in: rankedIds } },
      select: { id: true },
    });
    const allowedIds = new Set(allowed.map((r) => r.id));
    const ordered = rankedIds.filter((id) => allowedIds.has(id));
    return this.findPageOfIds(ordered, extra, filters, pro);
  }

  /**
   * The products behind the parts a fault names, in the order asked: what can be bought now first, then what has a
   * price, as in the catalogue. The same part asked twice is read once.
   */
  async findParts(wanted: (WantedPart | null)[], per: number, clientId?: string): Promise<(WantedPartResult | null)[]> {
    const slugs = [...new Set(wanted.flatMap((w) => (w ? [w.shelf] : [])))];
    if (!slugs.length) return wanted.map(() => null);
    const [shelves, pro] = await Promise.all([
      this.prisma.category.findMany({
        where: { slug: { in: slugs }, isActive: true },
        select: { id: true, slug: true, name: true, nameAr: true, image: true },
      }),
      clientId ? this.pricingEngine.getProPricingContext(clientId) : null,
    ]);
    const bySlug = new Map(shelves.map((s) => [s.slug, s]));
    const read = async (w: WantedPart): Promise<WantedPartResult | null> => {
      const shelf = bySlug.get(w.shelf);
      if (!shelf) return null;
      const where = {
        isActive: true,
        categoryId: { in: await this.categoryWithDescendants(shelf.id) },
        ...(w.words.length ? { AND: w.words.map((word) => ({ nameAr: { contains: word } })) } : {}),
      };
      const page = await this.findRankedPage(where, { page: 1, limit: per }, pro);
      return {
        shelf,
        total: page.total,
        items: page.items.map((x) => ({
          id: x.id,
          slug: x.slug,
          name: x.name,
          nameAr: x.nameAr,
          images: x.images?.slice(0, 1),
          finalPrice: x.finalPrice,
          ...(x.regularPrice !== undefined ? { regularPrice: x.regularPrice, proDiscountType: x.proDiscountType } : {}),
          stockAvailability: x.stockAvailability,
          category: x.category,
        })),
      };
    };
    const once = new Map<string, Promise<WantedPartResult | null>>();
    return Promise.all(
      wanted.map((w) => {
        if (!w) return null;
        const key = [w.shelf, ...w.words].join('~');
        if (!once.has(key)) once.set(key, read(w));
        return once.get(key)!;
      }),
    );
  }

  /** The products nearest to one (shelf-facets.ts), priced as the list prices them. */
  async findSimilar(itemId: string, limit: number, clientId?: string): Promise<ClientItemDto[]> {
    const ids = await this.shelves.similarIds(itemId, limit);
    if (!ids.length) return [];
    const pro = clientId ? await this.pricingEngine.getProPricingContext(clientId) : null;
    const { items } = await this.findPageOfIds(ids, {}, { page: 1, limit: ids.length }, pro);
    // The row opens on what can be seen: the same products, those with a picture before those without (stable sort).
    const seen = (i: ClientItemDto) => Number(!!i.images?.length);
    return items.sort((a, b) => seen(b) - seen(a));
  }

  /**
   * Every active item's public URL keys for the sitemap. No pricing (the
   * sitemap needs none), so it stays one cheap query however large the
   * catalogue grows — the paginated list above is capped at 50 per page.
   */
  async findAllForSitemap(): Promise<{ id: string; slug: string | null; updatedAt: Date; image: string | null }[]> {
    const items = await this.prisma.item.findMany({
      where: { isActive: true },
      select: { id: true, slug: true, updatedAt: true, images: true },
      orderBy: { createdAt: 'desc' },
      take: 50_000, // the sitemap protocol's own per-file ceiling
    });
    // Its first picture goes with the page, for the picture results of a search.
    return items.map(({ images, ...item }) => ({ ...item, image: Array.isArray(images) && typeof images[0] === 'string' ? images[0] : null }));
  }

  /**
   * Attach pricing-engine data (finalPrice + stockAvailability) to a raw item
   * row and strip it down to the public client DTO. Any consumer that surfaces
   * items to customers (catalog, favorites, …) MUST funnel through this so the
   * client-visible price/stock shape is computed consistently. The item must be
   * loaded with its `category` relation.
   *
   * If pricing fails (e.g. no active supplier listings) the item is presented
   * as unpriced and out of stock — identical to the catalog grid's fallback.
   */
  async enrichItem(
    item: any,
    clientId?: string,
    /**
     * Lists pass the pro context they resolved once for the request (null =
     * regular prices); single reads leave it undefined and price per user.
     */
    pro?: ProPricingContext | null,
  ): Promise<ClientItemDto> {
    try {
      // Customer price: a verified pro gets Montra's commission discount.
      const pricing =
        pro === undefined
          ? await this.pricingEngine.getCustomerItemPrice(item.id, clientId)
          : this.pricingEngine.applyProOverlay(await this.pricingEngine.getItemPrice(item.id), pro);
      return this.mapToClientDto(item, pricing);
    } catch (error) {
      return this.mapToClientDto(item, {
        finalPrice: 0,
        stockAvailability: {
          totalStock: 0,
          lowestLeadTime: 999,
        },
      });
    }
  }

  async findOne(itemId: string, clientId?: string): Promise<ClientItemDto> {
    // findFirst, not findUnique: a disabled product must 404 rather than leak
    // its existence, so isActive belongs in the lookup itself.
    const item = await this.prisma.item.findFirst({
      where: { id: itemId, isActive: true },
      include: {
        category: true,
        brandRef: { select: { slug: true, name: true, nameAr: true, isActive: true } },
      },
    });

    if (!item) {
      throw new NotFoundException('Item not found');
    }

    // Via enrichItem, not the pricing engine directly: an item with no active
    // supplier listing makes getItemPrice throw, which surfaced as a 400 on
    // every product page. That is the normal state for a quote-only catalogue
    // — the grid already renders those items as unpriced, and the detail page
    // must agree rather than refusing to open.
    return this.enrichItem(item, clientId);
  }

  /**
   * Public product lookup by SEO slug (Arabic-preserving). Mirrors findOne so
   * the detail page can resolve /items/{slug} without exposing the raw id.
   */
  async findBySlug(slug: string, clientId?: string): Promise<ClientItemDto> {
    const item = await this.prisma.item.findFirst({
      where: { slug, isActive: true },
      include: {
        category: true,
        brandRef: { select: { slug: true, name: true, nameAr: true, isActive: true } },
      },
    });

    if (!item) {
      throw new NotFoundException('Item not found');
    }

    return this.enrichItem(item, clientId);
  }

  /**
   * Live availability for a set of cart lines.
   *
   * The cart is persisted in the browser, so by the time a customer checks out
   * its stock figures can be hours old and the order would be rejected at the
   * very last step. The storefront calls this before checkout to flag the bad
   * lines while they can still be fixed. Deleted or de-listed products come
   * back as `exists: false` rather than throwing, so one stale line cannot
   * blank the whole cart.
   */
  async checkAvailability(
    lines: Array<{ itemId: string; quantity: number }>,
    clientId?: string,
  ): Promise<CartLineAvailability[]> {
    const ids = Array.from(new Set(lines.map((l) => l.itemId).filter(Boolean)));
    if (ids.length === 0) return [];

    const items = await this.prisma.item.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true, name: true, nameAr: true },
    });
    const itemById = new Map(items.map((i) => [i.id, i]));

    // One pricing call per distinct item, reused across duplicate cart lines.
    // The price comes back too: the cart snapshots it at add time, so a
    // supplier repricing under a live cart would otherwise show the customer a
    // total the order endpoint will not honour.
    const stockById = new Map<string, number>();
    const priceById = new Map<string, number>();
    const proById = new Map<string, { regularPrice: number; proDiscountType: "TECHNICIAN" | "COMPANY" }>();
    for (const id of ids) {
      if (!itemById.has(id)) continue;
      try {
        // Same customer price checkout charges (pro discount for verified pros).
        const pricing = await this.pricingEngine.getCustomerItemPrice(id, clientId);
        stockById.set(id, Math.max(0, pricing.stockAvailability.totalStock));
        priceById.set(id, toDecimal(pricing.finalPrice).toNumber());
        if (pricing.proType && pricing.regularPrice !== undefined && pricing.regularPrice > pricing.finalPrice) {
          proById.set(id, { regularPrice: pricing.regularPrice, proDiscountType: pricing.proType });
        }
      } catch {
        // No active listing — same fallback the catalogue grid uses.
        stockById.set(id, 0);
      }
    }

    return lines.map((line) => {
      const item = itemById.get(line.itemId);
      const available = stockById.get(line.itemId) ?? 0;
      return {
        itemId: line.itemId,
        name: item?.name ?? line.itemId,
        nameAr: item?.nameAr ?? undefined,
        requested: line.quantity,
        available,
        price: priceById.get(line.itemId) ?? null,
        ...(proById.get(line.itemId) ?? {}),
        exists: !!item,
        isAvailable: !!item && available > 0,
        isEnough: !!item && available >= line.quantity,
      };
    });
  }

  /**
   * Map database item to client DTO
   * This ensures supplier data is NEVER exposed to clients
   */
  private mapToClientDto(
    item: any,
    pricing: {
      finalPrice: DecimalLike;
      regularPrice?: number;
      proType?: "TECHNICIAN" | "COMPANY";
      stockAvailability: {
        totalStock: number;
        lowestLeadTime: number;
      };
    },
  ): ClientItemDto {
    const finalPrice = toDecimal(pricing.finalPrice).toNumber();
    const proDiscount =
      !!pricing.proType &&
      pricing.regularPrice !== undefined &&
      finalPrice > 0 &&
      finalPrice < pricing.regularPrice;
    return {
      id: item.id,
      slug: item.slug ?? undefined,
      name: item.name,
      nameAr: item.nameAr,
      description: item.description,
      descriptionAr: item.descriptionAr,
      category: {
        id: item.category.id,
        name: item.category.name,
        nameAr: item.category.nameAr,
        slug: item.category.slug,
      },
      brand: item.brand,
      // Loaded by the catalogue reads; other callers of enrichItem may not
      // include it, and an inactive brand has no page to link to.
      brandRef:
        item.brandRef && item.brandRef.isActive
          ? { slug: item.brandRef.slug, name: item.brandRef.name, nameAr: item.brandRef.nameAr }
          : null,
      seoTitle: item.seoTitle ?? null,
      seoDescription: item.seoDescription ?? null,
      specifications: item.specifications as Record<string, any> | undefined,
      images: (item.images as string[]) || [],
      finalPrice,
      ...(proDiscount
        ? { proDiscountType: pricing.proType, regularPrice: pricing.regularPrice }
        : {}),
      stockAvailability: {
        totalStock: pricing.stockAvailability.totalStock,
        lowestLeadTime: pricing.stockAvailability.lowestLeadTime,
        isAvailable: pricing.stockAvailability.totalStock > 0,
      },
      // Supplier info is intentionally excluded
    };
  }
}

