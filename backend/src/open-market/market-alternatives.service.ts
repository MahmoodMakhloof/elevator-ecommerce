import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ClientItemsService } from '../client-items/client-items.service';
import { UsedWantedService } from '../used-market/used-wanted.service';
import { PUBLIC_STATUSES } from '../used-market/used-policy';
import { maskText } from './contact-mask';
import { requestLines, RequestLine } from './market-lines';
import { bestMatches, searchPhrases, tokens } from './market-match';

const STORE_MIN_SCORE = 0.6;
const USED_MIN_SCORE = 0.5;

export interface StoreMatch {
  line: number;
  lineName: string;
  item: { id: string; slug: string | null; name: string; nameAr: string | null; image: string | null; price: number; currency: string; inStock: boolean };
  score: number;
}

/**
 * Alternatives around a request, through public APIs only (no store pricing
 * code is touched): catalog items found with the storefront search
 * (ClientItemsService.findAll — the same prices the customer sees) for the
 * store link «القطعة دي موجودة في المتجر بسعر X» and the no-response rescue,
 * and live used listings for «أقبل قطع مستعملة» and the rescue.
 */
@Injectable()
export class MarketAlternativesService {
  private readonly logger = new Logger(MarketAlternativesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly items: ClientItemsService,
    private readonly wanted: UsedWantedService,
  ) {}

  /** GET /market/requests/:id/alternatives (the request owner). */
  async forRequest(userId: string, requestId: string) {
    const r = await this.prisma.partRequest.findFirst({
      where: { id: requestId, userId },
      select: {
        id: true,
        title: true,
        quantity: true,
        brand: true,
        categoryId: true,
        lines: true,
        lineCount: true,
        countryCode: true,
        acceptUsed: true,
        usedWantedId: true,
        rescueAt: true,
        offersCount: true,
        country: { select: { storeEnabled: true, currency: true } },
      },
    });
    if (!r) throw new NotFoundException('Request not found');
    const lines = requestLines(r);
    const [store, used] = await Promise.all([
      r.country.storeEnabled ? this.storeMatches(lines, userId).catch((err) => (this.logger.warn(`Store search failed: ${(err as Error).message}`), [] as StoreMatch[])) : Promise.resolve([] as StoreMatch[]),
      this.usedMatches(r.countryCode, searchPhrases(r.title, lines), null),
    ]);
    return {
      // The store ships to storeEnabled countries only (EG for now).
      storeAvailable: r.country.storeEnabled,
      store,
      used,
      acceptUsed: r.acceptUsed,
      usedWantedId: r.usedWantedId,
      /** Set when the no-response rescue ran (no offers after `market.rescueHours`). */
      rescueAt: r.rescueAt,
    };
  }

  /** Per PART line: the best catalog item (name match ≥ 0.6), with the customer's own storefront price. */
  async storeMatches(lines: RequestLine[], userId?: string): Promise<StoreMatch[]> {
    const out: StoreMatch[] = [];
    for (const l of lines.filter((x) => x.kind !== 'SERVICE').slice(0, 10)) {
      if (!tokens(l.name).length) continue;
      const res = await this.items.findAll({ search: l.name.slice(0, 120), page: 1, limit: 5, sort: 'recommended' }, userId);
      const best = bestMatches([l.name], res.items, (i) => `${i.name} ${i.nameAr ?? ''} ${i.brand ?? ''}`, STORE_MIN_SCORE, 1)[0];
      if (!best || !(best.finalPrice > 0)) continue;
      out.push({
        line: l.no,
        lineName: l.name,
        item: {
          id: best.id,
          slug: best.slug ?? null,
          name: best.name,
          nameAr: best.nameAr ?? null,
          image: best.images?.[0] ?? null,
          price: best.finalPrice,
          currency: 'EGP',
          inStock: !!best.stockAvailability?.isAvailable,
        },
        score: best.score,
      });
    }
    return out;
  }

  /** Live, visible used listings in the country whose title/brand/model matches a phrase. */
  async usedMatches(countryCode: string, phrases: string[], excludeSellerId: string | null, limit = 6) {
    const words = [...new Set(phrases.flatMap((p) => tokens(p)))].filter((w) => w.length >= 3).slice(0, 8);
    if (!words.length) return [];
    const rows = await this.prisma.usedListing.findMany({
      where: {
        countryCode,
        status: { in: PUBLIC_STATUSES },
        removedAt: null,
        hiddenAt: null,
        fraudAt: null,
        ...(excludeSellerId ? { sellerUserId: { not: excludeSellerId } } : {}),
        OR: words.flatMap((w) => [{ title: { contains: w } }, { brand: { contains: w } }, { model: { contains: w } }]),
      },
      orderBy: { publishedAt: 'desc' },
      take: 60,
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
        categoryId: true,
        sellerUserId: true,
        city: true,
      },
    });
    return bestMatches(phrases, rows, (l) => `${l.title} ${l.brand ?? ''} ${l.model ?? ''}`, USED_MIN_SCORE, limit).map(({ sellerUserId: _s, ...l }) => ({
      ...l,
      title: maskText(l.title) ?? l.title,
      price: l.price === null ? null : Number(l.price),
      image: Array.isArray(l.images) ? ((l.images as string[])[0] ?? null) : null,
      images: undefined,
    }));
  }

  /**
   * «أقبل قطع مستعملة»: a wanted ad («مطلوب») on the customer's behalf, in the
   * used category most common among the matching listings, so the wanted-ad
   * matching notifies those sellers (UsedWantedService.create → announce).
   * No match → nobody to tell; the request page still lists matches later.
   */
  async announceToUsedSellers(requestId: string, now = new Date()): Promise<string | null> {
    const r = await this.prisma.partRequest.findUnique({
      where: { id: requestId },
      select: { id: true, userId: true, title: true, description: true, brand: true, lines: true, lineCount: true, quantity: true, categoryId: true, countryCode: true, regionId: true, acceptUsed: true, usedNotifiedAt: true },
    });
    if (!r || !r.acceptUsed || r.usedNotifiedAt) return null;
    const claimed = await this.prisma.partRequest.updateMany({ where: { id: requestId, usedNotifiedAt: null }, data: { usedNotifiedAt: now } });
    if (claimed.count !== 1) return null;
    const lines = requestLines(r);
    const matches = await this.usedMatches(r.countryCode, searchPhrases(r.title, lines), r.userId, 20);
    if (!matches.length) return null;
    const counts = new Map<string, number>();
    for (const m of matches) counts.set(m.categoryId, (counts.get(m.categoryId) ?? 0) + 1);
    const categoryId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    try {
      const ad = await this.wanted.create(
        r.userId,
        {
          title: r.title.slice(0, 150),
          description: lines.length > 1 ? lines.map((l) => `${l.no}. ${l.name}${l.quantity > 1 ? ` × ${l.quantity}` : ''}`).join('\n').slice(0, 2000) : (r.description ?? undefined),
          categoryId,
          brand: r.brand ?? undefined,
          countryCode: r.countryCode,
          regionId: r.regionId ?? undefined,
        } as any,
        now,
      );
      const id = (ad as { id?: string })?.id ?? null;
      if (id) await this.prisma.partRequest.update({ where: { id: requestId }, data: { usedWantedId: id } });
      return id;
    } catch (err) {
      // Wanted-ad caps (open ads per buyer) or the used market switched off: the matches still show on the request.
      this.logger.warn(`Used wanted ad for request ${requestId} skipped: ${(err as Error).message}`);
      return null;
    }
  }
}
