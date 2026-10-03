import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { itemsForAlternative, parseAlternatives } from "./bom/alternatives";
import { computeCoverage, normalizeExclusions } from "./bom/coverage";
import { BomResolverService } from "./bom/bom-resolver.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreateBomPatternDto } from "./dto/create-bom-pattern.dto";
import { BomPattern } from "@prisma/client";
import { CatalogItem } from "./bom/bom-types";

/** How long the admin coverage/preview screens may reuse one catalogue load. */
export const ADMIN_CATALOG_TTL_MS = 30_000;

@Injectable()
export class BomPatternsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bomResolver: BomResolverService,
  ) {}

  private catalogCache: { at: number; items: Promise<CatalogItem[]> } | null = null;

  /**
   * Admin-only catalogue cache (ruling R14): the pattern edit page fires one
   * preview per alternative on load, each of which would otherwise run a full
   * loadCatalog(). Used ONLY by coverage()/previewAlternative() — BOM
   * generation and offer resolution always read the live catalogue.
   */
  private cachedCatalog(): Promise<CatalogItem[]> {
    const now = Date.now();
    if (this.catalogCache && now - this.catalogCache.at < ADMIN_CATALOG_TTL_MS) {
      return this.catalogCache.items;
    }
    const items = this.bomResolver.loadCatalog();
    const entry = { at: now, items };
    this.catalogCache = entry;
    // A failed load must not be served from cache for the next 30 s.
    items.catch(() => {
      if (this.catalogCache === entry) this.catalogCache = null;
    });
    return items;
  }

  private alternativesOf(item: { alternatives?: unknown }) {
    try {
      const alts = parseAlternatives(item.alternatives);
      return alts.length ? alts : null;
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
  }

  async create(dto: CreateBomPatternDto): Promise<BomPattern> {
    const { items, ...patternData } = dto;
    // Validate before any write.
    (items ?? []).forEach((item) => this.alternativesOf(item));

    const pattern = await this.prisma.bomPattern.create({
      data: {
        name: patternData.name,
        description: patternData.description,
        isActive: patternData.isActive ?? true,
        priority: patternData.priority ?? 0,
        ...(patternData.coverageExclusions !== undefined && {
          coverageExclusions: normalizeExclusions(patternData.coverageExclusions) as any,
        }),
        items:
          items && items.length
            ? ({
                // Cast to any to avoid tight coupling with generated Prisma types
                // (schema has been updated to use string formulas and extra JSON fields)
                create: items.map((item) => ({
                  bomCategory: item.bomCategory,
                  label: item.label,
                  productRole: item.productRole,
                  quantityFormula: item.quantityFormula,
                  unit: item.unit,
                  requiredAttributes: item.requiredAttributes ?? {},
                  // Updated: use itemSelectionRules instead of deprecated subcategoryRules
                  itemSelectionRules: (item as any).itemSelectionRules ?? null,
                  attributesFormula: item.attributesFormula ?? null,
                  categoryId: item.categoryId ?? null,
                  sortOrder: item.sortOrder ?? 0,
                  alternatives: this.alternativesOf(item) as any,
                })) as any[],
              } as any)
            : undefined,
      },
      include: {
        items: true,
      },
    });

    return pattern;
  }

  async findAll() {
    return this.prisma.bomPattern.findMany({
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      include: {
        items: true,
      },
    });
  }

  async findActive() {
    return this.prisma.bomPattern.findMany({
      where: { isActive: true },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      // We simply load items; ordering can be handled in application code if needed
      include: {
        items: true,
      },
    });
  }

  async findOne(id: string) {
    const pattern = await this.prisma.bomPattern.findUnique({
      where: { id },
      include: {
        // PATCH recreates lines with fresh uuids, so without an explicit order
        // the editor would reload them shuffled (InnoDB returns PK order). The
        // id tiebreak keeps equal-sortOrder legacy lines stable between reads.
        items: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      },
    });
    if (!pattern) {
      throw new NotFoundException("BOM pattern not found");
    }
    return pattern;
  }

  async update(id: string, dto: CreateBomPatternDto) {
    const existing = await this.prisma.bomPattern.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException("BOM pattern not found");
    }

    const { items, ...patternData } = dto;
    // Validate every item first so a 400 never leaves a half-written pattern.
    (items ?? []).forEach((item) => this.alternativesOf(item));

    const updated = await this.prisma.$transaction(async (tx) => {
      const pattern = await tx.bomPattern.update({
        where: { id },
        data: {
          name: patternData.name,
          description: patternData.description,
          isActive: patternData.isActive ?? existing.isActive,
          priority:
            patternData.priority !== undefined
              ? patternData.priority
              : existing.priority,
          ...(patternData.coverageExclusions !== undefined && {
            coverageExclusions: normalizeExclusions(patternData.coverageExclusions) as any,
          }),
        },
      });

      if (items !== undefined) {
        await tx.bomPatternItem.deleteMany({
          where: { patternId: id },
        });
        if (items.length) {
          await tx.bomPatternItem.createMany({
            // Cast to any to avoid conflicts with outdated generated Prisma types
            data: items.map((item) => ({
              patternId: id,
              bomCategory: item.bomCategory,
              label: item.label,
              productRole: item.productRole,
              quantityFormula: item.quantityFormula,
              unit: item.unit,
              requiredAttributes: item.requiredAttributes ?? {},
              // Updated: use itemSelectionRules instead of deprecated subcategoryRules
              itemSelectionRules: (item as any).itemSelectionRules ?? null,
              attributesFormula: item.attributesFormula ?? null,
              categoryId: item.categoryId ?? null,
              sortOrder: item.sortOrder ?? 0,
              alternatives: this.alternativesOf(item) as any,
            })) as any[],
          });
        }
      }

      return pattern;
    });

    return this.findOne(updated.id);
  }

  async remove(id: string) {
    const existing = await this.prisma.bomPattern.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException("BOM pattern not found");
    }

    await this.prisma.bomPattern.delete({
      where: { id },
    });

    return { success: true };
  }

  private async defaultPatternId(): Promise<string> {
    const p = await this.prisma.bomPattern.findFirst({
      where: { isActive: true },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      select: { id: true },
    });
    if (!p) throw new NotFoundException("لا يوجد قالب قائمة مواد نشط");
    return p.id;
  }

  async coverage(patternId?: string) {
    const id = patternId || (await this.defaultPatternId());
    const pattern = await this.findOne(id);
    const [catalog, categories] = await Promise.all([
      this.cachedCatalog(),
      this.prisma.category.findMany({ select: { id: true, name: true, nameAr: true, parentId: true } }),
    ]);
    return computeCoverage({ pattern: pattern as any, catalog, categories });
  }

  async setExclusions(id: string, body: unknown) {
    await this.findOne(id);
    await this.prisma.bomPattern.update({
      where: { id },
      data: { coverageExclusions: normalizeExclusions(body) as any },
    });
    return this.coverage(id);
  }

  async previewAlternative(raw: unknown) {
    let alt;
    try {
      [alt] = parseAlternatives([raw]);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
    const matched = itemsForAlternative(alt, null, await this.cachedCatalog());
    return {
      matchCount: matched.length,
      suppliedCount: matched.filter((m) => m.minSupplierPrice !== null).length,
      sample: matched.slice(0, 10).map((m) => ({ id: m.id, name: m.name })),
    };
  }
}
