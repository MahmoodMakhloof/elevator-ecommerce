import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * What the storefront's default ("recommended") order is built from, per item.
 */
export interface RankingSignals {
  /** At least one purchasable unit right now (stock minus reservations). */
  inStock: boolean;
  /** At least one listing the pricing engine would price from, even at zero stock. */
  priced: boolean;
  /** Order lines in orders that were not cancelled — "it sells". */
  orders: number;
  favorites: number;
  /** Public reviews on the product itself. */
  reviews: number;
  /** Listings the pricing engine would consider; more suppliers = more demand. */
  listings: number;
  hasImage: boolean;
}

export interface CatalogRanking {
  /** Every item id, best first. */
  orderedIds: string[];
  /** Index into orderedIds, for sorting an arbitrary id list by rank. */
  position: Map<string, number>;
  /** Items with purchasable stock, computed exactly as the pricing engine does. */
  inStockIds: Set<string>;
}

/**
 * Tiers, then popularity. A product the customer can buy right now outranks
 * anything they cannot, however popular; one that can at least be quoted
 * outranks the scraped bulk of the catalogue that has no supplier yet. Within
 * a tier, what actually sold leads, then softer interest signals. Each
 * popularity signal is capped so a single runaway product cannot push every
 * tier boundary around.
 */
const WEIGHTS = {
  inStock: 10_000,
  priced: 2_000,
  perOrder: 100,
  maxOrders: 15,
  perFavorite: 20,
  maxFavorites: 20,
  perReview: 20,
  maxReviews: 20,
  perListing: 50,
  maxListings: 5,
  hasImage: 30,
};

export function scoreItem(s: RankingSignals): number {
  return (
    (s.inStock ? WEIGHTS.inStock : 0) +
    (s.priced ? WEIGHTS.priced : 0) +
    Math.min(s.orders, WEIGHTS.maxOrders) * WEIGHTS.perOrder +
    Math.min(s.favorites, WEIGHTS.maxFavorites) * WEIGHTS.perFavorite +
    Math.min(s.reviews, WEIGHTS.maxReviews) * WEIGHTS.perReview +
    Math.min(s.listings, WEIGHTS.maxListings) * WEIGHTS.perListing +
    (s.hasImage ? WEIGHTS.hasImage : 0)
  );
}

/**
 * Ranks the whole catalogue in one query and keeps the result for a short
 * while: ~1,300 items with a handful of counts each is cheap once, but it
 * must not run per request. The listing applies the ranking to whatever ids
 * its own filters allow, so an item created after the snapshot is still
 * listed (last) until the next refresh, and a disabled one is still hidden
 * because `isActive` is the listing's filter, not this one's.
 */
@Injectable()
export class CatalogRankingService {
  private static readonly TTL_MS = 30_000;
  private cache: CatalogRanking | null = null;
  private cacheExpiresAt = 0;
  private inFlight: Promise<CatalogRanking> | null = null;

  constructor(private prisma: PrismaService) {}

  async rank(): Promise<CatalogRanking> {
    if (this.cache && Date.now() < this.cacheExpiresAt) return this.cache;
    if (!this.inFlight) {
      this.inFlight = this.compute().finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  invalidate(): void {
    this.cache = null;
    this.cacheExpiresAt = 0;
  }

  private async compute(): Promise<CatalogRanking> {
    const rows = await this.prisma.item.findMany({
      select: {
        id: true,
        createdAt: true,
        images: true,
        // The same listing filter the pricing engine applies, so "in stock"
        // here agrees with the stock badge on the card.
        supplierListings: {
          where: { status: 'ACTIVE', supplier: { isActive: true, isVerified: true } },
          select: { stock: true, reservedStock: true },
        },
        _count: {
          select: {
            orderItems: { where: { order: { status: { not: 'CANCELLED' } } } },
            favorites: true,
            reviews: { where: { isPublic: true } },
          },
        },
      },
    });

    const inStockIds = new Set<string>();
    const scored = rows.map((row) => {
      const listings = row.supplierListings;
      const inStock = listings.some((l) => l.stock - (l.reservedStock || 0) > 0);
      if (inStock) inStockIds.add(row.id);
      const score = scoreItem({
        inStock,
        priced: listings.length > 0,
        orders: row._count.orderItems,
        favorites: row._count.favorites,
        reviews: row._count.reviews,
        listings: listings.length,
        hasImage: Array.isArray(row.images) && row.images.length > 0,
      });
      return { id: row.id, score, createdAt: row.createdAt.getTime() };
    });

    scored.sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);

    const orderedIds = scored.map((s) => s.id);
    const ranking: CatalogRanking = {
      orderedIds,
      position: new Map(orderedIds.map((id, i) => [id, i])),
      inStockIds,
    };
    this.cache = ranking;
    this.cacheExpiresAt = Date.now() + CatalogRankingService.TTL_MS;
    return ranking;
  }
}
