import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateItemDto } from "./dto/create-item.dto";
import { UpdateItemDto } from "./dto/update-item.dto";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";
import { slugifyArabic } from "../common/slug.util";
import { assertIsSubCategory } from "../common/category.util";
import { partIdentityData } from "./part-number.util";

@Injectable()
export class ItemsService {
  constructor(
    private prisma: PrismaService,
    private activityLogsService: ActivityLogsService
  ) {}

  /**
   * Build a unique, Arabic-preserving slug for a product. Falls back to an
   * id-derived slug when the name has no slug-able characters, and suffixes
   * `-2`, `-3`, … on collision so the column's UNIQUE constraint never trips.
   */
  private async generateUniqueItemSlug(
    source: string,
    excludeId?: string
  ): Promise<string> {
    const base = slugifyArabic(source) || "منتج";
    let slug = base;
    let counter = 2;
    // Bounded by the number of same-named items; realistically 1–2 iterations.
    while (true) {
      const existing = await this.prisma.item.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!existing || existing.id === excludeId) return slug;
      slug = `${base}-${counter++}`;
    }
  }

  /**
   * Guards the brand FK. `null` is a legitimate value meaning "unlink", so only a
   * non-empty id is looked up — checking `!= null` instead would turn clearing the
   * brand into a 404.
   */
  private async assertBrandExists(brandId: string | null | undefined): Promise<void> {
    if (!brandId) return;
    const brand = await this.prisma.brand.findUnique({
      where: { id: brandId },
      select: { id: true },
    });
    if (!brand) throw new NotFoundException("Brand not found");
  }

  async create(userId: string, dto: CreateItemDto) {
    // Ensure userId is a string (handle case where it might be an object)
    const userIdString =
      typeof userId === "string" ? userId : (userId as any)?.id || userId;

    // Verify user is ADMIN
    const user = await this.prisma.user.findUnique({
      where: { id: userIdString },
    });

    if (!user || user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can create items");
    }

    // Verify category exists and is a sub-category
    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });

    if (!category) {
      throw new NotFoundException("Category not found");
    }

    assertIsSubCategory(category);

    await this.assertBrandExists(dto.brandId);

    const slug = await this.generateUniqueItemSlug(dto.nameAr || dto.name);

    const item = await this.prisma.item.create({
      data: {
        name: dto.name,
        nameAr: dto.nameAr,
        slug,
        description: dto.description,
        descriptionAr: dto.descriptionAr,
        seoTitle: dto.seoTitle || null,
        seoDescription: dto.seoDescription || null,
        ...partIdentityData(dto.mpn, dto.oemPartNumbers),
        categoryId: dto.categoryId,
        brand: dto.brand,
        brandId: dto.brandId ?? null,
        specifications: dto.specifications || null,
        images: dto.images ? (dto.images as any) : null,
        minStock: dto.minStock ?? 10,
        isActive: dto.isActive ?? true,
        length: dto.length || null,
        width: dto.width || null,
        height: dto.height || null,
        weight: dto.weight || null,
      },
      include: {
        category: true,
        brandRef: true,
      },
    });

    // Log activity
    await this.activityLogsService.create({
      userId: userIdString,
      type: "ITEM_CREATED",
      entityType: "item",
      entityId: item.id,
      action: "created",
      description: `Admin created item: ${item.name}`,
      metadata: { itemId: item.id, name: item.name },
    });

    return item;
  }

  async findAll() {
    return this.prisma.item.findMany({
      include: {
        category: true,
        brandRef: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async findOne(id: string) {
    const item = await this.prisma.item.findUnique({
      where: { id },
      include: {
        category: true,
        brandRef: true,
      },
    });

    if (!item) {
      throw new NotFoundException("Item not found");
    }

    return item;
  }

  async update(userId: string, id: string, dto: UpdateItemDto) {
    // Ensure userId is a string
    const userIdString =
      typeof userId === "string" ? userId : (userId as any)?.id || userId;

    // Verify user is ADMIN
    const user = await this.prisma.user.findUnique({
      where: { id: userIdString },
    });

    if (!user || user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can update items");
    }

    const item = await this.findOne(id);

    // If category is being updated, verify it exists and is a sub-category.
    // Checked only when categoryId is SET, never against the row's current
    // state — legacy products already sitting on a main category must stay
    // editable, or every other edit to them would be blocked.
    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });

      if (!category) {
        throw new NotFoundException("Category not found");
      }

      assertIsSubCategory(category);
    }

    await this.assertBrandExists(dto.brandId);

    // Backfill a slug for legacy items that never had one. Existing slugs stay
    // put — changing them would break already-indexed URLs.
    let backfillSlug: string | undefined;
    if (!item.slug) {
      backfillSlug = await this.generateUniqueItemSlug(
        dto.nameAr ?? item.nameAr ?? dto.name ?? item.name,
        id
      );
    }

    const updated = await this.prisma.item.update({
      where: { id },
      data: {
        ...(backfillSlug && { slug: backfillSlug }),
        ...(dto.name && { name: dto.name }),
        ...(dto.nameAr !== undefined && { nameAr: dto.nameAr }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.descriptionAr !== undefined && {
          descriptionAr: dto.descriptionAr,
        }),
        // An empty string clears the override back to the derived snippet.
        ...(dto.seoTitle !== undefined && { seoTitle: dto.seoTitle || null }),
        ...(dto.seoDescription !== undefined && {
          seoDescription: dto.seoDescription || null,
        }),
        ...(dto.categoryId && { categoryId: dto.categoryId }),
        ...(dto.mpn !== undefined || dto.oemPartNumbers !== undefined
          ? partIdentityData(dto.mpn ?? item.mpn, dto.oemPartNumbers ?? item.oemPartNumbers)
          : {}),
        ...(dto.brand !== undefined && { brand: dto.brand }),
        ...(dto.brandId !== undefined && { brandId: dto.brandId }),
        ...(dto.specifications !== undefined && {
          specifications: dto.specifications,
        }),
        ...(dto.images !== undefined && {
          images: dto.images as any,
          // Its professional picture was taken off: it counts as having none again.
          ...(item.studioImage && !dto.images.includes(item.studioImage) && { studioImage: null }),
        }),
        ...(dto.minStock !== undefined && { minStock: dto.minStock }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.length !== undefined && { length: dto.length }),
        ...(dto.width !== undefined && { width: dto.width }),
        ...(dto.height !== undefined && { height: dto.height }),
        ...(dto.weight !== undefined && { weight: dto.weight }),
      },
      include: {
        category: true,
        brandRef: true,
      },
    });

    // Log activity
    await this.activityLogsService.create({
      userId: userIdString,
      type: "ITEM_UPDATED",
      entityType: "item",
      entityId: updated.id,
      action: "updated",
      description: `Admin updated item: ${updated.name}`,
      metadata: { itemId: updated.id, changes: dto },
    });

    return updated;
  }

  async remove(userId: string, id: string) {
    // Ensure userId is a string
    const userIdString =
      typeof userId === "string" ? userId : (userId as any)?.id || userId;

    // Verify user is ADMIN
    const user = await this.prisma.user.findUnique({
      where: { id: userIdString },
    });

    if (!user || user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can delete items");
    }

    const item = await this.findOne(id);

    // Check if item has any listings
    const listingsCount = await this.prisma.supplierListing.count({
      where: { itemId: id },
    });

    if (listingsCount > 0) {
      throw new ForbiddenException(
        `Cannot delete item: ${listingsCount} supplier listing(s) exist for this item`
      );
    }

    // Historical references: deleting an item must not destroy order history,
    // returns, or BOMs. Block hard deletion if the item appears anywhere.
    const [
      orderItemsCount,
      subOrderItemsCount,
      returnRequestItemsCount,
      bomItemsCount,
    ] = await Promise.all([
      this.prisma.orderItem.count({ where: { itemId: id } }),
      this.prisma.subOrderItem.count({ where: { orderItem: { itemId: id } } }),
      this.prisma.returnRequestItem.count({ where: { orderItem: { itemId: id } } }),
      this.prisma.billOfMaterialItem.count({ where: { itemId: id } }),
    ]);

    const historicalRefs =
      orderItemsCount +
      subOrderItemsCount +
      returnRequestItemsCount +
      bomItemsCount;

    if (historicalRefs > 0) {
      throw new ForbiddenException(
        `Cannot delete item: it is referenced by ${historicalRefs} historical record(s) (orders, returns, or BOMs)`
      );
    }

    await this.prisma.item.delete({
      where: { id },
    });

    // Log activity
    await this.activityLogsService.create({
      userId: userIdString,
      type: "ITEM_DELETED",
      entityType: "item",
      entityId: id,
      action: "deleted",
      description: `Admin deleted item: ${item.name}`,
      metadata: { itemId: id, name: item.name },
    });

    return { message: "Item deleted successfully" };
  }
}
