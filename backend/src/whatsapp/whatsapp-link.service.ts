import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsAppSessionService } from './whatsapp-session.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { formatLinkCode, generateLinkCode } from './commands';
import { WA_TEXT } from './texts';
import { orderMilestone } from './order-status';

export const LINK_CODE_TTL_MS = 15 * 60_000;
/** Retries on a unique-code collision when issuing a code. */
const MAX_CODE_ATTEMPTS = 5;
/** Wrong codes a single phone may send per window before it is locked out. */
export const LINK_MAX_FAILED_ATTEMPTS = 5;
export const LINK_ATTEMPT_WINDOW_MS = 15 * 60_000;
/** Bound on tracked senders so a flood of numbers cannot grow memory forever. */
const MAX_TRACKED_SENDERS = 10_000;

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
  /**
   * Failed link attempts per sender (phone, else chat id), in memory. The
   * code space already makes guessing hopeless; this caps it outright. A
   * restart resets the counters, which is acceptable for a single instance.
   */
  private readonly failures = new Map<string, { count: number; windowStart: number }>();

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
      const code = generateLinkCode();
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

  private senderKey(chat: { chatId: string; phone: string | null }): string {
    return chat.phone ? `p:${chat.phone}` : `c:${chat.chatId}`;
  }

  private isLocked(key: string, now: number): boolean {
    const f = this.failures.get(key);
    if (!f) return false;
    if (now - f.windowStart >= LINK_ATTEMPT_WINDOW_MS) {
      this.failures.delete(key);
      return false;
    }
    return f.count >= LINK_MAX_FAILED_ATTEMPTS;
  }

  private recordFailure(key: string, now: number): void {
    const f = this.failures.get(key);
    if (f && now - f.windowStart < LINK_ATTEMPT_WINDOW_MS) {
      f.count += 1;
      return;
    }
    if (this.failures.size >= MAX_TRACKED_SENDERS) {
      for (const [k, v] of this.failures) {
        if (now - v.windowStart >= LINK_ATTEMPT_WINDOW_MS) this.failures.delete(k);
      }
      // Still full of live entries: drop the oldest rather than grow unbounded.
      if (this.failures.size >= MAX_TRACKED_SENDERS) {
        const oldest = this.failures.keys().next().value;
        if (oldest !== undefined) this.failures.delete(oldest);
      }
    }
    this.failures.set(key, { count: 1, windowStart: now });
  }

  /**
   * Inbound `MONTRA-XXXXXXXX`: link that chat to the code's owner. After
   * LINK_MAX_FAILED_ATTEMPTS wrong codes in LINK_ATTEMPT_WINDOW_MS the sender
   * is locked out — even a correct code is refused until the window passes.
   */
  async linkByCode(
    chat: { conversationId: string; chatId: string; phone: string | null },
    code: string,
    now: Date = new Date(),
  ): Promise<{ ok: true; companyName: string } | { ok: true; customerName: string } | { ok: false; locked?: true }> {
    const key = this.senderKey(chat);
    const t = now.getTime();
    if (this.isLocked(key, t)) return { ok: false, locked: true };

    const trader = await this.prisma.traderProfile.findFirst({
      where: { whatsappLinkCode: code, whatsappLinkCodeExpires: { gt: now } },
      select: { id: true, companyName: true },
    });
    if (!trader) {
      const customer = await this.linkCustomerByCode(chat, code, now);
      if (customer) {
        this.failures.delete(key);
        return { ok: true, customerName: customer.name };
      }
      this.recordFailure(key, t);
      return { ok: false };
    }
    this.failures.delete(key);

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

  // ───────────────────────── customers (storefront accounts) ─────────────────────────
  //
  // Same opt-in as traders: the storefront issues a short-lived code, the
  // customer sends it from their own phone, and only then may that chat read
  // their orders or receive order updates. A phone number alone never unlocks
  // anything (numbers on accounts are unverified).

  async getCustomerStatus(userId: string): Promise<TraderWhatsAppStatus> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { whatsappChatId: true, whatsappPhone: true, whatsappNotify: true, whatsappLinkedAt: true },
    });
    if (!u) throw new NotFoundException('User not found');
    const s = this.env.enabled ? await this.session.status() : null;
    const available = s?.status === 'WORKING';
    const linked = !!u.whatsappChatId;
    return {
      available,
      montraNumber: available ? s?.me?.phone ?? null : null,
      linked,
      phone: linked ? u.whatsappPhone ?? null : null,
      notify: linked && !!u.whatsappNotify,
      linkedAt: linked ? u.whatsappLinkedAt ?? null : null,
    };
  }

  async createCustomerLinkCode(userId: string, now: Date = new Date()): Promise<LinkCodeResult> {
    const number = this.env.enabled ? await this.session.montraNumber() : null;
    if (!number) throw new ConflictException('WhatsApp is not available right now');

    const expiresAt = new Date(now.getTime() + LINK_CODE_TTL_MS);
    for (let attempt = 1; ; attempt++) {
      const code = generateLinkCode();
      try {
        await this.prisma.user.update({
          where: { id: userId },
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
        waLink: `https://wa.me/${number}?text=${encodeURIComponent(WA_TEXT.customerLinkPrefill(display))}`,
      };
    }
  }

  async setCustomerNotify(userId: string, notify: boolean): Promise<TraderWhatsAppStatus> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { whatsappChatId: true } });
    if (!u) throw new NotFoundException('User not found');
    if (notify && !u.whatsappChatId) throw new BadRequestException('Link WhatsApp first to enable notifications');
    await this.prisma.user.update({ where: { id: userId }, data: { whatsappNotify: notify } });
    return this.getCustomerStatus(userId);
  }

  async unlinkCustomer(userId: string): Promise<TraderWhatsAppStatus> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!u) throw new NotFoundException('User not found');
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        whatsappChatId: null,
        whatsappPhone: null,
        whatsappNotify: false,
        whatsappLinkedAt: null,
        whatsappLinkCode: null,
        whatsappLinkCodeExpires: null,
      },
    });
    return this.getCustomerStatus(userId);
  }

  /** The active customer account this chat is linked to, or null. */
  async customerForChat(chatId: string): Promise<{ id: string; name: string } | null> {
    const u = await this.prisma.user.findUnique({
      where: { whatsappChatId: chatId },
      select: { id: true, name: true, isActive: true, anonymizedAt: true },
    });
    if (!u || !u.isActive || u.anonymizedAt) return null;
    return { id: u.id, name: u.name };
  }

  private async linkCustomerByCode(
    chat: { conversationId: string; chatId: string; phone: string | null },
    code: string,
    now: Date,
  ): Promise<{ id: string; name: string } | null> {
    const user = await this.prisma.user.findFirst({
      where: { whatsappLinkCode: code, whatsappLinkCodeExpires: { gt: now }, isActive: true },
      select: { id: true, name: true },
    });
    if (!user) return null;
    await this.prisma.$transaction([
      // A chat belongs to one customer account: take it from whoever had it.
      this.prisma.user.updateMany({
        where: { whatsappChatId: chat.chatId, NOT: { id: user.id } },
        data: { whatsappChatId: null, whatsappPhone: null, whatsappNotify: false, whatsappLinkedAt: null },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          whatsappChatId: chat.chatId,
          whatsappPhone: chat.phone,
          whatsappNotify: true,
          whatsappLinkedAt: now,
          whatsappLinkCode: null,
          whatsappLinkCodeExpires: null,
        },
      }),
    ]);
    // Milestones reached before linking are history, not news: mark them sent.
    const orders = await this.prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, status: true, paymentStatus: true, depositStatus: true },
    });
    const seen = orders
      .map((o) => ({ orderId: o.id, event: orderMilestone(o) }))
      .filter((n): n is { orderId: string; event: NonNullable<ReturnType<typeof orderMilestone>> } => !!n.event);
    if (seen.length) await this.prisma.whatsAppOrderNotice.createMany({ data: seen, skipDuplicates: true });
    return user;
  }

  /** `إيقاف` / `stop` from a chat linked to a customer. Returns false if none is. */
  async optOutCustomer(chatId: string): Promise<boolean> {
    const res = await this.prisma.user.updateMany({
      where: { whatsappChatId: chatId, whatsappNotify: true },
      data: { whatsappNotify: false },
    });
    if (res.count > 0) return true;
    return !!(await this.prisma.user.findUnique({ where: { whatsappChatId: chatId }, select: { id: true } }));
  }
}
