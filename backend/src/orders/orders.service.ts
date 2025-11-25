import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateOrderDto } from "./dto/create-order.dto";
import { OrderStatus } from "@prisma/client";
import { NotificationsService } from "../notifications/notifications.service";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";
import { PricingEngineService } from "../pricing-engine/pricing-engine.service";
import { SupplierAssignService } from "../services/supplier-assign.service";

@Injectable()
export class OrdersService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private activityLogsService: ActivityLogsService,
    private pricingEngine: PricingEngineService,
    private supplierAssign: SupplierAssignService
  ) {}

  async create(userId: string, dto: CreateOrderDto) {
    // Validate and get items/products
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException("Order must contain at least one item");
    }

    // Process item-based orders only
    const itemBasedOrders = dto.items.filter((item) => item.itemId);

    if (itemBasedOrders.length === 0) {
      throw new BadRequestException("Each item must have itemId");
    }

    let total = 0;
    let selectedSupplierId: string | null = null;
    let totalInternalSupplierPrice = 0;
    const orderItemsData: any[] = [];
    const supplierIds = new Set<string>();

    // Process new item-based orders
    for (const item of itemBasedOrders) {
      if (!item.itemId) continue;

      // Get pricing from pricing engine
      const pricing = await this.pricingEngine.getItemPrice(
        item.itemId,
        userId
      );

      if (pricing.stockAvailability.totalStock < item.quantity) {
        throw new BadRequestException(
          `Insufficient stock for item. Available: ${pricing.stockAvailability.totalStock}, Requested: ${item.quantity}`
        );
      }

      // Assign supplier using scoring + fallback
      let assignment: any;
      try {
        assignment = await this.supplierAssign.assignSupplier(
          item.itemId,
          item.quantity
        );
      } catch (err) {
        // No available supplier -> mark as unassigned
        throw err;
      }

      const subtotal = pricing.finalPrice * item.quantity;
      total += subtotal;

      if (assignment && assignment.supplierId) {
        supplierIds.add(assignment.supplierId);
        if (!selectedSupplierId) {
          selectedSupplierId = assignment.supplierId;
        }
        totalInternalSupplierPrice +=
          (assignment.internalSupplierPrice || 0) * item.quantity;
      }

      orderItemsData.push({
        itemId: item.itemId,
        quantity: item.quantity,
        price: pricing.finalPrice,
        subtotal,
        internalSupplierPrice: assignment?.internalSupplierPrice,
        adminMargin: pricing.adminMargin,
      });
    }

    // Add shipping cost
    total += dto.shippingCost || 0;

    // Calculate deposit amount (default 30%)
    const depositPercentage = dto.depositPercentage ?? 30;
    const depositAmount =
      dto.depositAmount ?? total * (depositPercentage / 100);

    // Calculate admin margin
    const adminMargin = total - totalInternalSupplierPrice;

    // Generate order number
    const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    // Create order with items in a transaction
    const order = await this.prisma.order.create({
      data: {
        orderNumber,
        userId,
        traderId: selectedSupplierId,
        paymentMethod: dto.paymentMethod,
        shippingAddress: dto.shippingAddress,
        billingAddress: dto.billingAddress,
        notes: dto.notes,
        shippingCost: dto.shippingCost || 0,
        depositAmount,
        depositPaid: false,
        status: "PENDING",
        paymentStatus: "PENDING",
        total,
        internalSupplierPrice:
          totalInternalSupplierPrice > 0 ? totalInternalSupplierPrice : null,
        adminMargin: adminMargin > 0 ? adminMargin : null,
        orderItems: {
          create: orderItemsData,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        orderItems: {
          include: {
            item: {
              include: {
                category: {
                  select: {
                    id: true,
                    name: true,
                    nameAr: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    // Update stock
    // For item-based orders, update supplier listings
    for (const item of itemBasedOrders) {
      if (!item.itemId) continue;
      const pricing = await this.pricingEngine.getItemPrice(
        item.itemId,
        userId
      );
      if (pricing.selectedSupplierId) {
        await this.prisma.supplierListing.updateMany({
          where: {
            itemId: item.itemId,
            supplierId: pricing.selectedSupplierId,
          },
          data: {
            stock: { decrement: item.quantity },
          },
        });
      }
    }

    // Create notifications
    try {
      const userName = order.user?.name || "Customer";
      await this.notificationsService.notifyOrderCreated(
        order.id,
        order.orderNumber,
        userName,
        Array.from(supplierIds)
      );
    } catch (error) {
      console.error("Failed to create notifications:", error);
    }

    // Log activity
    try {
      const itemsCount = order.orderItems?.length || 0;
      await this.activityLogsService.logOrderCreated(
        order.id,
        userId,
        order.orderNumber,
        {
          total: order.total,
          itemsCount,
        }
      );
    } catch (error) {
      console.error("Failed to log activity:", error);
    }

    return order;
  }

  async findAll(userId: string, userRole: string) {
    const where: any = {};

    if (userRole === "CUSTOMER") {
      where.userId = userId;
    } else if (userRole === "TRADER") {
      // Get trader's orders through products
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });

      if (trader) {
        where.orderItems = {
          some: {
            product: {
              traderId: trader.id,
            },
          },
        };
      }
    }
    // ADMIN sees all

    return this.prisma.order.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        orderItems: {
          include: {
            item: {
              include: {
                supplierListings: {
                  include: {
                    supplier: {
                      include: {
                        user: {
                          select: {
                            name: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string, userId: string, userRole: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        orderItems: {
          include: {
            item: {
              include: {
                category: true,
                supplierListings: {
                  where: { status: "ACTIVE" },
                  include: {
                    supplier: {
                      include: {
                        user: {
                          select: {
                            name: true,
                            email: true,
                            phone: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Check permissions
    if (userRole === "CUSTOMER" && order.userId !== userId) {
      throw new NotFoundException("Order not found");
    }

    if (userRole === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });

      if (trader) {
        const hasItem = order.orderItems.some((item) =>
          item.item?.supplierListings?.some(
            (listing) => listing.supplierId === trader.id
          )
        );
        if (!hasItem) {
          throw new NotFoundException("Order not found");
        }
      }
    }

    return order;
  }

  async updateStatus(
    id: string,
    status: OrderStatus,
    userId: string,
    userRole: string
  ) {
    const order = await this.findOne(id, userId, userRole);
    const oldStatus = order.status;

    await this.prisma.order.update({
      where: { id },
      data: { status },
    });

    // Create notification for status change
    try {
      await this.notificationsService.notifyOrderStatusChanged(
        order.id,
        order.orderNumber,
        status,
        order.userId,
        order.traderId || undefined
      );
    } catch (error) {
      console.error("Failed to create notification:", error);
    }

    // Log activity
    try {
      await this.activityLogsService.logOrderStatusChanged(
        order.id,
        userId,
        order.orderNumber,
        oldStatus,
        status
      );
    } catch (error) {
      console.error("Failed to log activity:", error);
    }

    return { message: "Order status updated successfully" };
  }
}
