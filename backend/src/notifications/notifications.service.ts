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

  async findAll(userId?: string, traderId?: string, unreadOnly: boolean = false) {
    const where: any = {};
    
    if (userId) {
      where.userId = userId;
    }
    if (traderId) {
      where.traderId = traderId;
    }
    // If neither userId nor traderId, return admin notifications (both null)
    if (!userId && !traderId) {
      where.userId = null;
      where.traderId = null;
    }
    
    if (unreadOnly) {
      where.read = false;
    }

    return this.prisma.notification.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
      take: 100,
    });
  }

  async markAsRead(id: string, userId?: string, traderId?: string) {
    const where: any = { id };
    if (userId) {
      where.userId = userId;
    }
    if (traderId) {
      where.traderId = traderId;
    }

    return this.prisma.notification.updateMany({
      where,
      data: {
        read: true,
        readAt: new Date(),
      },
    });
  }

  async markAllAsRead(userId?: string, traderId?: string) {
    const where: any = { read: false };
    if (userId) {
      where.userId = userId;
    }
    if (traderId) {
      where.traderId = traderId;
    }
    if (!userId && !traderId) {
      where.userId = null;
      where.traderId = null;
    }

    return this.prisma.notification.updateMany({
      where,
      data: {
        read: true,
        readAt: new Date(),
      },
    });
  }

  async getUnreadCount(userId?: string, traderId?: string): Promise<number> {
    const where: any = { read: false };
    if (userId) {
      where.userId = userId;
    }
    if (traderId) {
      where.traderId = traderId;
    }
    if (!userId && !traderId) {
      where.userId = null;
      where.traderId = null;
    }

    return this.prisma.notification.count({ where });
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
        link: `/dashboard/orders/${orderId}`,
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
        link: `/dashboard/orders/${orderId}`,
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
}

