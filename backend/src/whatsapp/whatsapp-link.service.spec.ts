import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { WhatsAppLinkService, LINK_CODE_TTL_MS } from './whatsapp-link.service';
import { readWhatsAppEnv } from './whatsapp.env';

describe('WhatsAppLinkService', () => {
  const NOW = new Date('2026-09-22T12:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let session: { status: jest.Mock; montraNumber: jest.Mock };
  let service: WhatsAppLinkService;
  const env = { ...readWhatsAppEnv({}), enabled: true };

  const working = { status: 'WORKING', me: { id: '201000000000@c.us', phone: '201000000000', pushName: 'Montra' } };

  beforeEach(() => {
    prisma = createMockPrisma(['traderProfile', 'whatsAppConversation']);
    session = {
      status: jest.fn().mockResolvedValue(working),
      montraNumber: jest.fn().mockResolvedValue('201000000000'),
    };
    service = new WhatsAppLinkService(prisma as any, session as any, env);
    prisma.traderProfile.update.mockResolvedValue({});
    prisma.traderProfile.updateMany.mockResolvedValue({ count: 0 });
    prisma.whatsAppConversation.update.mockResolvedValue({});
    prisma.whatsAppConversation.updateMany.mockResolvedValue({ count: 0 });
  });

  describe('createLinkCode', () => {
    it('stores a 6-digit code with a 15-minute expiry and returns a wa.me deep link', async () => {
      const res = await service.createLinkCode('t1', NOW);
      const data = prisma.traderProfile.update.mock.calls[0][0].data;
      expect(prisma.traderProfile.update.mock.calls[0][0].where).toEqual({ id: 't1' });
      expect(data.whatsappLinkCode).toMatch(/^\d{6}$/);
      expect(data.whatsappLinkCodeExpires).toEqual(new Date(NOW.getTime() + LINK_CODE_TTL_MS));
      expect(LINK_CODE_TTL_MS).toBe(15 * 60_000);
      expect(res.code).toBe(`MONTRA-${data.whatsappLinkCode}`);
      expect(res.expiresAt).toEqual(data.whatsappLinkCodeExpires);
      expect(res.waLink).toBe(
        `https://wa.me/201000000000?text=${encodeURIComponent(`تفعيل إشعارات مونترا MONTRA-${data.whatsappLinkCode}`)}`,
      );
    });

    it('retries on a code collision', async () => {
      prisma.traderProfile.update
        .mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 'P2002' }))
        .mockResolvedValueOnce({});
      const res = await service.createLinkCode('t1', NOW);
      expect(prisma.traderProfile.update).toHaveBeenCalledTimes(2);
      expect(res.code).toMatch(/^MONTRA-\d{6}$/);
    });

    it('refuses while WhatsApp is not available', async () => {
      session.montraNumber.mockResolvedValue(null);
      await expect(service.createLinkCode('t1', NOW)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.traderProfile.update).not.toHaveBeenCalled();
    });

    it('refuses while the channel is disabled', async () => {
      const off = new WhatsAppLinkService(prisma as any, session as any, readWhatsAppEnv({}));
      await expect(off.createLinkCode('t1', NOW)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('linkByCode (inbound MONTRA-xxxxxx)', () => {
    const chat = { conversationId: 'c1', chatId: '201111111111@c.us', phone: '201111111111' };

    it('links the chat to the trader whose unexpired code matches', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: 't1', companyName: 'مصانع النور' });
      const res = await service.linkByCode(chat, '482913', NOW);
      expect(prisma.traderProfile.findFirst).toHaveBeenCalledWith({
        where: { whatsappLinkCode: '482913', whatsappLinkCodeExpires: { gt: NOW } },
        select: { id: true, companyName: true },
      });
      expect(prisma.traderProfile.update).toHaveBeenCalledWith({
        where: { id: 't1' },
        data: {
          whatsappChatId: chat.chatId,
          whatsappPhone: chat.phone,
          whatsappNotify: true,
          whatsappLinkedAt: NOW,
          whatsappLinkCode: null,
          whatsappLinkCodeExpires: null,
        },
      });
      expect(prisma.whatsAppConversation.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { traderId: 't1' } });
      expect(res).toEqual({ ok: true, companyName: 'مصانع النور' });
    });

    it('moves the chat away from any trader that had it before', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: 't1', companyName: 'X' });
      await service.linkByCode(chat, '482913', NOW);
      expect(prisma.traderProfile.updateMany).toHaveBeenCalledWith({
        where: { whatsappChatId: chat.chatId, NOT: { id: 't1' } },
        data: { whatsappChatId: null, whatsappPhone: null, whatsappNotify: false, whatsappLinkedAt: null },
      });
    });

    it('rejects an unknown or expired code without touching anything', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue(null);
      expect(await service.linkByCode(chat, '000000', NOW)).toEqual({ ok: false });
      expect(prisma.traderProfile.update).not.toHaveBeenCalled();
    });
  });

  describe('optOut', () => {
    it('turns notifications off for the linked trader', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({ id: 't1' });
      expect(await service.optOut('201111111111@c.us')).toBe(true);
      expect(prisma.traderProfile.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { whatsappNotify: false } });
    });

    it('is a no-op for a chat that is not linked', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      expect(await service.optOut('201111111111@c.us')).toBe(false);
      expect(prisma.traderProfile.update).not.toHaveBeenCalled();
    });
  });

  describe('portal status / toggle / unlink', () => {
    const linked = {
      whatsappChatId: '201111111111@c.us',
      whatsappPhone: '201111111111',
      whatsappNotify: true,
      whatsappLinkedAt: NOW,
    };

    it('reports availability, the Montra number and the link', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(linked);
      expect(await service.getStatus('t1')).toEqual({
        available: true,
        montraNumber: '201000000000',
        linked: true,
        phone: '201111111111',
        notify: true,
        linkedAt: NOW,
      });
    });

    it('is unavailable when the session is not WORKING or the channel is off', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({ ...linked, whatsappChatId: null, whatsappNotify: false });
      session.status.mockResolvedValue({ status: 'SCAN_QR_CODE', me: null });
      expect(await service.getStatus('t1')).toMatchObject({ available: false, montraNumber: null, linked: false });

      const off = new WhatsAppLinkService(prisma as any, session as any, readWhatsAppEnv({}));
      expect(await off.getStatus('t1')).toMatchObject({ available: false });
    });

    it('404s for a missing trader profile', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      await expect(service.getStatus('nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('enabling notifications requires a linked chat', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue({ ...linked, whatsappChatId: null });
      await expect(service.setNotify('t1', true)).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.traderProfile.update).not.toHaveBeenCalled();
    });

    it('toggles notifications for a linked chat', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(linked);
      await service.setNotify('t1', false);
      expect(prisma.traderProfile.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { whatsappNotify: false } });
    });

    it('unlink clears the chat, the notify flag and the conversation owner', async () => {
      prisma.traderProfile.findUnique.mockResolvedValue(linked);
      await service.unlink('t1');
      expect(prisma.traderProfile.update).toHaveBeenCalledWith({
        where: { id: 't1' },
        data: {
          whatsappChatId: null,
          whatsappPhone: null,
          whatsappNotify: false,
          whatsappLinkedAt: null,
          whatsappLinkCode: null,
          whatsappLinkCodeExpires: null,
        },
      });
      expect(prisma.whatsAppConversation.updateMany).toHaveBeenCalledWith({
        where: { traderId: 't1' },
        data: { traderId: null },
      });
    });
  });
});
