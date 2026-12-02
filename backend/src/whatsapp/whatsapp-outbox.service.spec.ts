import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { readWhatsAppEnv } from './whatsapp.env';
import { COALESCE_WINDOW_MS, NOTIFICATION_HOLD_MS, PROACTIVE_TTL_MS } from './scheduling';
import { FakeWhatsAppProvider } from './testing/fake-provider';

describe('WhatsAppOutboxService', () => {
  const DAY = at('2026-09-22T12:00:00Z'); // 15:00 Cairo
  const NIGHT = at('2026-09-22T21:00:00Z'); // 00:00 Cairo
  function at(iso: string) {
    return new Date(iso);
  }

  let prisma: ReturnType<typeof createMockPrisma>;
  let provider: FakeWhatsAppProvider;
  let session: { isWorking: jest.Mock };
  let config: { get: jest.Mock };
  let cronLock: { withLock: jest.Mock };
  let service: WhatsAppOutboxService;
  const env = { ...readWhatsAppEnv({}), enabled: true };

  const cfg = {
    id: 'default',
    botEnabled: true,
    notificationsEnabled: true,
    dailyProactiveCap: 150,
    maxPerMinute: 8,
    handoffHours: 12,
  };

  const queued = (over: Record<string, unknown> = {}) => ({
    id: 'm1',
    conversationId: 'c1',
    direction: 'OUT',
    kind: 'AI',
    body: 'أهلاً بيك',
    status: 'QUEUED',
    proactive: false,
    attempts: 0,
    createdAt: DAY,
    sendAfter: DAY,
    conversation: { chatId: '201000000001@c.us' },
    ...over,
  });

  beforeEach(() => {
    prisma = createMockPrisma(['whatsAppMessage', 'whatsAppConversation']);
    provider = new FakeWhatsAppProvider();
    session = { isWorking: jest.fn().mockResolvedValue(true) };
    config = { get: jest.fn().mockResolvedValue(cfg) };
    cronLock = { withLock: jest.fn((_n: string, _t: number, fn: () => Promise<unknown>) => fn()) };
    service = new WhatsAppOutboxService(prisma as any, provider, session as any, config as any, cronLock as any, env);
    service.sleep = jest.fn().mockResolvedValue(undefined);
    service.rand = () => 0;
    prisma.whatsAppMessage.count.mockResolvedValue(0);
    prisma.whatsAppMessage.updateMany.mockResolvedValue({ count: 0 });
    prisma.whatsAppConversation.updateMany.mockResolvedValue({ count: 0 });
    prisma.whatsAppMessage.update.mockImplementation(async ({ data }: any) => ({ ...queued(), ...data }));
  });

  describe('enqueue', () => {
    it('queues a reply for immediate sending and bumps the conversation', async () => {
      prisma.whatsAppMessage.create.mockImplementation(async ({ data }: any) => ({ id: 'new', ...data }));
      const msg = await service.enqueue({ conversationId: 'c1', kind: 'AI', body: 'رد' }, DAY);
      expect(prisma.whatsAppMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          conversationId: 'c1',
          direction: 'OUT',
          kind: 'AI',
          body: 'رد',
          status: 'QUEUED',
          proactive: false,
          sendAfter: DAY,
        }),
      });
      expect(prisma.whatsAppConversation.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { lastMessageAt: DAY },
      });
      expect(msg.id).toBe('new');
    });

    it('holds a fresh proactive notification briefly so a burst can coalesce', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue(null);
      prisma.whatsAppMessage.create.mockImplementation(async ({ data }: any) => ({ id: 'n', ...data }));
      await service.enqueue(
        { conversationId: 'c1', kind: 'NOTIFICATION', body: '🔔 *A*', proactive: true, notificationId: 'nt1' },
        DAY,
      );
      expect(prisma.whatsAppMessage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          proactive: true,
          notificationId: 'nt1',
          sendAfter: new Date(DAY.getTime() + NOTIFICATION_HOLD_MS),
        }),
      });
    });

    it('merges a notification into one still queued for the same chat within 3 minutes', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue({
        id: 'q1',
        body: '🔔 *A*',
        createdAt: new Date(DAY.getTime() - 60_000),
      });
      await service.enqueue({ conversationId: 'c1', kind: 'NOTIFICATION', body: '🔔 *B*', proactive: true }, DAY);
      expect(prisma.whatsAppMessage.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            conversationId: 'c1',
            status: 'QUEUED',
            proactive: true,
            kind: 'NOTIFICATION',
            createdAt: { gte: new Date(DAY.getTime() - COALESCE_WINDOW_MS) },
          }),
        }),
      );
      expect(prisma.whatsAppMessage.update).toHaveBeenCalledWith({
        where: { id: 'q1' },
        data: { body: '🔔 *A*\n\n🔔 *B*' },
      });
      expect(prisma.whatsAppMessage.create).not.toHaveBeenCalled();
    });

    it('never coalesces replies', async () => {
      prisma.whatsAppMessage.create.mockImplementation(async ({ data }: any) => ({ id: 'new', ...data }));
      await service.enqueue({ conversationId: 'c1', kind: 'AGENT', body: 'x' }, DAY);
      expect(prisma.whatsAppMessage.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('tick', () => {
    it('is idle when nothing is due', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue(null);
      expect(await service.tick(DAY)).toBe('idle');
      expect(provider.calls).toEqual([]);
    });

    it('sends a reply with typing (on the last inbound message) → pause → text, then marks it SENT', async () => {
      prisma.whatsAppMessage.findFirst
        .mockResolvedValueOnce(queued())
        .mockResolvedValueOnce({ waMessageId: 'wamid.IN' });
      expect(await service.tick(DAY)).toBe('sent');
      expect(provider.calls.map((c) => c[0])).toEqual(['startTyping', 'sendText', 'stopTyping']);
      expect(provider.calls[1]).toEqual(['sendText', '201000000001@c.us', 'أهلاً بيك']);
      expect(service.sleep).toHaveBeenCalledWith(1500); // 9 chars → clamped to 1.5s, jitter 0
      expect(prisma.whatsAppMessage.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: expect.objectContaining({ status: 'SENT', attempts: 1, error: null, waMessageId: 'wa-1' }),
      });
    });

    it('shows no typing for a proactive notification', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued({ proactive: true, kind: 'NOTIFICATION' }));
      expect(await service.tick(DAY)).toBe('sent');
      expect(provider.calls.map((c) => c[0])).not.toContain('startTyping');
    });

    it('parks free text Meta refuses outside the 24h window instead of retrying', async () => {
      const { OutsideCustomerWindowError } = await import('./providers/whatsapp.provider');
      provider.failSendText = new OutsideCustomerWindowError();
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued({ proactive: true, kind: 'NOTIFICATION' }));
      expect(await service.tick(DAY)).toBe('failed');
      expect(prisma.whatsAppMessage.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: expect.objectContaining({ status: 'FAILED', attempts: 1 }),
      });
    });

    it('keeps messages QUEUED while the session is not WORKING', async () => {
      session.isWorking.mockResolvedValue(false);
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued());
      expect(await service.tick(DAY)).toBe('waiting');
      expect(provider.calls).toEqual([]);
      expect(prisma.whatsAppMessage.update).not.toHaveBeenCalled();
    });

    it('enforces the global gap between two sends', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued());
      expect(await service.tick(DAY)).toBe('sent');
      provider.calls = [];
      expect(await service.tick(new Date(DAY.getTime() + 1000))).toBe('waiting');
      expect(provider.calls).toEqual([]);
      expect(await service.tick(new Date(DAY.getTime() + 8000))).toBe('sent');
    });

    it('waits when the per-minute cap is reached', async () => {
      prisma.whatsAppMessage.count.mockResolvedValue(8);
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued());
      expect(await service.tick(DAY)).toBe('waiting');
      expect(provider.calls).toEqual([]);
    });

    it('defers a proactive notification during quiet hours to 08:00 Cairo', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue(
        queued({ proactive: true, kind: 'NOTIFICATION', createdAt: NIGHT, sendAfter: NIGHT }),
      );
      expect(await service.tick(NIGHT)).toBe('deferred');
      expect(prisma.whatsAppMessage.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: { sendAfter: at('2026-09-23T05:00:00.000Z') },
      });
      expect(provider.calls).toEqual([]);
    });

    it('still sends replies during quiet hours', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued({ createdAt: NIGHT, sendAfter: NIGHT }));
      expect(await service.tick(NIGHT)).toBe('sent');
    });

    it('skips a proactive message older than 24h', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue(
        queued({ proactive: true, kind: 'NOTIFICATION', createdAt: new Date(DAY.getTime() - PROACTIVE_TTL_MS - 1) }),
      );
      expect(await service.tick(DAY)).toBe('skipped');
      expect(prisma.whatsAppMessage.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: expect.objectContaining({ status: 'SKIPPED' }),
      });
    });

    it('holds proactive notifications while notifications are paused', async () => {
      config.get.mockResolvedValue({ ...cfg, notificationsEnabled: false });
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued({ proactive: true, kind: 'NOTIFICATION' }));
      expect(await service.tick(DAY)).toBe('waiting');
      expect(provider.calls).toEqual([]);
    });

    it('retries a failed send with backoff', async () => {
      provider.failSendText = new Error('WAHA down');
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued({ attempts: 0 }));
      expect(await service.tick(DAY)).toBe('failed');
      expect(prisma.whatsAppMessage.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: expect.objectContaining({
          status: 'QUEUED',
          attempts: 1,
          error: 'WAHA down',
          sendAfter: new Date(DAY.getTime() + 30_000),
        }),
      });
    });

    it('marks the message FAILED after the third failed attempt', async () => {
      provider.failSendText = new Error('WAHA down');
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued({ attempts: 2 }));
      expect(await service.tick(DAY)).toBe('failed');
      expect(prisma.whatsAppMessage.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: expect.objectContaining({ status: 'FAILED', attempts: 3, error: 'WAHA down' }),
      });
    });

    it('a typing-indicator failure does not fail the send', async () => {
      provider.failTyping = new Error('nope');
      prisma.whatsAppMessage.findFirst.mockResolvedValue(queued());
      expect(await service.tick(DAY)).toBe('sent');
    });

    it('expires stale proactive messages and reverts lapsed human handoffs in its sweep', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue(null);
      await service.tick(DAY);
      expect(prisma.whatsAppMessage.updateMany).toHaveBeenCalledWith({
        where: { status: 'QUEUED', proactive: true, createdAt: { lt: new Date(DAY.getTime() - PROACTIVE_TTL_MS) } },
        data: { status: 'SKIPPED', error: 'expired: proactive message older than 24h' },
      });
      expect(prisma.whatsAppConversation.updateMany).toHaveBeenCalledWith({
        where: { mode: 'HUMAN', humanUntil: { lt: DAY } },
        data: { mode: 'BOT', humanUntil: null },
      });
    });
  });

  describe('worker', () => {
    it('does nothing while the channel is disabled', async () => {
      const off = new WhatsAppOutboxService(
        prisma as any,
        provider,
        session as any,
        config as any,
        cronLock as any,
        readWhatsAppEnv({}),
      );
      await off.onInterval();
      expect(cronLock.withLock).not.toHaveBeenCalled();
    });

    it('runs one tick under the cron lock when enabled', async () => {
      prisma.whatsAppMessage.findFirst.mockResolvedValue(null);
      await service.onInterval();
      expect(cronLock.withLock).toHaveBeenCalledWith('whatsapp-outbox', expect.any(Number), expect.any(Function));
    });

    it('never throws out of the interval', async () => {
      cronLock.withLock.mockRejectedValue(new Error('redis exploded'));
      await expect(service.onInterval()).resolves.toBeUndefined();
    });
  });
});
