import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { WhatsAppNotifierService } from './whatsapp-notifier.service';
import { readWhatsAppEnv } from './whatsapp.env';
import { emitNotificationCreated } from '../notifications/notification-events';

describe('WhatsAppNotifierService', () => {
  const NOW = new Date('2026-09-22T12:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let config: { get: jest.Mock };
  let outbox: { enqueue: jest.Mock };
  let service: WhatsAppNotifierService;
  const env = { ...readWhatsAppEnv({}), enabled: true };

  const n = {
    id: 'n1',
    traderId: 't1',
    type: 'ORDER_CREATED',
    title: 'طلب جديد',
    message: 'عندك طلب #123',
    link: '/dashboard/orders/o1',
  };

  const build = (e = env) => new WhatsAppNotifierService(prisma as any, config as any, outbox as any, e);

  beforeEach(() => {
    prisma = createMockPrisma(['traderProfile', 'whatsAppConversation']);
    config = { get: jest.fn().mockResolvedValue({ notificationsEnabled: true }) };
    outbox = { enqueue: jest.fn().mockResolvedValue({ id: 'm1' }) };
    prisma.traderProfile.findUnique.mockResolvedValue({ whatsappChatId: '201111111111@c.us', whatsappNotify: true });
    prisma.whatsAppConversation.findUnique.mockResolvedValue({ id: 'c1', lastInboundAt: new Date('2026-09-20') });
    service = build();
  });

  it('enqueues a proactive NOTIFICATION for an opted-in, linked trader', async () => {
    expect(await service.handle(n, NOW)).toBe(true);
    expect(outbox.enqueue).toHaveBeenCalledWith(
      {
        conversationId: 'c1',
        kind: 'NOTIFICATION',
        body: '🔔 *طلب جديد*\nعندك طلب #123\nhttps://trader.montralift.com/dashboard/orders/o1',
        proactive: true,
        notificationId: 'n1',
      },
      NOW,
    );
  });

  it('ignores notifications that are not addressed to a trader', async () => {
    expect(await service.handle({ ...n, traderId: null }, NOW)).toBe(false);
    expect(await service.handle({ ...n, traderId: undefined, userId: 'u1' }, NOW)).toBe(false);
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('does nothing while the channel is disabled', async () => {
    expect(await build(readWhatsAppEnv({})).handle(n, NOW)).toBe(false);
    expect(prisma.traderProfile.findUnique).not.toHaveBeenCalled();
  });

  it('does nothing while notifications are paused by the admin', async () => {
    config.get.mockResolvedValue({ notificationsEnabled: false });
    expect(await service.handle(n, NOW)).toBe(false);
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('does nothing when the trader opted out or never linked', async () => {
    prisma.traderProfile.findUnique.mockResolvedValue({ whatsappChatId: '201111111111@c.us', whatsappNotify: false });
    expect(await service.handle(n, NOW)).toBe(false);
    prisma.traderProfile.findUnique.mockResolvedValue({ whatsappChatId: null, whatsappNotify: true });
    expect(await service.handle(n, NOW)).toBe(false);
    prisma.traderProfile.findUnique.mockResolvedValue(null);
    expect(await service.handle(n, NOW)).toBe(false);
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('never cold-messages: requires a conversation the trader started', async () => {
    prisma.whatsAppConversation.findUnique.mockResolvedValue(null);
    expect(await service.handle(n, NOW)).toBe(false);
    prisma.whatsAppConversation.findUnique.mockResolvedValue({ id: 'c1', lastInboundAt: null });
    expect(await service.handle(n, NOW)).toBe(false);
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('is subscribed to created notifications and never throws into the emitter', async () => {
    outbox.enqueue.mockRejectedValue(new Error('db down'));
    service.onModuleInit();
    try {
      expect(() => emitNotificationCreated(n)).not.toThrow();
      await new Promise((r) => setImmediate(r));
      await new Promise((r) => setImmediate(r));
      expect(prisma.traderProfile.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 't1' } }));
    } finally {
      service.onModuleDestroy();
    }
  });

  it('onNotification is synchronous fire-and-forget even when lookups fail', () => {
    prisma.traderProfile.findUnique.mockRejectedValue(new Error('boom'));
    expect(service.onNotification(n)).toBeUndefined();
  });
});
