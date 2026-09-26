import { NotificationsService } from './notifications.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { onNotificationCreated } from './notification-events';

describe('NotificationsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: NotificationsService;

  beforeEach(() => {
    prisma = createMockPrisma(['notification', 'subOrder']);
    service = new NotificationsService(prisma as any);
  });

  const customer = { id: 'u1', role: 'CUSTOMER' };
  const trader = { id: 'tu1', role: 'TRADER', traderProfile: { id: 't1' } };
  const factory = { id: 'fu1', role: 'CABIN_MANUFACTURER', traderProfile: { id: 'f1' } };
  const admin = { id: 'admin-1', role: 'ADMIN' };
  const ADMIN_SCOPE = { traderId: null, OR: [{ userId: null }, { userId: 'admin-1' }] };
  const DENY = { id: { in: [] } };

  describe('findAll scoping', () => {
    beforeEach(() => prisma.notification.findMany.mockResolvedValue([]));

    it('scopes to userId for customers', async () => {
      await service.findAll(customer);
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1' } }),
      );
    });

    it('scopes to traderId for traders', async () => {
      await service.findAll(trader);
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { traderId: 't1' } }),
      );
    });

    it('scopes to traderId for cabin manufacturers', async () => {
      await service.findAll(factory);
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { traderId: 'f1' } }),
      );
    });

    it('admin sees broadcast notices and notices addressed to their own account', async () => {
      await service.findAll(admin, true);
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { read: false, ...ADMIN_SCOPE } }),
      );
    });

    it('unreadOnly adds read:false to the filter', async () => {
      await service.findAll(customer, true);
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1', read: false } }),
      );
    });
  });

  describe('default-deny', () => {
    beforeEach(() => {
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.updateMany.mockResolvedValue({ count: 0 });
      prisma.notification.count.mockResolvedValue(0);
    });

    it.each([
      ['an unknown role', { id: 'x1', role: 'AUDITOR' }],
      ['a FINANCE account without an id', { role: 'FINANCE' }],
      ['a trader without a profile', { id: 'tu2', role: 'TRADER' }],
      ['a cabin manufacturer without a profile', { id: 'fu2', role: 'CABIN_MANUFACTURER', traderProfile: null }],
      ['a customer without an id', { role: 'CUSTOMER' }],
      ['an admin without an id', { role: 'ADMIN' }],
      ['no viewer at all', undefined],
    ])('%s gets a where that matches nothing', async (_label, viewer) => {
      await service.findAll(viewer as any);
      expect(prisma.notification.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: DENY }));
      await service.markAsRead('n1', viewer as any);
      expect(prisma.notification.updateMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { id: 'n1', ...DENY } }),
      );
      await service.markAllAsRead(viewer as any);
      expect(prisma.notification.updateMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { read: false, ...DENY } }),
      );
      await service.getUnreadCount(viewer as any);
      expect(prisma.notification.count).toHaveBeenLastCalledWith({ where: { read: false, ...DENY } });
    });

    it('FINANCE sees only notifications addressed to its own account', async () => {
      // Finance staff use the admin dashboard, which polls this inbox for
      // every signed-in user; they must get their own (possibly empty) inbox,
      // never the admin broadcast and never a 403.
      await service.findAll({ id: 'fin1', role: 'FINANCE' } as any);
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'fin1' } }),
      );
    });

    it('a customer that also carries a traderProfile is still scoped by role (userId only)', async () => {
      await service.findAll({ ...customer, traderProfile: { id: 't1' } });
      expect(prisma.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1' } }),
      );
    });
  });

  describe('markAsRead scoping', () => {
    beforeEach(() => prisma.notification.updateMany.mockResolvedValue({ count: 1 }));

    it('customer update is scoped to their own userId', async () => {
      await service.markAsRead('n1', customer);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'n1', userId: 'u1' },
          data: expect.objectContaining({ read: true }),
        }),
      );
    });

    it('trader update is scoped to their traderId', async () => {
      await service.markAsRead('n1', trader);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'n1', traderId: 't1' } }),
      );
    });

    it('admin read cannot mutate a customer notice', async () => {
      await service.markAsRead('notice', admin);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'notice', ...ADMIN_SCOPE } }),
      );
    });
  });

  describe('markAllAsRead scoping', () => {
    beforeEach(() => prisma.notification.updateMany.mockResolvedValue({ count: 2 }));

    it('customer scope only touches own unread rows', async () => {
      await service.markAllAsRead(customer);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { read: false, userId: 'u1' } }),
      );
    });

    it('admin scope only touches broadcast rows and their own', async () => {
      await service.markAllAsRead(admin);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { read: false, ...ADMIN_SCOPE } }),
      );
    });
  });

  describe('getUnreadCount', () => {
    it('counts unread rows in the caller scope', async () => {
      prisma.notification.count.mockResolvedValue(3);
      await expect(service.getUnreadCount(trader)).resolves.toBe(3);
      expect(prisma.notification.count).toHaveBeenCalledWith({
        where: { read: false, traderId: 't1' },
      });
    });
  });

  describe('notifyOrderCreated', () => {
    it('notifies admins only — the supplier hears about it at assignment', async () => {
      prisma.notification.create.mockResolvedValue({});

      await service.notifyOrderCreated('o1', 'ORD-1', 'Customer X');

      expect(prisma.notification.create).toHaveBeenCalledTimes(1);
      const data = prisma.notification.create.mock.calls[0][0].data;
      // Admin notification: no userId, no traderId.
      expect(data.userId).toBeUndefined();
      expect(data.traderId).toBeUndefined();
      expect(data.link).toBe('/dashboard/orders/o1');
    });
  });

  describe('notifyOrderTotalAdjusted', () => {
    it('tells the customer the new total and links to their order', async () => {
      prisma.notification.create.mockResolvedValue({});

      await service.notifyOrderTotalAdjusted('o1', 'ORD-1', 'u1', 12715, 12700);

      const data = prisma.notification.create.mock.calls[0][0].data;
      expect(data.userId).toBe('u1');
      expect(data.traderId).toBeUndefined();
      expect(data.link).toBe('/orders/o1');
      expect(data.metadata).toMatchObject({ previousTotal: 12715, newTotal: 12700 });
    });

    it('names the balance still due at the door when there is one', async () => {
      prisma.notification.create.mockResolvedValue({});
      await service.notifyOrderTotalAdjusted('o1', 'ORD-1', 'u1', 10000, 10040, 7540);
      const data = prisma.notification.create.mock.calls[0][0].data;
      expect(data.message).toContain('7,540');
      expect(data.message).toContain('عند الاستلام');
    });

    it('does not ask for money at the door when nothing is due', async () => {
      prisma.notification.create.mockResolvedValue({});
      await service.notifyOrderTotalAdjusted('o1', 'ORD-1', 'u1', 10000, 10040, 0);
      const data = prisma.notification.create.mock.calls[0][0].data;
      expect(data.message).not.toContain('عند الاستلام');
    });
  });

  describe('notifySubOrderStatusChanged', () => {
    it('does nothing for statuses without a message template', async () => {
      await service.notifySubOrderStatusChanged('so1', 'u1', 'PROCESSING', 'ORD-1');
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('notifies the customer for DELIVERED', async () => {
      prisma.notification.create.mockResolvedValue({});
      await service.notifySubOrderStatusChanged('so1', 'u1', 'DELIVERED', 'ORD-1');
      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'u1',
            // Arabic-first: notification copy is stored already localized.
            title: 'تم تسليم طلبك',
          }),
        }),
      );
    });
  });

  describe('create → notification listeners (WhatsApp)', () => {
    const row = { id: 'n1', traderId: 't1', type: 'ORDER_CREATED', title: 'T', message: 'M', link: '/x' };

    it('announces the created notification to listeners', async () => {
      prisma.notification.create.mockResolvedValue(row);
      const listener = jest.fn();
      const off = onNotificationCreated(listener);
      const res = await service.create({ traderId: 't1', type: 'ORDER_CREATED' as any, title: 'T', message: 'M', link: '/x' });
      off();
      expect(res).toBe(row);
      expect(listener).toHaveBeenCalledWith(row);
    });

    it('a failing listener never fails create()', async () => {
      prisma.notification.create.mockResolvedValue(row);
      const off1 = onNotificationCreated(() => {
        throw new Error('sync');
      });
      const off2 = onNotificationCreated(() => Promise.reject(new Error('async')));
      await expect(
        service.create({ traderId: 't1', type: 'ORDER_CREATED' as any, title: 'T', message: 'M' }),
      ).resolves.toBe(row);
      off1();
      off2();
    });
  });
});
