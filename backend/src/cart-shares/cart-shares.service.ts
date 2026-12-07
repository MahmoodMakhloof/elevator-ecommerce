import { GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import {
  CartShareLine,
  cartShareExpiry,
  generateCartShareToken,
  isCartShareExpired,
  isValidCartShareToken,
  normalizeCartShareLines,
} from './cart-share.util';

/** One line of a shared cart as the storefront shows it. Never carries a supplier. */
export interface CartShareItem {
  itemId: string;
  slug: string | null;
  name: string;
  nameAr: string | null;
  image: string | null;
  /** 0 for a quote-only item on a QUOTE line (no online price). */
  price: number;
  quantity: number;
  inStock: boolean;
  /** Only on QUOTE lines (absent = BUY). */
  mode?: 'QUOTE';
}

export interface ResolvedCartShare {
  items: CartShareItem[];
  /** Lines that are no longer active or purchasable (dropped from `items`). */
  droppedCount: number;
}

export interface CreatedCartShare extends ResolvedCartShare {
  token: string;
  expiresAt: Date;
}

@Injectable()
export class CartSharesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
  ) {}

  /**
   * Current, purchasable view of some lines: active items with a real price.
   * QUOTE lines (v11 quote cart) only need an active item: quote-only items have no price.
   * Prices are always today's (never stored), and only public fields leave.
   */
  async resolveLines(lines: CartShareLine[]): Promise<ResolvedCartShare> {
    if (!lines.length) return { items: [], droppedCount: 0 };
    const rows = await this.prisma.item.findMany({
      where: { id: { in: lines.map((l) => l.itemId) }, isActive: true },
      select: { id: true, slug: true, name: true, nameAr: true, images: true },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const items: CartShareItem[] = [];
    for (const line of lines) {
      const row = byId.get(line.itemId);
      if (!row) continue;
      const pricing = await this.pricing.getItemPrice(row.id).catch(() => null);
      const raw = Number(pricing?.finalPrice ?? 0);
      const price = Number.isFinite(raw) && raw > 0 ? raw : 0;
      if (price <= 0 && line.mode !== 'QUOTE') continue;
      const images = Array.isArray(row.images) ? (row.images as unknown[]) : [];
      items.push({
        itemId: row.id,
        slug: row.slug ?? null,
        name: row.name,
        nameAr: row.nameAr ?? null,
        image: typeof images[0] === 'string' ? (images[0] as string) : null,
        price,
        quantity: line.quantity,
        inStock: (pricing?.stockAvailability?.totalStock ?? 0) > 0,
        ...(line.mode === 'QUOTE' ? { mode: 'QUOTE' as const } : {}),
      });
    }
    return { items, droppedCount: lines.length - items.length };
  }

  /** Stores only the purchasable lines. Returns null when none are. */
  async create(raw: unknown, now: Date = new Date()): Promise<CreatedCartShare | null> {
    const resolved = await this.resolveLines(normalizeCartShareLines(raw));
    if (!resolved.items.length) return null;
    const token = generateCartShareToken();
    const expiresAt = cartShareExpiry(now);
    await this.prisma.cartShare.create({
      data: {
        id: token,
        items: resolved.items.map((i) => ({ itemId: i.itemId, quantity: i.quantity, ...(i.mode ? { mode: i.mode } : {}) })),
        expiresAt,
      },
    });
    return { token, expiresAt, ...resolved };
  }

  /** Public read. Unknown → 404, expired → 410. Items re-validated every time. */
  async get(token: string, now: Date = new Date()): Promise<ResolvedCartShare & { expiresAt: Date }> {
    if (!isValidCartShareToken(token)) throw new NotFoundException('Cart link not found');
    const row = await this.prisma.cartShare.findUnique({ where: { id: token } });
    if (!row) throw new NotFoundException('Cart link not found');
    if (isCartShareExpired(row.expiresAt, now)) throw new GoneException('Cart link expired');
    const resolved = await this.resolveLines(normalizeCartShareLines(row.items));
    return { ...resolved, expiresAt: row.expiresAt };
  }
}
