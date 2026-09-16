import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ActivityType } from "@prisma/client";

@Injectable()
export class ActivityLogsService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    userId?: string;
    traderId?: string;
    type: ActivityType;
    entityType: string;
    entityId?: string;
    action: string;
    description: string;
    metadata?: any;
    ipAddress?: string;
    userAgent?: string;
  }) {
    return this.prisma.activityLog.create({
      data: {
        userId: data.userId,
        traderId: data.traderId,
        type: data.type,
        entityType: data.entityType,
        entityId: data.entityId,
        action: data.action,
        description: data.description,
        metadata: data.metadata || {},
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        trader: {
          select: {
            id: true,
            companyName: true,
          },
        },
      },
    });
  }

  async findAll(params: {
    userId?: string;
    traderId?: string;
    type?: ActivityType;
    entityType?: string;
    entityId?: string;
    limit?: number;
    offset?: number;
  }) {
    const where: any = {};

    if (params.userId) {
      where.userId = params.userId;
    }
    if (params.traderId) {
      where.traderId = params.traderId;
    }
    if (params.type) {
      where.type = params.type;
    }
    if (params.entityType) {
      where.entityType = params.entityType;
    }
    if (params.entityId) {
      where.entityId = params.entityId;
    }

    const [logs, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          trader: {
            select: {
              id: true,
              companyName: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        take: params.limit || 100,
        skip: params.offset || 0,
      }),
      this.prisma.activityLog.count({ where }),
    ]);

    return {
      logs,
      total,
      limit: params.limit || 100,
      offset: params.offset || 0,
    };
  }

  // Helper methods for common activity types
  async logOrderCreated(
    orderId: string,
    userId: string,
    orderNumber: string,
    metadata?: any
  ) {
    return this.create({
      userId,
      type: ActivityType.ORDER_CREATED,
      entityType: "order",
      entityId: orderId,
      action: "created",
      description: `Order #${orderNumber} created`,
      metadata,
    });
  }

  async logOrderStatusChanged(
    orderId: string,
    userId: string | undefined,
    orderNumber: string,
    oldStatus: string,
    newStatus: string,
    metadata?: any
  ) {
    return this.create({
      userId,
      type: ActivityType.ORDER_STATUS_CHANGED,
      entityType: "order",
      entityId: orderId,
      action: "status_changed",
      description: `Order #${orderNumber} status changed from ${oldStatus} to ${newStatus}`,
      metadata: { ...metadata, oldStatus, newStatus },
    });
  }

  async logItemCreated(
    itemId: string,
    userId: string,
    itemName: string,
    metadata?: any
  ) {
    return this.create({
      userId,
      type: ActivityType.ITEM_CREATED,
      entityType: "item",
      entityId: itemId,
      action: "created",
      description: `Item "${itemName}" created`,
      metadata,
    });
  }

  async logItemUpdated(
    itemId: string,
    userId: string,
    itemName: string,
    changes?: any,
    metadata?: any
  ) {
    return this.create({
      userId,
      type: ActivityType.ITEM_UPDATED,
      entityType: "item",
      entityId: itemId,
      action: "updated",
      description: `Item "${itemName}" updated`,
      metadata: { ...metadata, changes },
    });
  }

  async logItemDeleted(
    itemId: string,
    userId: string,
    itemName: string,
    metadata?: any
  ) {
    return this.create({
      userId,
      type: ActivityType.ITEM_DELETED,
      entityType: "item",
      entityId: itemId,
      action: "deleted",
      description: `Item "${itemName}" deleted`,
      metadata,
    });
  }

  async logListingCreated(
    listingId: string,
    userId: string,
    traderId: string,
    itemName: string,
    metadata?: any
  ) {
    return this.create({
      userId,
      traderId,
      type: ActivityType.LISTING_CREATED,
      entityType: "listing",
      entityId: listingId,
      action: "created",
      description: `Supplier listing for "${itemName}" created`,
      metadata,
    });
  }

  async logListingUpdated(
    listingId: string,
    userId: string,
    traderId: string,
    itemName: string,
    changes?: any,
    metadata?: any
  ) {
    return this.create({
      userId,
      traderId,
      type: ActivityType.LISTING_UPDATED,
      entityType: "listing",
      entityId: listingId,
      action: "updated",
      description: `Supplier listing for "${itemName}" updated`,
      metadata: { ...metadata, changes },
    });
  }

  async logListingDeleted(
    listingId: string,
    userId: string,
    traderId: string,
    itemName: string,
    metadata?: any
  ) {
    return this.create({
      userId,
      traderId,
      type: ActivityType.LISTING_DELETED,
      entityType: "listing",
      entityId: listingId,
      action: "deleted",
      description: `Supplier listing for "${itemName}" deleted`,
      metadata,
    });
  }

  async logUserCreated(
    userId: string,
    adminId: string,
    userName: string,
    metadata?: any
  ) {
    return this.create({
      userId: adminId,
      type: ActivityType.USER_CREATED,
      entityType: "user",
      entityId: userId,
      action: "created",
      description: `User "${userName}" created`,
      metadata,
    });
  }

  async logUserUpdated(
    userId: string,
    adminId: string,
    userName: string,
    changes?: any,
    metadata?: any
  ) {
    return this.create({
      userId: adminId,
      type: ActivityType.USER_UPDATED,
      entityType: "user",
      entityId: userId,
      action: "updated",
      description: `User "${userName}" updated`,
      metadata: { ...metadata, changes },
    });
  }

  async logUserStatusChanged(
    userId: string,
    adminId: string,
    userName: string,
    oldStatus: boolean,
    newStatus: boolean,
    metadata?: any
  ) {
    return this.create({
      userId: adminId,
      type: ActivityType.USER_STATUS_CHANGED,
      entityType: "user",
      entityId: userId,
      action: "status_changed",
      description: `User "${userName}" status changed from ${oldStatus ? "active" : "inactive"} to ${newStatus ? "active" : "inactive"}`,
      metadata: { ...metadata, oldStatus, newStatus },
    });
  }

  async logTraderCreated(
    traderId: string,
    userId: string,
    companyName: string,
    metadata?: any
  ) {
    return this.create({
      userId,
      traderId,
      type: ActivityType.TRADER_CREATED,
      entityType: "trader",
      entityId: traderId,
      action: "created",
      description: `Trader "${companyName}" created`,
      metadata,
    });
  }

  async logCategoryCreated(
    categoryId: string,
    userId: string,
    categoryName: string,
    metadata?: any
  ) {
    return this.create({
      userId,
      type: ActivityType.CATEGORY_CREATED,
      entityType: "category",
      entityId: categoryId,
      action: "created",
      description: `Category "${categoryName}" created`,
      metadata,
    });
  }

  async logCategoryUpdated(
    categoryId: string,
    userId: string,
    categoryName: string,
    changes?: any,
    metadata?: any
  ) {
    return this.create({
      userId,
      type: ActivityType.CATEGORY_UPDATED,
      entityType: "category",
      entityId: categoryId,
      action: "updated",
      description: `Category "${categoryName}" updated`,
      metadata: { ...metadata, changes },
    });
  }

  async logCategoryDeleted(
    categoryId: string,
    userId: string,
    categoryName: string,
    metadata?: any
  ) {
    return this.create({
      userId,
      type: ActivityType.CATEGORY_DELETED,
      entityType: "category",
      entityId: categoryId,
      action: "deleted",
      description: `Category "${categoryName}" deleted`,
      metadata,
    });
  }

  async logSubOrderAssigned(subOrderId: string, adminId: string, traderId: string) {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          select: { orderNumber: true },
        },
        trader: {
          select: { companyName: true },
        },
      },
    });

    if (subOrder) {
      return this.create({
        userId: adminId === "system" ? undefined : adminId,
        traderId,
        type: ActivityType.ORDER_UPDATED,
        entityType: "sub_order",
        entityId: subOrderId,
        action: "assigned",
        description: `SubOrder for order #${subOrder.order.orderNumber} assigned to ${subOrder.trader?.companyName || traderId}`,
        metadata: { subOrderId, orderId: subOrder.orderId, traderId },
      });
    }
  }

  async logSubOrderAccepted(subOrderId: string, traderId: string) {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          select: { orderNumber: true },
        },
        trader: {
          select: { companyName: true },
        },
      },
    });

    if (subOrder) {
      return this.create({
        traderId,
        type: ActivityType.ORDER_UPDATED,
        entityType: "sub_order",
        entityId: subOrderId,
        action: "accepted",
        description: `SubOrder for order #${subOrder.order.orderNumber} accepted by ${subOrder.trader?.companyName || traderId}`,
        metadata: { subOrderId, orderId: subOrder.orderId },
      });
    }
  }

  async logSubOrderRejected(subOrderId: string, traderId: string, reason: string) {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          select: { orderNumber: true },
        },
        trader: {
          select: { companyName: true },
        },
      },
    });

    if (subOrder) {
      return this.create({
        traderId,
        type: ActivityType.ORDER_UPDATED,
        entityType: "sub_order",
        entityId: subOrderId,
        action: "rejected",
        description: `SubOrder for order #${subOrder.order.orderNumber} rejected by ${subOrder.trader?.companyName || traderId}. Reason: ${reason}`,
        metadata: { subOrderId, orderId: subOrder.orderId, reason },
      });
    }
  }

  async logSubOrderStatusChanged(
    subOrderId: string,
    userId: string | undefined,
    oldStatus: string,
    newStatus: string,
    metadata?: any,
    traderId?: string
  ) {
    return this.create({
      userId,
      traderId,
      type: ActivityType.SYSTEM_EVENT,
      entityType: "subOrder",
      entityId: subOrderId,
      action: "status_changed",
      description: `SubOrder ${subOrderId} status changed from ${oldStatus} to ${newStatus}`,
      metadata: { ...metadata, oldStatus, newStatus },
    });
  }
}
