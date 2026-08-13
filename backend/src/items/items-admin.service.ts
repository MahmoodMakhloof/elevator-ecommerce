import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SearchItemsDto } from './dto/search-items.dto';

/**
 * Admin-side product querying.
 *
 * Kept separate from ItemsService on purpose: that service is on the order
 * path, so it stays small and boring. This one owns the table query and (from
 * Task 5) the bulk writes behind it.
 *
 * Unlike the storefront, nothing here filters on `isActive` — the admin must be
 * able to see and re-enable the products they hid.
 */
@Injectable()
export class ItemsAdminService {
  constructor(private prisma: PrismaService) {}

  /**
   * A category plus every category beneath it. The taxonomy is two levels deep
   * today, but this walks the tree level by level so a future third level does
   * not silently drop products out of the filter. Bounded so a cycle in the
   * data cannot spin forever.
   */
  private async categoryAndDescendants(categoryId: string): Promise<string[]> {
    const collected = [categoryId];
    let frontier = [categoryId];
    for (let depth = 0; depth < 10 && frontier.length > 0; depth++) {
      const children = await this.prisma.category.findMany({
        where: { parentId: { in: frontier } },
        select: { id: true },
      });
      frontier = children
        .map((c) => c.id)
        .filter((id) => !collected.includes(id));
      collected.push(...frontier);
    }
    return collected;
  }

  /**
   * Translates the table's filter into a Prisma `where`.
   *
   * Shared by search(), export, and bulk-by-filter so all three agree on
   * exactly which products a given filter selects — otherwise "select all N
   * matching" could act on a different set than the one on screen.
   */
  async buildWhere(dto: SearchItemsDto): Promise<Prisma.ItemWhereInput> {
    const where: Prisma.ItemWhereInput = {};

    const query = dto.search?.trim();
    if (query) {
      // No `mode: 'insensitive'` — Prisma rejects it on MySQL, and the default
      // utf8mb4 collation is already case-insensitive.
      where.OR = [
        { name: { contains: query } },
        { nameAr: { contains: query } },
        { brand: { contains: query } },
      ];
    }

    if (dto.categoryId) {
      where.categoryId = {
        in: await this.categoryAndDescendants(dto.categoryId),
      };
    }

    if (dto.isActive !== undefined) {
      where.isActive = dto.isActive;
    }

    // "Orphan" = attached directly to a main category. New writes are rejected
    // by the sub-category rule, but the scraped catalog still carries these and
    // the admin needs a way to find and re-categorize them.
    if (dto.orphanCategory) {
      where.category = { parentId: null };
    }

    return where;
  }

  private orderBy(dto: SearchItemsDto): Prisma.ItemOrderByWithRelationInput {
    const dir = dto.sortDir ?? 'desc';
    if (dto.sortBy === 'category') {
      return { category: { name: dir } };
    }
    return {
      [dto.sortBy ?? 'createdAt']: dir,
    } as Prisma.ItemOrderByWithRelationInput;
  }

  async search(dto: SearchItemsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const where = await this.buildWhere(dto);

    const [data, total] = await Promise.all([
      this.prisma.item.findMany({
        where,
        // The parent comes along so the table can render "Main › Sub" without
        // a second round trip per row.
        include: { category: { include: { parent: true } } },
        orderBy: this.orderBy(dto),
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.item.count({ where }),
    ]);

    return { data, total, page, limit };
  }
}
