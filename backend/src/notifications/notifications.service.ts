import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationType, Prisma } from '@prisma/client';
import { orderStatusAr } from '../common/status-ar';
import { emitNotificationCreated } from './notification-events';
import { labelParam, notificationI18n } from './notification-i18n';
import { roleSeesNotice } from '../business/notice-audience';
import { FALLBACK_TEMPLATES, whatsappFallback } from './whatsapp-fallback';
import { t } from '../i18n/i18n';

/** The authenticated caller, as the JWT strategy attaches it to the request. */
export interface NotificationViewer {
  id?: string;
  role?: string;
  traderProfile?: { id?: string | null } | null;
  /**
   * Set by RolesGuard when a delegated team member acts for the business
   * (@MemberAccess, X-Business-Id): the viewer is then the business owner and
   * this records the member's role. The inbox shows only the business's
   * notices that role works on (business/notice-audience.ts), never the
   * owner's personal ones.
   */
  actingMember?: { userId?: string; role?: string | null } | null;
}

/** How many recent business notices a member's filtered inbox is built from. */
const MEMBER_WINDOW = 300;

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
    const notification = await this.prisma.notification.create({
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
    // Fire-and-forget (e.g. WhatsApp for opted-in traders); never throws.
    emitNotificationCreated(notification);
    return notification;
  }

  /**
   * Recipient scope by role. Every role that has a notification inbox is
   * listed explicitly; anything else — an unknown or new role, a
   * trader account without a profile, a missing id — gets a filter that
   * matches nothing. Never fall through to an unscoped or broadcast query.
   */
  private scope(viewer: NotificationViewer | undefined): Prisma.NotificationWhereInput {
    const DENY: Prisma.NotificationWhereInput = { id: { in: [] } };
    if (!viewer) return DENY;
    switch (viewer.role) {
      case 'ADMIN':
        // Broadcast admin notices plus ones addressed to this admin account.
        return viewer.id ? { traderId: null, OR: [{ userId: null }, { userId: viewer.id }] } : DENY;
      case 'CUSTOMER':
      case 'FINANCE':
        // Finance staff use the admin dashboard, which polls every signed-in
        // user's inbox: their own addressed notices only, never the broadcast.
        return viewer.id ? { userId: viewer.id } : DENY;
      case 'TRADER':
      case 'CABIN_MANUFACTURER':
        // Trader-addressed rows plus rows addressed to the trader's own user
        // account (e.g. tender notices are sent by userId).
        return viewer.traderProfile?.id
          ? { OR: [{ traderId: viewer.traderProfile.id }, { traderId: null, userId: viewer.id }] }
          : DENY;
      default:
        return DENY;
    }
  }

  /** The delegated role when a team member reads the business inbox, else null. */
  private memberRole(viewer: NotificationViewer | undefined): string | null {
    const role = viewer?.actingMember?.role;
    return role && role !== 'OWNER' && viewer?.traderProfile?.id ? role : null;
  }

  /** Recent business notices this member's role may see (read state is shared by the team). */
  private async memberNotices(viewer: NotificationViewer, role: string, unreadOnly: boolean) {
    const rows = await this.prisma.notification.findMany({
      where: { traderId: viewer.traderProfile!.id!, ...(unreadOnly ? { read: false } : {}) },
      orderBy: { createdAt: 'desc' },
      take: MEMBER_WINDOW,
    });
    return rows.filter((n) => roleSeesNotice(role, n));
  }

  async findAll(viewer: NotificationViewer | undefined, unreadOnly = false) {
    const role = this.memberRole(viewer);
    if (role) return (await this.memberNotices(viewer!, role, unreadOnly)).slice(0, 100);
    return this.prisma.notification.findMany({
      where: { ...this.scope(viewer), ...(unreadOnly ? { read: false } : {}) },
      orderBy: { createdAt: 'desc' }, take: 100,
    });
  }

  async markAsRead(id: string, viewer: NotificationViewer | undefined) {
    const role = this.memberRole(viewer);
    if (role) {
      const n = await this.prisma.notification.findFirst({ where: { id, traderId: viewer!.traderProfile!.id! } });
      if (!n || !roleSeesNotice(role, n)) return { count: 0 };
      return this.prisma.notification.updateMany({ where: { id: n.id }, data: { read: true, readAt: new Date() } });
    }
    return this.prisma.notification.updateMany({
      where: { id, ...this.scope(viewer) },
      data: { read: true, readAt: new Date() },
    });
  }

  async markAllAsRead(viewer: NotificationViewer | undefined) {
    const role = this.memberRole(viewer);
    if (role) {
      const ids = (await this.memberNotices(viewer!, role, true)).map((n) => n.id);
      if (!ids.length) return { count: 0 };
      return this.prisma.notification.updateMany({ where: { id: { in: ids } }, data: { read: true, readAt: new Date() } });
    }
    return this.prisma.notification.updateMany({
      where: { read: false, ...this.scope(viewer) },
      data: { read: true, readAt: new Date() },
    });
  }

  async getUnreadCount(viewer: NotificationViewer | undefined): Promise<number> {
    const role = this.memberRole(viewer);
    if (role) return (await this.memberNotices(viewer!, role, true)).length;
    return this.prisma.notification.count({ where: { read: false, ...this.scope(viewer) } });
  }

  // Helper methods for creating specific notification types
  /**
   * A new order landed — admin-only.
   *
   * Suppliers are deliberately NOT notified here. A candidate supplier at
   * checkout is not yet responsible for anything: the actionable notification
   * is `notifySubOrderAssigned`, which fires once the sub-order is really
   * theirs and links straight to it. Sending both gave one supplier two
   * notifications («وصلك طلب جديد» + «طلب جديد مُسند إليك») for the same order,
   * the first of which linked to a list instead of the work.
   */
  async notifyOrderCreated(orderId: string, orderNumber: string, customerName: string) {
    await this.create({
      type: NotificationType.ORDER_CREATED,
      title: 'طلب جديد',
      message: `طلب رقم ${orderNumber} من ${customerName}`,
      link: `/dashboard/orders/${orderId}`,
      metadata: { orderId, orderNumber },
    });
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
      title: t('ar', 'order.statusChanged.title'),
      message: t('ar', 'order.statusChanged.body', { orderNumber, status: orderStatusAr(newStatus) }),
      link: `/orders/${orderId}`,
      metadata: {
        orderId,
        orderNumber,
        status: newStatus,
        ...notificationI18n('order.statusChanged.title', 'order.statusChanged.body', {
          orderNumber,
          status: labelParam('orderStatus', newStatus),
        }),
        // No app: the montra_order_update template (unless their WhatsApp is linked for order updates).
        ...whatsappFallback(FALLBACK_TEMPLATES.orderUpdate, [orderNumber, orderStatusAr(newStatus)], orderId, { skipIfLinked: true }),
      },
    });

    // Notify trader if exists
    if (traderId) {
      await this.create({
        traderId,
        type: NotificationType.ORDER_STATUS_CHANGED,
        title: 'تحديث حالة الطلب',
        message: `أصبحت حالة الطلب رقم ${orderNumber}: ${orderStatusAr(newStatus)}`,
        // The trader portal routes orders by sub-order id, not order id.
        link: `/dashboard/orders`,
        metadata: {
          orderId,
          orderNumber,
          status: newStatus,
          ...notificationI18n('order.statusChanged.traderTitle', 'order.statusChanged.traderBody', {
            orderNumber,
            status: labelParam('orderStatus', newStatus),
          }),
        },
      });
    }
  }

  async notifySupportTicketCreated(ticketId: string, userId: string, userName: string) {
    await this.create({
      type: NotificationType.SUPPORT_TICKET_CREATED,
      title: 'تذكرة دعم جديدة',
      message: `تذكرة دعم جديدة من ${userName}`,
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
        metadata: {
          subOrderId,
          orderId: subOrder.orderId,
          ...notificationI18n('subOrder.assigned.title', 'subOrder.assigned.body', {
            orderNumber: subOrder.order.orderNumber,
          }),
        },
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
      metadata: {
        subOrderId,
        orderNumber,
        status: 'RE_SCHEDULED',
        ...notificationI18n('subOrder.rescheduled.title', 'subOrder.rescheduled.body', { orderNumber }),
      },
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
        // Admin-only message: naming the supplier here is fine.
        trader: { select: { companyName: true } },
      },
    });

    if (subOrder && subOrder.order) {
      // Notify admin. Customers only ever see Montra: the fulfilling
      // supplier's name never appears in this message.
      await this.create({
        type: NotificationType.ORDER_STATUS_CHANGED,
        title: 'المورد قبل الطلب',
        message: `قبل ${subOrder.trader?.companyName || 'المورد'} الطلب الفرعي ضمن الطلب رقم ${subOrder.order.orderNumber}`,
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
        title: "طلبك في الطريق",
        message: `شُحن جزء من طلبك وهو في الطريق إليك. الطلب: ${orderNumber || subOrderId}`,
      },
      DELIVERED: {
        title: "تم تسليم طلبك",
        message: `سُلِّم جزء من طلبك. الطلب: ${orderNumber || subOrderId}`,
      },
      CASH_RECEIVED: {
        title: "تم استلام المبلغ",
        message: `استلمنا قيمة طلبك نقدًا. الطلب: ${orderNumber || subOrderId}`,
      },
      // A failed delivery or cancellation is exactly when the customer must
      // hear from us — these used to fall through `if (!statusInfo) return`.
      DELIVERY_FAILED: {
        title: "تعذّر توصيل طلبك",
        message: `تعذّر توصيل جزء من طلبك، وسنتواصل معك لتحديد موعد توصيل جديد. الطلب: ${orderNumber || subOrderId}`,
      },
      CANCELLED: {
        title: "أُلغي جزء من طلبك",
        message: `أُلغي جزء من طلبك. الطلب: ${orderNumber || subOrderId}`,
      },
      // Keyed on RE_SCHEDULED, not ASSIGNED: the generic status updater also
      // forwards ASSIGNED, and a first assignment is not a reschedule.
      RE_SCHEDULED: {
        title: "تحدّد موعد توصيل جديد",
        message: `تحدّد موعد جديد لتوصيل طلبك، ويجري تجهيزه من جديد. الطلب: ${orderNumber || subOrderId}`,
      },
    };

    const statusInfo = statusMessages[status];
    if (!statusInfo) return;

    // The app opens the parent order (store-order push), so record its id too.
    let orderId: string | undefined;
    try {
      const so = await this.prisma.subOrder.findUnique({ where: { id: subOrderId }, select: { orderId: true } });
      orderId = so?.orderId ?? undefined;
    } catch {
      orderId = undefined;
    }

    await this.create({
      userId,
      type: NotificationType.ORDER_STATUS_CHANGED,
      title: statusInfo.title,
      message: statusInfo.message,
      link: `/orders/${subOrderId}`,
      metadata: {
        subOrderId,
        status,
        orderNumber,
        ...(orderId ? { orderId } : {}),
        // Keys exist for exactly the statuses in statusMessages above.
        ...notificationI18n(
          `subOrder.${status}.title` as any,
          `subOrder.${status}.body` as any,
          { orderNumber: orderNumber || subOrderId },
        ),
      },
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
        title: 'المورد رفض الطلب',
        message: `رُفض الطلب الفرعي ضمن الطلب رقم ${subOrder.order.orderNumber}. السبب: ${reason}`,
        link: `/dashboard/orders/${subOrder.orderId}`,
        metadata: { subOrderId, orderId: subOrder.orderId, traderId, reason },
      });
    }
  }
}

