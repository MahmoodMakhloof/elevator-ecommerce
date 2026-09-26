import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import {
  WhatsAppLinkService,
  LINK_CODE_TTL_MS,
  LINK_MAX_FAILED_ATTEMPTS,
  LINK_ATTEMPT_WINDOW_MS,
} from './whatsapp-link.service';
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
    it('stores an 8-char unambiguous code with a 15-minute expiry and returns a wa.me deep link', async () => {
      const res = await service.createLinkCode('t1', NOW);
      const data = prisma.traderProfile.update.mock.calls[0][0].data;
      expect(prisma.traderProfile.update.mock.calls[0][0].where).toEqual({ id: 't1' });
      expect(data.whatsappLinkCode).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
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
      expect(res.code).toMatch(/^MONTRA-[A-HJKMNP-Z2-9]{8}$/);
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
      const res = await service.linkByCode(chat, 'K7QX4MPA', NOW);
      expect(prisma.traderProfile.findFirst).toHaveBeenCalledWith({
        where: { whatsappLinkCode: 'K7QX4MPA', whatsappLinkCodeExpires: { gt: NOW } },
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
      await service.linkByCode(chat, 'K7QX4MPA', NOW);
      expect(prisma.traderProfile.updateMany).toHaveBeenCalledWith({
        where: { whatsappChatId: chat.chatId, NOT: { id: 't1' } },
        data: { whatsappChatId: null, whatsappPhone: null, whatsappNotify: false, whatsappLinkedAt: null },
      });
    });

    it('rejects an unknown or expired code without touching anything', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue(null);
      expect(await service.linkByCode(chat, 'ZZZZZZZZ', NOW)).toEqual({ ok: false });
      expect(prisma.traderProfile.update).not.toHaveBeenCalled();
    });

    describe('failed-attempt lockout', () => {
      const later = (ms: number) => new Date(NOW.getTime() + ms);

      it('locks a phone out after 5 wrong codes, even for the right code, without querying the DB', async () => {
        prisma.traderProfile.findFirst.mockResolvedValue(null);
        for (let i = 0; i < LINK_MAX_FAILED_ATTEMPTS; i++) {
          expect(await service.linkByCode(chat, 'ZZZZZZZZ', later(i * 1000))).toEqual({ ok: false });
        }
        prisma.traderProfile.findFirst.mockClear();
        prisma.traderProfile.findFirst.mockResolvedValue({ id: 't1', companyName: 'X' });
        expect(await service.linkByCode(chat, 'K7QX4MPA', later(10_000))).toEqual({ ok: false, locked: true });
        expect(prisma.traderProfile.findFirst).not.toHaveBeenCalled();
        expect(prisma.traderProfile.update).not.toHaveBeenCalled();
      });

      it('counts attempts per phone, across chat ids for the same phone', async () => {
        prisma.traderProfile.findFirst.mockResolvedValue(null);
        for (let i = 0; i < LINK_MAX_FAILED_ATTEMPTS; i++) {
          await service.linkByCode({ ...chat, chatId: `x${i}@lid` }, 'ZZZZZZZZ', NOW);
        }
        expect(await service.linkByCode(chat, 'ZZZZZZZZ', NOW)).toEqual({ ok: false, locked: true });
        // a different phone is unaffected
        expect(await service.linkByCode({ ...chat, chatId: '202@c.us', phone: '202' }, 'ZZZZZZZZ', NOW)).toEqual({ ok: false });
      });

      it('falls back to the chat id when the phone is unknown', async () => {
        prisma.traderProfile.findFirst.mockResolvedValue(null);
        const anon = { conversationId: 'c9', chatId: '99@lid', phone: null };
        for (let i = 0; i < LINK_MAX_FAILED_ATTEMPTS; i++) await service.linkByCode(anon, 'ZZZZZZZZ', NOW);
        expect(await service.linkByCode(anon, 'ZZZZZZZZ', NOW)).toEqual({ ok: false, locked: true });
      });

      it('lifts the lock once the 15-minute window has passed', async () => {
        prisma.traderProfile.findFirst.mockResolvedValue(null);
        for (let i = 0; i < LINK_MAX_FAILED_ATTEMPTS; i++) await service.linkByCode(chat, 'ZZZZZZZZ', NOW);
        prisma.traderProfile.findFirst.mockResolvedValue({ id: 't1', companyName: 'X' });
        expect(await service.linkByCode(chat, 'K7QX4MPA', later(LINK_ATTEMPT_WINDOW_MS + 1))).toEqual({ ok: true, companyName: 'X' });
      });

      it('a successful link clears earlier failures', async () => {
        prisma.traderProfile.findFirst.mockResolvedValue(null);
        for (let i = 0; i < LINK_MAX_FAILED_ATTEMPTS - 1; i++) await service.linkByCode(chat, 'ZZZZZZZZ', NOW);
        prisma.traderProfile.findFirst.mockResolvedValueOnce({ id: 't1', companyName: 'X' });
        await service.linkByCode(chat, 'K7QX4MPA', NOW);
        expect(await service.linkByCode(chat, 'ZZZZZZZZ', NOW)).toEqual({ ok: false });
      });

      it('uses 5 attempts per 15 minutes', () => {
        expect(LINK_MAX_FAILED_ATTEMPTS).toBe(5);
        expect(LINK_ATTEMPT_WINDOW_MS).toBe(15 * 60_000);
      });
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
