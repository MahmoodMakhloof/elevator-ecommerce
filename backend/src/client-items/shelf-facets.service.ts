import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { factsOf, shelfFacets, similarTo, type Facet, type FacetKind, type ShelfItem } from './shelf-facets';

export interface ShelfModel {
  id: string;
  slug: string | null;
  name: string;
  nameAr: string | null;
  brand: { slug: string; name: string; nameAr: string | null } | null;
  /** The choices of this shelf the product answers to. */
  facets: string[];
  /** What it says of itself by the shelf's measures: { power: «10 حصان», load: «630 كجم» }. */
  facts: Partial<Record<FacetKind, string>>;
}

export interface ShelfModels {
  shelf: { id: string; slug: string; name: string; nameAr: string | null; image: string | null };
  total: number;
  facets: Facet[];
  /** Every product of the shelf, by name with its sizes in order. */
  models: ShelfModel[];
}

interface Shelf extends ShelfModels {
  items: ShelfItem[];
  members: Map<string, string[]>;
  /** When each choice last changed, and the shelf itself: the newest change of a product in it. */
  changed: { shelf: Date; facets: Map<string, Date> };
}

interface Snapshot {
  bySlug: Map<string, Shelf>;
  byId: Map<string, Shelf>;
  shelfOfItem: Map<string, string>;
}

/**
 * The whole catalogue as shelves with their choices (shelf-facets.ts), read in one query and kept a minute, as the ranking
 * is: about 1,200 small rows, cheap once and not per request.
 */
@Injectable()
export class ShelfFacetsService {
  private static readonly TTL_MS = 60_000;
  private cache: Snapshot | null = null;
  private expiresAt = 0;
  private inFlight: Promise<Snapshot> | null = null;

  constructor(private prisma: PrismaService) {}

  /** One shelf with its choices and the name of every product on it; null when there is no such shelf or it is empty. */
  async shelf(slug: string): Promise<ShelfModels | null> {
    const found = (await this.read()).bySlug.get(slug);
    if (!found) return null;
    const { shelf, total, facets, models } = found;
    return { shelf, total, facets, models };
  }

  /** Every shelf with its choices and when each last changed, for the sitemap and the links between pages. */
  async all(): Promise<{ shelf: string; updatedAt: Date; facets: (Facet & { updatedAt: Date })[] }[]> {
    return [...(await this.read()).bySlug.values()].map((s) => ({
      shelf: s.shelf.slug,
      updatedAt: s.changed.shelf,
      facets: s.facets.map((f) => ({ ...f, updatedAt: s.changed.facets.get(f.slug)! })),
    }));
  }

  /** The products of a shelf that answer to every one of these choices. An unknown choice keeps nothing. */
  async idsOf(shelfId: string, choices: string[]): Promise<string[]> {
    const shelf = (await this.read()).byId.get(shelfId);
    if (!shelf) return [];
    const [first, ...rest] = choices.map((c) => shelf.members.get(c) ?? []);
    return (first ?? []).filter((id) => rest.every((ids) => ids.includes(id)));
  }

  /** What to look at next to a product, nearest first; empty when it stands alone or is hidden. */
  async similarIds(itemId: string, count: number): Promise<string[]> {
    const snapshot = await this.read();
    const slug = snapshot.shelfOfItem.get(itemId);
    const shelf = slug ? snapshot.bySlug.get(slug) : undefined;
    const item = shelf?.items.find((i) => i.id === itemId);
    return item && shelf ? similarTo(item, shelf.items, shelf.shelf.slug, count).map((i) => i.id) : [];
  }

  invalidate(): void {
    this.cache = null;
    this.expiresAt = 0;
  }

  private async read(): Promise<Snapshot> {
    if (this.cache && Date.now() < this.expiresAt) return this.cache;
    this.inFlight ??= this.compute().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async compute(): Promise<Snapshot> {
    const rows = await this.prisma.item.findMany({
      where: { isActive: true, category: { isActive: true } },
      select: {
        id: true,
        slug: true,
        name: true,
        nameAr: true,
        images: true,
        specifications: true,
        updatedAt: true,
        category: { select: { id: true, slug: true, name: true, nameAr: true, image: true } },
        brandRef: { select: { slug: true, name: true, nameAr: true, country: true, isActive: true } },
      },
    });

    const ranges = new Map<string, number>();
    const updated = new Map(rows.map((r) => [r.id, r.updatedAt]));
    const newest = (ids: string[]) => ids.reduce((max, id) => (updated.get(id)! > max ? updated.get(id)! : max), new Date(0));
    const groups = new Map<string, { shelf: ShelfModels['shelf']; items: ShelfItem[] }>();
    for (const row of rows) {
      const brand = row.brandRef?.isActive ? { slug: row.brandRef.slug, name: row.brandRef.name, nameAr: row.brandRef.nameAr, country: row.brandRef.country } : null;
      if (brand) ranges.set(brand.slug, (ranges.get(brand.slug) ?? 0) + 1);
      const group = groups.get(row.category.slug) ?? { shelf: row.category, items: [] };
      group.items.push({
        id: row.id,
        slug: row.slug,
        name: row.name,
        nameAr: row.nameAr,
        brand,
        specs: row.specifications && typeof row.specifications === 'object' && !Array.isArray(row.specifications) ? (row.specifications as Record<string, unknown>) : {},
        hasImage: Array.isArray(row.images) && row.images.length > 0,
      });
      groups.set(row.category.slug, group);
    }

    const bySlug = new Map<string, Shelf>();
    const shelfOfItem = new Map<string, string>();
    for (const [slug, { shelf, items }] of groups) {
      const { facets, members } = shelfFacets(slug, items, ranges);
      const answers = new Map<string, string[]>();
      for (const f of facets) for (const id of members.get(f.slug)!) answers.set(id, [...(answers.get(id) ?? []), f.slug]);
      const models = items
        .map((item) => ({
          id: item.id,
          slug: item.slug,
          name: item.name,
          nameAr: item.nameAr,
          brand: item.brand && { slug: item.brand.slug, name: item.brand.name, nameAr: item.brand.nameAr },
          facets: answers.get(item.id) ?? [],
          facts: factsOf(item, slug),
        }))
        // «9 حصان» before «10 حصان».
        .sort((a, b) => (a.nameAr || a.name).localeCompare(b.nameAr || b.name, 'ar', { numeric: true }));
      const changed = { shelf: newest(items.map((i) => i.id)), facets: new Map(facets.map((f) => [f.slug, newest(members.get(f.slug)!)])) };
      bySlug.set(slug, { shelf, total: items.length, facets, models, items, members, changed });
      for (const i of items) shelfOfItem.set(i.id, slug);
    }
    this.cache = { bySlug, byId: new Map([...bySlug.values()].map((s) => [s.shelf.id, s])), shelfOfItem };
    this.expiresAt = Date.now() + ShelfFacetsService.TTL_MS;
    return this.cache;
  }
}
