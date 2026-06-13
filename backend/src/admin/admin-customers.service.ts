import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";

const SAFE_CUSTOMER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  isActive: true,
  trustStatus: true,
  failedDeliveries: true,
  blockedAt: true,
  createdAt: true,
} as const;

/**
 * Admin-side view and control of customer trust (fake-order protection).
 * The counter and WARNING/BLOCKED status are driven automatically by
 * customer-fault delivery failures; admins inspect the history and can lift a
 * block when an account is cleared.
 */
@Injectable()
export class AdminCustomersService {
  private readonly logger = new Logger(AdminCustomersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService
  ) {}

  /** Customers flagged WARNING or BLOCKED, worst first. */
  async findFlagged() {
    return this.prisma.user.findMany({
      where: { trustStatus: { in: ["WARNING", "BLOCKED"] } },
      select: SAFE_CUSTOMER_SELECT,
      orderBy: [{ trustStatus: "desc" }, { failedDeliveries: "desc" }],
    });
  }

  /** A customer's trust standing plus their full failed/cancelled-delivery history. */
  async getTrustProfile(customerId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: customerId },
      select: SAFE_CUSTOMER_SELECT,
    });
    if (!user) {
      throw new NotFoundException("Customer not found");
    }

    const failures = await this.prisma.subOrder.findMany({
      where: {
        order: { userId: customerId },
        status: { in: ["DELIVERY_FAILED", "CANCELLED"] },
      },
      select: {
        id: true,
        status: true,
        deliveryFailedAt: true,
        deliveryFailureReason: true,
        cancellationReason: true,
        order: { select: { id: true, orderNumber: true } },
      },
      orderBy: { deliveryFailedAt: "desc" },
    });

    const [totalOrders, deliveredOrders] = await Promise.all([
      this.prisma.order.count({ where: { userId: customerId } }),
      this.prisma.order.count({ where: { userId: customerId, status: "DELIVERED" } }),
    ]);

    const history = failures.map((f) => {
      const detail = (f.deliveryFailureReason as any) || {};
      return {
        subOrderId: f.id,
        orderId: f.order?.id,
        orderNumber: f.order?.orderNumber,
        status: f.status,
        reason: detail.reason ?? null,
        customerFault: detail.customerFault ?? null,
        notes: detail.notes ?? f.cancellationReason ?? null,
        at: f.deliveryFailedAt,
      };
    });

    return {
      ...user,
      stats: { totalOrders, deliveredOrders, failedDeliveries: user.failedDeliveries },
      history,
    };
  }

  /** Lift an auto-block: reset the counter to NORMAL and clear blockedAt. */
  async unblock(customerId: string, adminId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: customerId },
      select: { id: true, name: true, trustStatus: true },
    });
    if (!user) {
      throw new NotFoundException("Customer not found");
    }

    const updated = await this.prisma.user.update({
      where: { id: customerId },
      data: { failedDeliveries: 0, trustStatus: "NORMAL", blockedAt: null },
      select: SAFE_CUSTOMER_SELECT,
    });

    try {
      await this.notifications.create({
        userId: customerId,
        type: "SYSTEM_ALERT" as any,
        title: "تم إعادة تفعيل حسابك",
        message: "تمت مراجعة حسابك وإعادة تفعيله. يمكنك الآن إنشاء طلبات جديدة.",
        metadata: { unblockedBy: adminId },
      });
    } catch (err) {
      this.logger.error(`Unblock notification failed for customer ${customerId}:`, err);
    }

    this.logger.log(`Customer ${customerId} unblocked by admin ${adminId}`);
    return updated;
  }
}
