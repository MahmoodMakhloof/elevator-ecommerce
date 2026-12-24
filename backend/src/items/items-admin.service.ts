import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { assertIsSubCategory } from '../common/category.util';
import { SearchItemsDto } from './dto/search-items.dto';
import { partNumberWhere } from './part-number.util';
import { BulkItemsDto } from './dto/bulk-items.dto';

/** A product the operation refused to touch, and the reason a human can act on. */
export interface SkippedItem {
  id: string;
  name: string;
  reason: string;
}

export interface BulkResult {
  affected: number;
  skipped: SkippedItem[];
}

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
  constructor(
    private prisma: PrismaService,
    private activityLogs: ActivityLogsService,
  ) {}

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
        { mpn: { contains: query } },
        // Any spelling of a manufacturer / OEM number ("km 51-0042", Arabic digits).
        ...(partNumberWhere(query) ? [partNumberWhere(query)!] : []),
      ];
    }

    if (dto.categoryId) {
      where.categoryId = {
        in: await this.categoryAndDescendants(dto.categoryId),
      };
    }

    if (dto.brandId) {
      // "none" is the only way to ask for the unlinked products; an empty string
      // in a query param cannot be told apart from the filter being absent.
      where.brandId = dto.brandId === 'none' ? null : dto.brandId;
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

    if (dto.pictures) {
      where.studioImage = dto.pictures === 'studio' ? { not: null } : null;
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
        // a second round trip per row; brandRef so the Brand column shows the
        // linked brand rather than the stale denormalised text.
        include: { category: { include: { parent: true } }, brandRef: true },
        orderBy: this.orderBy(dto),
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.item.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  /** One product for its admin page: its data, where it sits, and which suppliers sell it (cheapest first). */
  async details(id: string) {
    const item = await this.prisma.item.findUnique({
      where: { id },
      include: {
        category: { include: { parent: true } },
        brandRef: true,
        supplierListings: {
          orderBy: { supplierPrice: 'asc' },
          select: {
            id: true,
            supplierPrice: true,
            stock: true,
            reservedStock: true,
            status: true,
            updatedAt: true,
            supplier: { select: { id: true, companyName: true } },
          },
        },
      },
    });
    if (!item) throw new NotFoundException('Item not found');
    return item;
  }

  /**
   * Resolves the products a bulk operation targets, from either an explicit id
   * list or a filter. Requiring one of the two is deliberate: an empty body
   * would otherwise mean "every product in the catalog".
   */
  private async resolveTargetIds(dto: BulkItemsDto): Promise<string[]> {
    if (dto.ids?.length) {
      return dto.ids;
    }
    if (dto.filter) {
      const rows = await this.prisma.item.findMany({
        where: await this.buildWhere(dto.filter),
        select: { id: true },
      });
      return rows.map((r) => r.id);
    }
    throw new BadRequestException('Provide either ids or filter');
  }

  /** Verifies a recategorize target exists and is a sub-category. */
  private async assertSubCategory(categoryId: string | undefined) {
    if (!categoryId) {
      throw new BadRequestException('categoryId is required for recategorize');
    }
    const target = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!target) {
      throw new NotFoundException('Category not found');
    }
    assertIsSubCategory(target);
  }

  /**
   * Partitions a delete request into what can go and what must stay.
   *
   * A product that has ever been sold, quoted, listed, or requested has to
   * survive: deleting it would orphan an order line, a BOM, or a supplier's
   * listing. Those are reported back with a reason rather than failing the
   * whole batch — one undeletable product must not block the other 200.
   */
  async partitionDeletable(
    ids: string[],
  ): Promise<{ deletable: string[]; skipped: SkippedItem[] }> {
    const items = await this.prisma.item.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            orderItems: true,
            bomItems: true,
            supplierListings: true,
            itemRequests: true,
          },
        },
      },
    });

    const deletable: string[] = [];
    const skipped: SkippedItem[] = [];

    for (const item of items) {
      const blockers: string[] = [];
      if (item._count.orderItems) blockers.push('orders');
      if (item._count.bomItems) blockers.push('BOMs');
      if (item._count.supplierListings) blockers.push('supplier listings');
      if (item._count.itemRequests) blockers.push('item requests');

      if (blockers.length) {
        skipped.push({
          id: item.id,
          name: item.name,
          reason: `used in ${blockers.join(', ')}`,
        });
      } else {
        deletable.push(item.id);
      }
    }

    return { deletable, skipped };
  }

  /**
   * Applies one action to many products.
   *
   * Never all-or-nothing: the caller gets a count of what changed plus every
   * product that was refused and why, so the UI can say "12 disabled, 3
   * skipped: used in orders" instead of just failing.
   */
  async bulk(adminUserId: string, dto: BulkItemsDto): Promise<BulkResult> {
    // Validate the target category before resolving ids so a bad request fails
    // fast and identically whether it targeted 1 product or 1,291.
    if (dto.action === 'recategorize') {
      await this.assertSubCategory(dto.categoryId);
    }

    const ids = await this.resolveTargetIds(dto);
    if (!ids.length) {
      return { affected: 0, skipped: [] };
    }

    let affected = 0;
    let skipped: SkippedItem[] = [];

    switch (dto.action) {
      case 'enable':
      case 'disable': {
        const result = await this.prisma.item.updateMany({
          where: { id: { in: ids } },
          data: { isActive: dto.action === 'enable' },
        });
        affected = result.count;
        break;
      }
      case 'recategorize': {
        const result = await this.prisma.item.updateMany({
          where: { id: { in: ids } },
          data: { categoryId: dto.categoryId },
        });
        affected = result.count;
        break;
      }
      case 'delete': {
        const partition = await this.partitionDeletable(ids);
        skipped = partition.skipped;
        if (partition.deletable.length) {
          const result = await this.prisma.item.deleteMany({
            where: { id: { in: partition.deletable } },
          });
          affected = result.count;
        }
        break;
      }
    }

    // One log per run rather than one per product: a 1,291-item disable should
    // leave a single readable audit entry, not 1,291 rows.
    await this.activityLogs.create({
      userId: adminUserId,
      type: dto.action === 'delete' ? 'ITEM_DELETED' : 'ITEM_UPDATED',
      entityType: 'item',
      action: `bulk_${dto.action}`,
      description: `Admin ran bulk ${dto.action} on ${affected} product(s)`,
      metadata: {
        action: dto.action,
        affected,
        targeted: ids.length,
        skipped,
        ...(dto.categoryId && { categoryId: dto.categoryId }),
        ...(dto.filter && { filter: dto.filter as any }),
      },
    });

    return { affected, skipped };
  }
}
