import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateItemDto } from "./dto/create-item.dto";
import { UpdateItemDto } from "./dto/update-item.dto";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";

@Injectable()
export class ItemsService {
  constructor(
    private prisma: PrismaService,
    private activityLogsService: ActivityLogsService
  ) {}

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

    // Verify category exists
    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });

    if (!category) {
      throw new NotFoundException("Category not found");
    }

    const item = await this.prisma.item.create({
      data: {
        name: dto.name,
        nameAr: dto.nameAr,
        description: dto.description,
        descriptionAr: dto.descriptionAr,
        categoryId: dto.categoryId,
        brand: dto.brand,
        specifications: dto.specifications || null,
        images: dto.images ? (dto.images as any) : null,
        minStock: dto.minStock ?? 10,
        length: dto.length || null,
        width: dto.width || null,
        height: dto.height || null,
        weight: dto.weight || null,
      },
      include: {
        category: true,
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

    // If category is being updated, verify it exists
    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });

      if (!category) {
        throw new NotFoundException("Category not found");
      }
    }

    const updated = await this.prisma.item.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.nameAr !== undefined && { nameAr: dto.nameAr }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.descriptionAr !== undefined && {
          descriptionAr: dto.descriptionAr,
        }),
        ...(dto.categoryId && { categoryId: dto.categoryId }),
        ...(dto.brand !== undefined && { brand: dto.brand }),
        ...(dto.specifications !== undefined && {
          specifications: dto.specifications,
        }),
        ...(dto.images !== undefined && { images: dto.images as any }),
        ...(dto.minStock !== undefined && { minStock: dto.minStock }),
        ...(dto.length !== undefined && { length: dto.length }),
        ...(dto.width !== undefined && { width: dto.width }),
        ...(dto.height !== undefined && { height: dto.height }),
        ...(dto.weight !== undefined && { weight: dto.weight }),
      },
      include: {
        category: true,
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
      projectOrderItemsCount,
      returnRequestItemsCount,
      bomItemsCount,
    ] = await Promise.all([
      this.prisma.orderItem.count({ where: { itemId: id } }),
      this.prisma.subOrderItem.count({ where: { orderItem: { itemId: id } } }),
      this.prisma.projectOrderItem.count({ where: { itemId: id } }),
      this.prisma.returnRequestItem.count({ where: { orderItem: { itemId: id } } }),
      this.prisma.billOfMaterialItem.count({ where: { itemId: id } }),
    ]);

    const historicalRefs =
      orderItemsCount +
      subOrderItemsCount +
      projectOrderItemsCount +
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
