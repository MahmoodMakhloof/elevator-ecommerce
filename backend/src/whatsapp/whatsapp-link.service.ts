import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsAppSessionService } from './whatsapp-session.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { formatLinkCode } from './commands';
import { WA_TEXT } from './texts';

export const LINK_CODE_TTL_MS = 15 * 60_000;
const MAX_CODE_ATTEMPTS = 5;

export interface TraderWhatsAppStatus {
  available: boolean;
  montraNumber: string | null;
  linked: boolean;
  phone: string | null;
  notify: boolean;
  linkedAt: Date | null;
}

export interface LinkCodeResult {
  code: string;
  expiresAt: Date;
  waLink: string;
}

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

/**
 * Trader opt-in: the portal issues a short-lived code, the trader sends it to
 * the Montra number from their own phone, and that inbound message links the
 * chat. Montra therefore only ever notifies a chat that messaged it first.
 */
@Injectable()
export class WhatsAppLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly session: WhatsAppSessionService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  async getStatus(traderId: string): Promise<TraderWhatsAppStatus> {
    const t = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { whatsappChatId: true, whatsappPhone: true, whatsappNotify: true, whatsappLinkedAt: true },
    });
    if (!t) throw new NotFoundException('Trader profile not found');
    const s = this.env.enabled ? await this.session.status() : null;
    const available = s?.status === 'WORKING';
    const linked = !!t.whatsappChatId;
    return {
      available,
      montraNumber: available ? s?.me?.phone ?? null : null,
      linked,
      phone: linked ? t.whatsappPhone ?? null : null,
      notify: linked && !!t.whatsappNotify,
      linkedAt: linked ? t.whatsappLinkedAt ?? null : null,
    };
  }

  async createLinkCode(traderId: string, now: Date = new Date()): Promise<LinkCodeResult> {
    const number = this.env.enabled ? await this.session.montraNumber() : null;
    if (!number) throw new ConflictException('WhatsApp is not available right now');

    const expiresAt = new Date(now.getTime() + LINK_CODE_TTL_MS);
    for (let attempt = 1; ; attempt++) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      try {
        await this.prisma.traderProfile.update({
          where: { id: traderId },
          data: { whatsappLinkCode: code, whatsappLinkCodeExpires: expiresAt },
        });
      } catch (err) {
        if (isUniqueViolation(err) && attempt < MAX_CODE_ATTEMPTS) continue;
        throw err;
      }
      const display = formatLinkCode(code);
      return {
        code: display,
        expiresAt,
        waLink: `https://wa.me/${number}?text=${encodeURIComponent(WA_TEXT.linkPrefill(display))}`,
      };
    }
  }

  async setNotify(traderId: string, notify: boolean): Promise<TraderWhatsAppStatus> {
    const t = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { whatsappChatId: true },
    });
    if (!t) throw new NotFoundException('Trader profile not found');
    if (notify && !t.whatsappChatId) {
      throw new BadRequestException('Link WhatsApp first to enable notifications');
    }
    await this.prisma.traderProfile.update({ where: { id: traderId }, data: { whatsappNotify: notify } });
    return this.getStatus(traderId);
  }

  async unlink(traderId: string): Promise<TraderWhatsAppStatus> {
    const t = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { id: true } });
    if (!t) throw new NotFoundException('Trader profile not found');
    await this.prisma.traderProfile.update({
      where: { id: traderId },
      data: {
        whatsappChatId: null,
        whatsappPhone: null,
        whatsappNotify: false,
        whatsappLinkedAt: null,
        whatsappLinkCode: null,
        whatsappLinkCodeExpires: null,
      },
    });
    await this.prisma.whatsAppConversation.updateMany({ where: { traderId }, data: { traderId: null } });
    return this.getStatus(traderId);
  }

  /** Inbound `MONTRA-xxxxxx`: link that chat to the code's owner. */
  async linkByCode(
    chat: { conversationId: string; chatId: string; phone: string | null },
    code: string,
    now: Date = new Date(),
  ): Promise<{ ok: true; companyName: string } | { ok: false }> {
    const trader = await this.prisma.traderProfile.findFirst({
      where: { whatsappLinkCode: code, whatsappLinkCodeExpires: { gt: now } },
      select: { id: true, companyName: true },
    });
    if (!trader) return { ok: false };

    await this.prisma.$transaction([
      // A chat belongs to one trader: take it from whoever had it.
      this.prisma.traderProfile.updateMany({
        where: { whatsappChatId: chat.chatId, NOT: { id: trader.id } },
        data: { whatsappChatId: null, whatsappPhone: null, whatsappNotify: false, whatsappLinkedAt: null },
      }),
      this.prisma.traderProfile.update({
        where: { id: trader.id },
        data: {
          whatsappChatId: chat.chatId,
          whatsappPhone: chat.phone,
          whatsappNotify: true,
          whatsappLinkedAt: now,
          whatsappLinkCode: null,
          whatsappLinkCodeExpires: null,
        },
      }),
      this.prisma.whatsAppConversation.updateMany({
        where: { traderId: trader.id, NOT: { id: chat.conversationId } },
        data: { traderId: null },
      }),
      this.prisma.whatsAppConversation.update({
        where: { id: chat.conversationId },
        data: { traderId: trader.id },
      }),
    ]);
    return { ok: true, companyName: trader.companyName };
  }

  /** `إيقاف` / `stop` from a linked chat. Returns false if the chat is not linked. */
  async optOut(chatId: string): Promise<boolean> {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { whatsappChatId: chatId },
      select: { id: true },
    });
    if (!trader) return false;
    await this.prisma.traderProfile.update({ where: { id: trader.id }, data: { whatsappNotify: false } });
    return true;
  }
}
