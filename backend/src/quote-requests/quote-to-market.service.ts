import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenMarketService } from '../open-market/open-market.service';
import { CartItemFacts, cartToMarketLines } from './quote-to-market';
import { CartToMarketDto } from './dto/cart-to-market.dto';

/**
 * A cart's unpriced items become ONE open-market multi-line request through
 * the open market's public create method (traders of the delivery country
 * and categories are notified and send offers). Priced items are not sent:
 * they stay in the cart for checkout. Requires sign-in (the open market does).
 */
@Injectable()
export class QuoteToMarketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly market: OpenMarketService,
  ) {}

  async create(userId: string, dto: CartToMarketDto) {
    const ids = [...new Set(dto.items.map((i) => i.itemId))];
    const rows = await this.prisma.item.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true, name: true, nameAr: true, brand: true, categoryId: true, slug: true },
    });
    if (rows.length === 0) throw new BadRequestException('None of these items is available any more');
    const facts = new Map<string, CartItemFacts>(rows.map((r) => [r.id, r]));
    const lines = cartToMarketLines(dto.items, facts);
    const request: any = await this.market.createRequest(userId, {
      lines,
      title: dto.title,
      description: dto.notes,
      countryCode: dto.countryCode,
      regionId: dto.regionId,
      city: dto.city,
      source: dto.source,
    } as any);
    return {
      requestId: request?.id ?? null,
      reference: request?.reference ?? null,
      lines: lines.length,
      skippedItemIds: ids.filter((id) => !facts.has(id)),
    };
  }
}
