import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { readWhatsAppEnv } from '../whatsapp/whatsapp.env';
import { ReviewRequestService } from './review-request.service';

describe('ReviewRequestService', () => {
  const NOW = new Date('2026-09-22T12:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let mail: { send: jest.Mock };
  let outbox: { enqueue: jest.Mock };
  let waConfig: { get: jest.Mock };
  const cronLock = { withLock: jest.fn((_n: string, _t: number, fn: () => Promise<unknown>) => fn()) };

  const build = (enabled = true) =>
    new ReviewRequestService(
      prisma as any,
      cronLock as any,
      mail as any,
      outbox as any,
      waConfig as any,
      { ...readWhatsAppEnv({}), enabled },
    );

  const dueRow = (over: Record<string, any> = {}) => ({
    id: 'rr1',
    order: {
      id: 'o1',
      orderNumber: 'ORD-1',
      status: 'DELIVERED',
      userId: 'u1',
      shippingAddress: { governorate: 'القاهرة', phone: '01011111111' },
      user: { name: 'محمود مخلوف', email: 'm@x.com', phone: '01012345678', isActive: true, anonymizedAt: null },
      ...over,
    },
  });

  beforeEach(() => {
    prisma = createMockPrisma(['order', 'reviewRequest', 'review', 'notification', 'whatsAppConversation']);
    mail = { send: jest.fn().mockResolvedValue({ sent: true }) };
    outbox = { enqueue: jest.fn().mockResolvedValue({ id: 'm1' }) };
    waConfig = { get: jest.fn().mockResolvedValue({ notificationsEnabled: true }) };
    prisma.review.count.mockResolvedValue(0);
    prisma.reviewRequest.updateMany.mockResolvedValue({ count: 1 });
    prisma.reviewRequest.update.mockResolvedValue({});
    prisma.notification.create.mockResolvedValue({ id: 'n1' });
    prisma.whatsAppConversation.findFirst.mockResolvedValue({ id: 'c1' });
  });

  describe('detect', () => {
    it('schedules one request per newly delivered order, due 48h after delivery', async () => {
      const delivered = new Date('2026-09-21T09:00:00Z');
      prisma.order.findMany.mockResolvedValue([{ id: 'o1', updatedAt: delivered }]);
      prisma.reviewRequest.createMany.mockResolvedValue({ count: 1 });
      expect(await build().detect(NOW)).toBe(1);
      const where = prisma.order.findMany.mock.calls[0][0].where;
      expect(where.status).toBe('DELIVERED');
      expect(where.reviewRequest).toEqual({ is: null });
      expect(where.updatedAt.gte.getTime()).toBe(NOW.getTime() - 14 * 24 * 3_600_000);
      expect(prisma.reviewRequest.createMany).toHaveBeenCalledWith({
        data: [{ orderId: 'o1', dueAt: new Date('2026-09-23T09:00:00Z') }],
        skipDuplicates: true,
      });
    });

    it('writes nothing when there is nothing new', async () => {
      prisma.order.findMany.mockResolvedValue([]);
      expect(await build().detect(NOW)).toBe(0);
      expect(prisma.reviewRequest.createMany).not.toHaveBeenCalled();
    });
  });

  describe('sendDue', () => {
    it('claims, then sends in-app + WhatsApp + email with the review link', async () => {
      prisma.reviewRequest.findMany.mockResolvedValue([dueRow()]);
      expect(await build().sendDue(NOW)).toBe(1);

      expect(prisma.reviewRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 'rr1', status: 'PENDING' },
        data: { status: 'SENT', sentAt: NOW },
      });
      const n = prisma.notification.create.mock.calls[0][0].data;
      expect(n).toMatchObject({ userId: 'u1', link: '/orders/o1/review' });
      expect(n.metadata).toMatchObject({ kind: 'REVIEW_REQUEST', orderId: 'o1' });

      const convWhere = prisma.whatsAppConversation.findFirst.mock.calls[0][0].where;
      expect(convWhere.traderId).toBeNull();
      expect(convWhere.lastInboundAt).toEqual({ not: null });
      expect(convWhere.OR[0].phone.in).toEqual(['201012345678', '201011111111']);

      const [msg, at] = outbox.enqueue.mock.calls[0];
      expect(msg).toMatchObject({ conversationId: 'c1', kind: 'NOTIFICATION', proactive: true, notificationId: 'n1' });
      expect(msg.body).toContain('https://montralift.com/orders/o1/review');
      expect(at).toBe(NOW);

      expect(mail.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'm@x.com' }));
      expect(prisma.reviewRequest.update).toHaveBeenCalledWith({
        where: { id: 'rr1' },
        data: { channels: { inApp: true, whatsapp: true, email: true } },
      });
    });

    it('sends nothing when another run already claimed it', async () => {
      prisma.reviewRequest.findMany.mockResolvedValue([dueRow()]);
      prisma.reviewRequest.updateMany.mockResolvedValue({ count: 0 });
      expect(await build().sendDue(NOW)).toBe(0);
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(outbox.enqueue).not.toHaveBeenCalled();
      expect(mail.send).not.toHaveBeenCalled();
    });

    it('skips (never sends) when the order was already reviewed', async () => {
      prisma.reviewRequest.findMany.mockResolvedValue([dueRow()]);
      prisma.review.count.mockResolvedValue(1);
      expect(await build().sendDue(NOW)).toBe(0);
      expect(prisma.reviewRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 'rr1', status: 'PENDING' },
        data: { status: 'SKIPPED', channels: { skipped: 'already reviewed' } },
      });
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('skips when the order is no longer delivered', async () => {
      prisma.reviewRequest.findMany.mockResolvedValue([dueRow({ status: 'CANCELLED' })]);
      expect(await build().sendDue(NOW)).toBe(0);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('never cold-messages: no WhatsApp without a chat that wrote to us', async () => {
      prisma.reviewRequest.findMany.mockResolvedValue([dueRow()]);
      prisma.whatsAppConversation.findFirst.mockResolvedValue(null);
      expect(await build().sendDue(NOW)).toBe(1);
      expect(outbox.enqueue).not.toHaveBeenCalled();
      expect(prisma.notification.create).toHaveBeenCalled();
    });

    it('does not touch WhatsApp while the channel is disabled or paused', async () => {
      prisma.reviewRequest.findMany.mockResolvedValue([dueRow()]);
      await build(false).sendDue(NOW);
      expect(prisma.whatsAppConversation.findFirst).not.toHaveBeenCalled();

      waConfig.get.mockResolvedValue({ notificationsEnabled: false });
      await build(true).sendDue(NOW);
      expect(prisma.whatsAppConversation.findFirst).not.toHaveBeenCalled();
      expect(outbox.enqueue).not.toHaveBeenCalled();
    });

    it('a failing channel does not stop the others', async () => {
      prisma.reviewRequest.findMany.mockResolvedValue([dueRow()]);
      prisma.notification.create.mockRejectedValue(new Error('db down'));
      expect(await build().sendDue(NOW)).toBe(1);
      expect(outbox.enqueue).toHaveBeenCalled();
      expect(mail.send).toHaveBeenCalled();
    });
  });
});
