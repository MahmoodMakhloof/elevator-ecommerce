import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationType } from '@prisma/client';

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    userId?: string;
    traderId?: string;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    metadata?: any;
  }) {
    return this.prisma.notification.create({
      data: {
        userId: data.userId,
        traderId: data.traderId,
        type: data.type,
        title: data.title,
        message: data.message,
        link: data.link,
        metadata: data.metadata || {},
      },
    });
  }

  private scope(userId?: string, traderId?: string, adminUserId?: string) {
    if (userId || traderId) return { ...(userId ? { userId } : {}), ...(traderId ? { traderId } : {}) };
    if (adminUserId) return { traderId: null, OR: [{ userId: null }, { userId: adminUserId }] };
    return { userId: null, traderId: null };
  }

  async findAll(userId?: string, traderId?: string, unreadOnly = false, adminUserId?: string) {
    return this.prisma.notification.findMany({
      where: { ...this.scope(userId, traderId, adminUserId), ...(unreadOnly ? { read: false } : {}) },
      orderBy: { createdAt: 'desc' }, take: 100,
    });
  }

  async markAsRead(id: string, userId?: string, traderId?: string, adminUserId?: string) {
    return this.prisma.notification.updateMany({
      where: { id, ...this.scope(userId, traderId, adminUserId) },
      data: { read: true, readAt: new Date() },
    });
  }

  async markAllAsRead(userId?: string, traderId?: string, adminUserId?: string) {
    return this.prisma.notification.updateMany({
      where: { read: false, ...this.scope(userId, traderId, adminUserId) },
      data: { read: true, readAt: new Date() },
    });
  }

  async getUnreadCount(userId?: string, traderId?: string, adminUserId?: string): Promise<number> {
    return this.prisma.notification.count({ where: { read: false, ...this.scope(userId, traderId, adminUserId) } });
  }

  // Helper methods for creating specific notification types
  async notifyOrderCreated(orderId: string, orderNumber: string, customerName: string, traderIds: string[]) {
    // Notify admin
    await this.create({
      type: NotificationType.ORDER_CREATED,
      title: 'New Order',
      message: `Order #${orderNumber} from ${customerName}`,
      link: `/dashboard/orders/${orderId}`,
      metadata: { orderId, orderNumber },
    });

    // Notify traders
    for (const traderId of traderIds) {
      await this.create({
        traderId,
        type: NotificationType.ORDER_CREATED,
        title: 'New Order',
        message: `You have a new order #${orderNumber} from ${customerName}`,
        // The trader portal routes orders by sub-order id, not order id.
        link: `/dashboard/orders`,
        metadata: { orderId, orderNumber },
      });
    }
  }

  async notifyOrderStatusChanged(
    orderId: string,
    orderNumber: string,
    newStatus: string,
    customerId: string,
    traderId?: string
  ) {
    // Notify customer
    await this.create({
      userId: customerId,
      type: NotificationType.ORDER_STATUS_CHANGED,
      title: 'Order Status Updated',
      message: `Your order #${orderNumber} status has been changed to ${newStatus}`,
      link: `/orders/${orderId}`,
      metadata: { orderId, orderNumber, status: newStatus },
    });

    // Notify trader if exists
    if (traderId) {
      await this.create({
        traderId,
        type: NotificationType.ORDER_STATUS_CHANGED,
        title: 'Order Status Updated',
        message: `Order #${orderNumber} status changed to ${newStatus}`,
        // The trader portal routes orders by sub-order id, not order id.
        link: `/dashboard/orders`,
        metadata: { orderId, orderNumber, status: newStatus },
      });
    }
  }

  async notifySupportTicketCreated(ticketId: string, userId: string, userName: string) {
    await this.create({
      type: NotificationType.SUPPORT_TICKET_CREATED,
      title: 'New Support Ticket',
      message: `New support ticket from ${userName}`,
      link: `/dashboard/support/${ticketId}`,
      metadata: { ticketId, userId },
    });
  }

  async notifySubOrderAssigned(subOrderId: string, traderId: string) {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          select: { orderNumber: true },
        },
      },
    });

    if (subOrder) {
      await this.create({
        traderId,
        type: NotificationType.ORDER_CREATED,
        title: 'طلب جديد مُسند إليك',
        message: `تم إسناد طلب جديد إليك ضمن الطلب رقم ${subOrder.order.orderNumber}. جهّز الشحنة.`,
        link: `/dashboard/sub-orders/${subOrderId}`,
        metadata: { subOrderId, orderId: subOrder.orderId },
      });
    }
  }

  /** The supplier learns an admin rescheduled their failed delivery and it is back on their list. */
  async notifySubOrderRescheduled(subOrderId: string, traderId: string, orderNumber: string) {
    await this.create({
      traderId,
      type: NotificationType.ORDER_STATUS_CHANGED,
      title: 'تمت إعادة جدولة التوصيل',
      message: `أعادت الإدارة جدولة توصيل الطلب رقم ${orderNumber}. برجاء إعادة الشحن للعميل.`,
      link: `/dashboard/sub-orders/${subOrderId}`,
      metadata: { subOrderId, orderNumber, status: 'RE_SCHEDULED' },
    });
  }

  /** Admin-scoped (userId and traderId null) alert that a delivery failed. */
  async notifyAdminsSubOrderDeliveryFailed(
    subOrderId: string,
    orderId: string,
    orderNumber: string,
    reason: string,
    cancelled: boolean
  ) {
    await this.create({
      type: NotificationType.ORDER_STATUS_CHANGED,
      title: cancelled ? 'إلغاء بعد فشل التوصيل مرتين' : 'فشل توصيل طلب',
      message: cancelled
        ? `فشل توصيل جزء من الطلب رقم ${orderNumber} بعد إعادة الجدولة وتم إلغاؤه. السبب: ${reason}`
        : `أبلغ المورد عن فشل توصيل جزء من الطلب رقم ${orderNumber}. السبب: ${reason}. يمكن إعادة الجدولة من لوحة الإدارة.`,
      link: `/dashboard/orders/${orderId}`,
      metadata: { subOrderId, orderId, orderNumber, reason, status: cancelled ? 'CANCELLED' : 'DELIVERY_FAILED' },
    });
  }

  async notifySubOrderAccepted(subOrderId: string, traderId: string) {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        order: {
          select: { orderNumber: true, userId: true },
        },
        trader: {
          select: { companyName: true },
        },
      },
    });

    if (subOrder && subOrder.order) {
      // Notify admin
      await this.create({
        type: NotificationType.ORDER_STATUS_CHANGED,
        title: 'SubOrder Accepted',
        message: `SubOrder for order #${subOrder.order.orderNumber} has been accepted by ${subOrder.trader?.companyName || 'trader'}`,
        link: `/dashboard/orders/${subOrder.orderId}`,
        metadata: { subOrderId, orderId: subOrder.orderId, traderId },
      });
    }
  }

  async notifySubOrderStatusChanged(
    subOrderId: string,
    userId: string,
    status: string,
    orderNumber?: string
  ) {
    const statusMessages: Record<string, { title: string; message: string }> = {
      SHIPPED: {
        title: "SubOrder Shipped",
        message: `Your SubOrder has been shipped. Order: ${orderNumber || subOrderId}`,
      },
      DELIVERED: {
        title: "SubOrder Delivered",
        message: `Your SubOrder has been delivered. Order: ${orderNumber || subOrderId}`,
      },
      CASH_RECEIVED: {
        title: "Payment Received",
        message: `Cash payment has been received for your SubOrder. Order: ${orderNumber || subOrderId}`,
      },
      // A failed delivery or cancellation is exactly when the customer must
      // hear from us — these used to fall through `if (!statusInfo) return`.
      DELIVERY_FAILED: {
        title: "Delivery Failed",
        message: `We could not deliver part of your order. We will contact you to arrange a new delivery. Order: ${orderNumber || subOrderId}`,
      },
      CANCELLED: {
        title: "Order Part Cancelled",
        message: `Part of your order has been cancelled. Order: ${orderNumber || subOrderId}`,
      },
      // Keyed on RE_SCHEDULED, not ASSIGNED: the generic status updater also
      // forwards ASSIGNED, and a first assignment is not a reschedule.
      RE_SCHEDULED: {
        title: "Delivery Rescheduled",
        message: `Your delivery has been rescheduled and is being prepared again. Order: ${orderNumber || subOrderId}`,
      },
    };

    const statusInfo = statusMessages[status];
    if (!statusInfo) return;

    await this.create({
      userId,
      type: NotificationType.ORDER_STATUS_CHANGED,
      title: statusInfo.title,
      message: statusInfo.message,
      link: `/orders/${subOrderId}`,
      metadata: { subOrderId, status, orderNumber },
    });
  }

  async notifySubOrderRejected(subOrderId: string, traderId: string, reason: string) {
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
      // Notify admin
      await this.create({
        type: NotificationType.ORDER_STATUS_CHANGED,
        title: 'SubOrder Rejected',
        message: `SubOrder for order #${subOrder.order.orderNumber} has been rejected. Reason: ${reason}`,
        link: `/dashboard/orders/${subOrder.orderId}`,
        metadata: { subOrderId, orderId: subOrder.orderId, traderId, reason },
      });
    }
  }
}

