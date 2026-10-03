import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { toNumber } from "../../common/money.util";
import { CatalogItem, LinePick, ListingLite } from "./bom-types";
import { ELIGIBLE_LISTING_WHERE, lineCandidates, pickAvailable } from "./availability";

/** Prisma-facing side of BOM resolution; the logic lives in the pure modules. */
@Injectable()
export class BomResolverService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every active catalogue item with its category parent and cheapest eligible price. */
  async loadCatalog(): Promise<CatalogItem[]> {
    const items = await this.prisma.item.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        categoryId: true,
        brandId: true,
        specifications: true,
        category: { select: { parentId: true } },
        supplierListings: { where: ELIGIBLE_LISTING_WHERE, select: { supplierPrice: true } },
      },
    });
    return items.map((it) => ({
      id: it.id,
      name: it.name,
      categoryId: it.categoryId,
      categoryParentId: it.category?.parentId ?? null,
      brandId: it.brandId ?? null,
      specifications: (it.specifications as Record<string, unknown> | null) ?? null,
      minSupplierPrice: it.supplierListings.length
        ? Math.min(...it.supplierListings.map((l) => toNumber(l.supplierPrice)))
        : null,
    }));
  }

  async loadEligibleListings(itemIds: string[]): Promise<ListingLite[]> {
    if (!itemIds.length) return [];
    const rows = await this.prisma.supplierListing.findMany({
      where: { ...ELIGIBLE_LISTING_WHERE, itemId: { in: itemIds }, item: { isActive: true } },
      select: { itemId: true, supplierId: true, stock: true, supplierPrice: true, leadTimeDays: true },
    });
    return rows.map((r) => ({ ...r, supplierPrice: toNumber(r.supplierPrice) }));
  }

  /** Subset of ids that still exist and are active. */
  async activeItemIds(ids: string[]): Promise<Set<string>> {
    if (!ids.length) return new Set();
    const rows = await this.prisma.item.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }

  /** Current pick + status for each stored BOM line (one listings query). */
  async resolveLines(
    lines: Array<{ id: string; quantity: number; itemId: string | null; candidateItemIds: unknown; customerPinned: boolean }>,
  ): Promise<Map<string, LinePick & { candidates: string[] }>> {
    const raw = new Map(lines.map((l) => [l.id, lineCandidates(l)]));
    const active = await this.activeItemIds([...new Set([...raw.values()].flat())]);
    const cands = new Map([...raw].map(([id, c]) => [id, c.filter((x) => active.has(x))]));
    const listings = await this.loadEligibleListings([...new Set([...cands.values()].flat())]);
    const out = new Map<string, LinePick & { candidates: string[] }>();
    for (const l of lines) {
      const c = cands.get(l.id)!;
      out.set(l.id, { ...pickAvailable(c, listings, l.quantity), candidates: c });
    }
    return out;
  }
}
