import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { readWhatsAppEnv } from './whatsapp.env';
import { ORDER_NOTICE_LOOKBACK_MS, WhatsAppOrderNotifierService } from './whatsapp-order-notifier.service';

describe('WhatsAppOrderNotifierService', () => {
  const NOW = new Date('2026-09-30T12:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let config: { get: jest.Mock };
  let outbox: { enqueue: jest.Mock };
  let service: WhatsAppOrderNotifierService;
  const env = { ...readWhatsAppEnv({}), enabled: true };
  const cronLock = { withLock: jest.fn((_n: string, _t: number, fn: () => Promise<unknown>) => fn()) };

  const order = (o: Record<string, unknown> = {}) => ({
    id: 'o1',
    orderNumber: 'ORD-1',
    status: 'SHIPPED',
    paymentStatus: 'PAID',
    paymentMethod: 'BANK_TRANSFER',
    depositStatus: 'CONFIRMED',
    depositPercent: 1,
    depositAmount: 100,
    paymentReceiptRejectedReason: null,
    total: 100,
    updatedAt: new Date(NOW.getTime() - 60_000),
    user: { whatsappChatId: '201@c.us', whatsappLinkedAt: new Date(NOW.getTime() - 3_600_000) },
    ...o,
  });

  beforeEach(() => {
    prisma = createMockPrisma(['order', 'whatsAppConversation', 'whatsAppOrderNotice']);
    config = { get: jest.fn().mockResolvedValue({ notificationsEnabled: true }) };
    outbox = { enqueue: jest.fn().mockResolvedValue({ id: 'm1' }) };
    service = new WhatsAppOrderNotifierService(prisma as any, config as any, outbox as any, cronLock as any, env);
    prisma.whatsAppConversation.findUnique.mockResolvedValue({ id: 'c1', lastInboundAt: NOW });
    prisma.whatsAppOrderNotice.create.mockResolvedValue({});
  });

  it('scans recent orders of opted-in, linked, active customers only', async () => {
    prisma.order.findMany.mockResolvedValue([]);
    await service.scan(NOW);
    expect(prisma.order.findMany.mock.calls[0][0].where).toEqual({
      updatedAt: { gte: new Date(NOW.getTime() - ORDER_NOTICE_LOOKBACK_MS) },
      user: { whatsappNotify: true, whatsappChatId: { not: null }, isActive: true },
    });
  });

  it('queues one proactive message per new milestone', async () => {
    prisma.order.findMany.mockResolvedValue([order()]);
    expect(await service.scan(NOW)).toBe(1);
    expect(prisma.whatsAppOrderNotice.create).toHaveBeenCalledWith({ data: { orderId: 'o1', event: 'SHIPPED' } });
    const [input] = outbox.enqueue.mock.calls[0];
    expect(input).toMatchObject({ conversationId: 'c1', kind: 'NOTIFICATION', proactive: true });
    expect(input.body).toContain('ORD-1');
  });

  it('is idempotent: an already-announced milestone is skipped', async () => {
    prisma.order.findMany.mockResolvedValue([order()]);
    prisma.whatsAppOrderNotice.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 'P2002' }));
    expect(await service.scan(NOW)).toBe(0);
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('stays quiet for unpaid orders, pre-link changes and chats that never wrote', async () => {
    prisma.order.findMany.mockResolvedValue([
      order({ status: 'PENDING', paymentStatus: 'PENDING', depositStatus: 'PENDING' }),
      order({ id: 'o2', updatedAt: new Date(NOW.getTime() - 7_200_000) }),
    ]);
    expect(await service.scan(NOW)).toBe(0);

    prisma.order.findMany.mockResolvedValue([order()]);
    prisma.whatsAppConversation.findUnique.mockResolvedValue({ id: 'c1', lastInboundAt: null });
    expect(await service.scan(NOW)).toBe(0);
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('does nothing when the channel or notifications are off', async () => {
    config.get.mockResolvedValue({ notificationsEnabled: false });
    expect(await service.scan(NOW)).toBe(0);
    const off = new WhatsAppOrderNotifierService(prisma as any, config as any, outbox as any, cronLock as any, readWhatsAppEnv({}));
    expect(await off.scan(NOW)).toBe(0);
    await off.onInterval();
    expect(prisma.order.findMany).not.toHaveBeenCalled();
  });
});
