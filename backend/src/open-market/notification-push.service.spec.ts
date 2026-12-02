import { NotificationPushService } from './notification-push.service';
import { emitNotificationCreated } from '../notifications/notification-events';

describe('NotificationPushService', () => {
  const make = () => {
    const prisma: any = {
      traderProfile: { findUnique: jest.fn().mockResolvedValue({ userId: 'tu1' }) },
      user: { findUnique: jest.fn().mockResolvedValue({ role: 'CUSTOMER' }) },
    };
    const push: any = { sendToUsers: jest.fn(async (ids: string[]) => new Set(ids)) };
    const service = new NotificationPushService(prisma, push);
    return { service, prisma, push };
  };

  it('pushes a trader notification to the trader user with the deep link', async () => {
    const { service, prisma, push } = make();
    const reached = await service.handle({
      id: 'n1',
      traderId: 't1',
      type: 'ORDER_CREATED',
      title: 'طلب جديد مُسند إليك',
      message: 'جهّز الشحنة',
      metadata: { subOrderId: 's1', orderId: 'o1' },
    });
    expect(reached).toBe(true);
    expect(prisma.traderProfile.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 't1' } }));
    expect(push.sendToUsers).toHaveBeenCalledWith(['tu1'], {
      title: 'طلب جديد مُسند إليك',
      body: 'جهّز الشحنة',
      data: { screen: 'trader-order', id: 's1', notificationId: 'n1' },
    });
  });

  it('pushes a customer notification to that user', async () => {
    const { service, push } = make();
    await service.handle({ id: 'n2', userId: 'u1', type: 'RETURN_STATUS_UPDATED', title: 'T', message: 'M', metadata: { returnId: 'r1' } });
    expect(push.sendToUsers).toHaveBeenCalledWith(['u1'], expect.objectContaining({ data: expect.objectContaining({ screen: 'store-return', id: 'r1' }) }));
  });

  it('never pushes admin broadcast notices', async () => {
    const { service, push, prisma } = make();
    expect(await service.handle({ id: 'n3', type: 'ORDER_CREATED', title: 'T', message: 'M' })).toBe(false);
    expect(push.sendToUsers).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('never pushes notices addressed to staff accounts', async () => {
    const { service, push, prisma } = make();
    prisma.user.findUnique.mockResolvedValue({ role: 'ADMIN' });
    expect(await service.handle({ id: 'n4', userId: 'a1', type: 'SYSTEM_ALERT', title: 'T', message: 'M', metadata: { orderId: 'o1' } })).toBe(false);
    prisma.user.findUnique.mockResolvedValue({ role: 'FINANCE' });
    expect(await service.handle({ id: 'n5', userId: 'f1', type: 'SYSTEM_ALERT', title: 'T', message: 'M' })).toBe(false);
    expect(push.sendToUsers).not.toHaveBeenCalled();
  });

  it.each(['PART_REQUEST_NEW', 'PART_OFFER_RECEIVED', 'PRO_VERIFICATION_REVIEWED'])(
    'skips %s (its producer pushes itself)',
    async (type) => {
      const { service, push } = make();
      expect(await service.handle({ id: 'n6', userId: 'u1', traderId: null, type, title: 'T', message: 'M' })).toBe(false);
      expect(push.sendToUsers).not.toHaveBeenCalled();
    },
  );

  it('does not push for a trader profile that no longer exists', async () => {
    const { service, push, prisma } = make();
    prisma.traderProfile.findUnique.mockResolvedValue(null);
    expect(await service.handle({ id: 'n7', traderId: 'gone', type: 'SYSTEM_ALERT', title: 'T', message: 'M' })).toBe(false);
    expect(push.sendToUsers).not.toHaveBeenCalled();
  });

  it('is fire-and-forget: failures never reach the caller', async () => {
    const { service, push } = make();
    push.sendToUsers.mockRejectedValue(new Error('expo down'));
    (service as any).logger = { warn: jest.fn() };
    expect(() =>
      service.onNotification({ id: 'n8', userId: 'u1', type: 'SYSTEM_ALERT', title: 'T', message: 'M', metadata: { orderId: 'o1' } }),
    ).not.toThrow();
    await new Promise((r) => setImmediate(r));
    expect((service as any).logger.warn).toHaveBeenCalled();
  });

  it('subscribes to created notifications on init and unsubscribes on destroy', async () => {
    const { service, push } = make();
    service.onModuleInit();
    emitNotificationCreated({ id: 'n9', userId: 'u1', type: 'SYSTEM_ALERT', title: 'T', message: 'M', metadata: { orderId: 'o1' } });
    await new Promise((r) => setImmediate(r));
    expect(push.sendToUsers).toHaveBeenCalledTimes(1);
    service.onModuleDestroy();
    emitNotificationCreated({ id: 'n10', userId: 'u1', type: 'SYSTEM_ALERT', title: 'T', message: 'M' });
    await new Promise((r) => setImmediate(r));
    expect(push.sendToUsers).toHaveBeenCalledTimes(1);
  });
  describe('recipient language', () => {
    const localized = {
      title: 'طلبك في الطريق',
      message: 'اتشحن جزء من طلبك وهو في الطريق إليك. الطلب: ORD-1',
      metadata: {
        subOrderId: 's1',
        orderId: 'o1',
        i18n: { title: 'subOrder.SHIPPED.title', body: 'subOrder.SHIPPED.body', params: { orderNumber: 'ORD-1' } },
      },
    };

    it('renders a keyed notification in an English customer\'s language', async () => {
      const { service, prisma, push } = make();
      prisma.user.findUnique.mockResolvedValue({ role: 'CUSTOMER', locale: 'en' });
      await service.handle({ id: 'n11', userId: 'u1', type: 'ORDER_STATUS_CHANGED', ...localized });
      expect(push.sendToUsers).toHaveBeenCalledWith(['u1'], expect.objectContaining({
        title: 'Your order is on its way',
        body: 'Part of your order has shipped and is on its way to you. Order: ORD-1',
      }));
    });

    it('pushes the stored Arabic to an Arabic customer', async () => {
      const { service, prisma, push } = make();
      prisma.user.findUnique.mockResolvedValue({ role: 'CUSTOMER', locale: 'ar' });
      await service.handle({ id: 'n12', userId: 'u1', type: 'ORDER_STATUS_CHANGED', ...localized });
      expect(push.sendToUsers).toHaveBeenCalledWith(['u1'], expect.objectContaining({
        title: localized.title,
        body: localized.message,
      }));
    });

    it("uses the trader owner's locale", async () => {
      const { service, prisma, push } = make();
      prisma.traderProfile.findUnique.mockResolvedValue({ userId: 'tu1', user: { locale: 'en-GB' } });
      await service.handle({
        id: 'n13',
        traderId: 't1',
        type: 'ORDER_CREATED',
        title: 'طلب جديد مُسند إليك',
        message: '…',
        metadata: { subOrderId: 's1', i18n: { title: 'subOrder.assigned.title', body: 'subOrder.assigned.body', params: { orderNumber: 'ORD-9' } } },
      });
      expect(push.sendToUsers).toHaveBeenCalledWith(['tu1'], expect.objectContaining({
        title: 'New order assigned to you',
        body: 'A new order was assigned to you under order ORD-9. Prepare the shipment.',
      }));
    });

    it('falls back to the stored text when an English recipient gets an unkeyed notification', async () => {
      const { service, prisma, push } = make();
      prisma.user.findUnique.mockResolvedValue({ role: 'CUSTOMER', locale: 'en' });
      await service.handle({ id: 'n14', userId: 'u1', type: 'SYSTEM_ALERT', title: 'ت', message: 'م', metadata: { orderId: 'o1' } });
      expect(push.sendToUsers).toHaveBeenCalledWith(['u1'], expect.objectContaining({ title: 'ت', body: 'م' }));
    });
  });
});
