import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PushService } from '../open-market/push.service';
import { MarketFilesService } from '../open-market/market-files.service';
import { readMarketSettings } from '../open-market/market-settings';
import { anonymousLabel, anonymousNumbers, chatOpenFor, requestMode, resolveMarketMode } from '../open-market/managed-market';
import { maskText } from '../open-market/contact-mask';
import { t } from '../i18n/i18n';
import { MarketChatBus } from './market-chat.bus';
import {
  CHAT_PAGE_DEFAULT,
  CHAT_PAGE_MAX,
  MASK_FLAG_WINDOW_DAYS,
  adminMessageView,
  flaggedUsers,
  messageView,
  overRate,
  prepareText,
  previewOf,
  sendRefusal,
  shouldNotify,
  threadSide,
  type SendRefusal,
  type StoredMessage,
  type ThreadSide,
} from './market-chat';

type Viewer = { id: string; role?: string | null };

const REFUSALS: Record<SendRefusal, { status: number; code: string; key: Parameters<typeof t>[1] }> = {
  ADMIN_READ_ONLY: { status: 403, code: 'CHAT_READ_ONLY', key: 'market.managed.chatOff' },
  EMPTY: { status: 400, code: 'CHAT_EMPTY', key: 'market.managed.emptyMessage' },
  TOO_LONG: { status: 400, code: 'CHAT_TOO_LONG', key: 'market.managed.emptyMessage' },
  TOO_MANY_ATTACHMENTS: { status: 400, code: 'CHAT_TOO_MANY_ATTACHMENTS', key: 'market.managed.emptyMessage' },
  CHAT_OFF: { status: 409, code: 'CHAT_OFF', key: 'market.managed.chatOff' },
  NOT_MANAGED: { status: 409, code: 'CHAT_NOT_MANAGED', key: 'market.managed.chatUnavailable' },
  REQUEST_CLOSED: { status: 409, code: 'CHAT_REQUEST_CLOSED', key: 'market.managed.requestClosed' },
};

/**
 * The managed market's chat: threads, messages, unread counts, masking, attempts and notifications.
 * Both transports (REST controller, socket gateway) call the same methods, so a message is checked,
 * masked, stored and announced the same way whichever way it arrived.
 */
@Injectable()
export class MarketChatService {
  private readonly logger = new Logger(MarketChatService.name);
  /** Users with an open socket (set by the gateway): they get the live event instead of a push. */
  online: (userId: string) => boolean = () => false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly push: PushService,
    private readonly files: MarketFilesService,
    private readonly bus: MarketChatBus,
  ) {}

  private async localeOf(userId: string): Promise<string> {
    return (await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }))?.locale ?? 'ar';
  }

  /** The anonymous number of the thread's offer on its request (the customer's «تاجر #N»). */
  private async numberOf(requestId: string, offerId: string | null, traderId: string): Promise<number> {
    const offers = await this.prisma.partOffer.findMany({ where: { requestId }, select: { id: true, traderId: true, createdAt: true } });
    const nums = anonymousNumbers(offers);
    const id = offerId ?? offers.find((o) => o.traderId === traderId)?.id;
    return (id && nums.get(id)) || 0;
  }

  // ---- threads ---------------------------------------------------------------------------------

  /** The thread of (request, trader); created on first use. Idempotent and race-safe. */
  async ensureThread(i: { requestId: string; traderId: string; offerId?: string | null; customerId: string }) {
    const existing = await this.prisma.marketThread.findUnique({ where: { requestId_traderId: { requestId: i.requestId, traderId: i.traderId } } });
    if (existing) return existing;
    const tr = await this.prisma.traderProfile.findUnique({ where: { id: i.traderId }, select: { userId: true } });
    if (!tr) throw new NotFoundException('Trader not found');
    try {
      return await this.prisma.marketThread.create({
        data: { requestId: i.requestId, traderId: i.traderId, offerId: i.offerId ?? null, customerId: i.customerId, traderUserId: tr.userId },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        return this.prisma.marketThread.findUniqueOrThrow({ where: { requestId_traderId: { requestId: i.requestId, traderId: i.traderId } } });
      }
      throw err;
    }
  }

  /** A trader's offer on a MANAGED request: opens the thread and records contact details typed into the offer text. */
  async onManagedOffer(i: { requestId: string; traderId: string; offerId: string; customerId: string; kinds: string[] }) {
    const thread = await this.ensureThread(i);
    if (i.kinds.length) {
      const tr = await this.prisma.traderProfile.findUnique({ where: { id: i.traderId }, select: { userId: true } });
      if (tr) await this.recordAttempt({ userId: tr.userId, role: 'TRADER', source: 'OFFER', threadId: thread.id, requestId: i.requestId, kinds: i.kinds });
    }
    return thread;
  }

  /** The customer opens (or resumes) the chat with the trader behind an offer. */
  async openForCustomer(userId: string, offerId: string) {
    const offer = await this.prisma.partOffer.findUnique({
      where: { id: offerId },
      select: { id: true, requestId: true, traderId: true, hiddenAt: true, status: true, request: { select: { userId: true, mode: true } } },
    });
    if (!offer || offer.request.userId !== userId || offer.hiddenAt) throw new NotFoundException('Offer not found');
    const locale = await this.localeOf(userId);
    if (requestMode(offer.request) !== 'MANAGED') {
      throw new ConflictException({ statusCode: 409, code: 'CHAT_NOT_MANAGED', message: t(locale, 'market.managed.chatUnavailable') });
    }
    if (!chatOpenFor(await readMarketSettings(this.prisma), offer.request)) {
      throw new ConflictException({ statusCode: 409, code: 'CHAT_OFF', message: t(locale, 'market.managed.chatOff') });
    }
    const thread = await this.ensureThread({ requestId: offer.requestId, traderId: offer.traderId, offerId: offer.id, customerId: userId });
    return this.threadMeta(thread.id, { id: userId, role: 'CUSTOMER' });
  }

  /** The thread if `user` is one of its parties (or an admin); a stranger gets 404, never a hint it exists. */
  private async access(threadId: string, user: Viewer) {
    const thread = await this.prisma.marketThread.findUnique({
      where: { id: threadId },
      include: { request: { select: { id: true, mode: true, status: true, title: true, reference: true, lineCount: true } } },
    });
    if (!thread) throw new NotFoundException('Thread not found');
    const side = threadSide(thread, user);
    if (!side) throw new NotFoundException('Thread not found');
    return { thread, side };
  }

  /** Authorises a socket join / REST call; returns what the gateway needs to route events. */
  async authorize(threadId: string, user: Viewer): Promise<{ side: ThreadSide }> {
    const { side } = await this.access(threadId, user);
    return { side };
  }

  /** A thread as the viewer sees it: customer → «تاجر #N», trader → the customer, both → the request headline. */
  async threadMeta(threadId: string, user: Viewer) {
    const { thread, side } = await this.access(threadId, user);
    const settings = await readMarketSettings(this.prisma);
    const locale = await this.localeOf(user.id);
    const no = side === 'TRADER' ? null : await this.numberOf(thread.requestId, thread.offerId, thread.traderId);
    return {
      id: thread.id,
      requestId: thread.requestId,
      side,
      requestTitle: maskText(thread.request.title) ?? '',
      requestReference: thread.request.reference,
      requestStatus: thread.request.status,
      // Customer and admin: the anonymous label. Trader: the other party is just «العميل».
      counterpart: side === 'TRADER' ? (locale === 'en' ? 'Customer' : 'العميل') : anonymousLabel(no ?? 0, locale),
      anonymousNo: no,
      chatOpen: chatOpenFor(settings, thread.request),
      unread: side === 'CUSTOMER' ? thread.customerUnread : side === 'TRADER' ? thread.traderUnread : 0,
      lastMessageAt: thread.lastMessageAt,
      lastMessagePreview: thread.lastMessagePreview,
      createdAt: thread.createdAt,
    };
  }

  /** Inbox: threads where I am the customer or the trader (`side` narrows), newest message first. */
  async list(user: Viewer, q: { side?: 'customer' | 'trader'; page?: number; limit?: number }) {
    const page = Math.max(1, q.page ?? 1);
    const limit = Math.min(50, Math.max(1, q.limit ?? 20));
    const where: Prisma.MarketThreadWhereInput =
      q.side === 'customer' ? { customerId: user.id } : q.side === 'trader' ? { traderUserId: user.id } : { OR: [{ customerId: user.id }, { traderUserId: user.id }] };
    const [rows, total] = await Promise.all([
      this.prisma.marketThread.findMany({
        where,
        orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { request: { select: { id: true, title: true, reference: true, status: true, lineCount: true } } },
      }),
      this.prisma.marketThread.count({ where }),
    ]);
    const locale = await this.localeOf(user.id);
    const numbers = new Map<string, Map<string, number>>();
    for (const rid of new Set(rows.filter((r) => r.customerId === user.id).map((r) => r.requestId))) {
      const offers = await this.prisma.partOffer.findMany({ where: { requestId: rid }, select: { id: true, traderId: true, createdAt: true } });
      const nums = anonymousNumbers(offers);
      numbers.set(rid, new Map(offers.map((o) => [o.traderId, nums.get(o.id) ?? 0])));
    }
    return {
      items: rows.map((r) => {
        const side: ThreadSide = r.customerId === user.id ? 'CUSTOMER' : 'TRADER';
        return {
          id: r.id,
          requestId: r.requestId,
          side,
          requestTitle: maskText(r.request.title) ?? '',
          requestReference: r.request.reference,
          requestStatus: r.request.status,
          counterpart: side === 'TRADER' ? (locale === 'en' ? 'Customer' : 'العميل') : anonymousLabel(numbers.get(r.requestId)?.get(r.traderId) ?? 0, locale),
          unread: side === 'CUSTOMER' ? r.customerUnread : r.traderUnread,
          lastMessageAt: r.lastMessageAt,
          lastMessagePreview: r.lastMessagePreview,
        };
      }),
      total,
      page,
      limit,
    };
  }

  /** Unread messages across my threads, per side (the nav badge). */
  async unread(user: Viewer) {
    const [c, tr] = await Promise.all([
      this.prisma.marketThread.aggregate({ where: { customerId: user.id }, _sum: { customerUnread: true } }),
      this.prisma.marketThread.aggregate({ where: { traderUserId: user.id }, _sum: { traderUnread: true } }),
    ]);
    return { customer: c._sum.customerUnread ?? 0, trader: tr._sum.traderUnread ?? 0 };
  }

  // ---- messages --------------------------------------------------------------------------------

  /** History, newest page first by default order; `before` is a message id (cursor). Items come oldest → newest. */
  async history(threadId: string, user: Viewer, q: { before?: string; limit?: number }) {
    const { side } = await this.access(threadId, user);
    const limit = Math.min(CHAT_PAGE_MAX, Math.max(1, q.limit ?? CHAT_PAGE_DEFAULT));
    let cursorAt: Date | undefined;
    if (q.before) {
      const c = await this.prisma.marketMessage.findFirst({ where: { id: q.before, threadId }, select: { createdAt: true } });
      if (!c) throw new BadRequestException('Unknown cursor');
      cursorAt = c.createdAt;
    }
    const rows = await this.prisma.marketMessage.findMany({
      where: { threadId, ...(cursorAt ? { OR: [{ createdAt: { lt: cursorAt } }, { createdAt: cursorAt, id: { lt: q.before } }] } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const more = rows.length > limit;
    const page = rows.slice(0, limit).reverse() as StoredMessage[];
    return {
      items: page.map((m) => (side === 'ADMIN' ? adminMessageView(m) : messageView(m))),
      hasMore: more,
      nextBefore: more ? page[0]?.id ?? null : null,
    };
  }

  /** Sends a message into a thread: checks, masks, stores, announces. Throws a coded HttpException on refusal. */
  async send(threadId: string, user: Viewer, input: { text?: string; attachments?: string[] }, now = new Date()) {
    const { thread, side } = await this.access(threadId, user);
    const locale = await this.localeOf(user.id);
    const settings = await readMarketSettings(this.prisma);
    const text = input.text ?? '';
    const refusal = sendRefusal({
      side,
      text,
      attachments: input.attachments?.length ?? 0,
      chatEnabled: settings.chatEnabled,
      requestMode: thread.request.mode,
      requestStatus: thread.request.status,
    });
    if (refusal) {
      const r = REFUSALS[refusal];
      throw new HttpException({ statusCode: r.status, code: r.code, message: t(locale, r.key) }, r.status);
    }
    // Per-user rate limit, counted in the database so it holds across API instances.
    const sent = await this.prisma.marketMessage.count({ where: { senderUserId: user.id, createdAt: { gte: new Date(now.getTime() - 60_000) } } });
    if (overRate(sent, settings.chatMessagesPerMinute)) {
      throw new HttpException({ statusCode: 429, code: 'CHAT_RATE_LIMIT', message: t(locale, 'market.managed.rateLimited') }, HttpStatus.TOO_MANY_REQUESTS);
    }
    // Images: the sender's own private uploads (POST /market/files/photo). Anything else is refused.
    const refs = await this.files.resolveOwn(user.id, input.attachments, locale);
    if (refs.some((f) => !f.mime.startsWith('image/'))) {
      throw new BadRequestException({ statusCode: 400, code: 'CHAT_IMAGES_ONLY', message: t(locale, 'market.files.type') });
    }
    const prepared = prepareText(text);
    const role = side === 'CUSTOMER' ? 'CUSTOMER' : 'TRADER';
    const hasImage = refs.length > 0;
    const preview = previewOf(prepared.body, hasImage, t(locale, 'market.chat.image'));

    const recipientUnreadBefore = side === 'CUSTOMER' ? thread.traderUnread : thread.customerUnread;
    const lastBefore = thread.lastMessageAt;
    const { message, updated } = await this.prisma.$transaction(async (tx) => {
      const message = await tx.marketMessage.create({
        data: {
          threadId,
          senderRole: role,
          senderUserId: user.id,
          kind: hasImage && !prepared.body ? 'IMAGE' : 'TEXT',
          body: prepared.body,
          rawBody: prepared.rawBody,
          attachments: hasImage ? (refs.map((f) => ({ url: f.url, mime: f.mime, size: f.size })) as unknown as Prisma.InputJsonValue) : undefined,
          masked: prepared.masked,
          createdAt: now,
        },
      });
      const updated = await tx.marketThread.update({
        where: { id: threadId },
        data: {
          lastMessageAt: now,
          lastMessagePreview: preview.slice(0, 160),
          ...(side === 'CUSTOMER' ? { traderUnread: { increment: 1 }, customerUnread: 0, customerReadAt: now } : { customerUnread: { increment: 1 }, traderUnread: 0, traderReadAt: now }),
        },
      });
      if (prepared.masked) {
        await tx.marketMaskAttempt.create({
          data: { userId: user.id, role, source: 'CHAT', threadId, requestId: thread.requestId, messageId: message.id, kinds: prepared.kinds as unknown as Prisma.InputJsonValue },
        });
      }
      return { message, updated };
    });

    // The masked notice is a system message both sides see; it explains the [محجوب] they just got.
    let notice: StoredMessage | null = null;
    if (prepared.masked) {
      notice = (await this.prisma.marketMessage.create({
        data: { threadId, senderRole: 'SYSTEM', kind: 'SYSTEM', body: t('ar', 'market.managed.maskedNotice'), createdAt: new Date(now.getTime() + 1) },
      })) as StoredMessage;
    }

    const view = messageView(message as StoredMessage);
    const unread = { customer: updated.customerUnread, trader: updated.traderUnread };
    this.bus.publish({ type: 'message', threadId, message: view, customerId: thread.customerId, traderUserId: thread.traderUserId, unread });
    if (notice) this.bus.publish({ type: 'message', threadId, message: messageView(notice), customerId: thread.customerId, traderUserId: thread.traderUserId, unread });

    // Offline recipient: push + in-app notice (at most one per CHAT_NOTIFY_GAP while they have unread messages).
    const recipientId = side === 'CUSTOMER' ? thread.traderUserId : thread.customerId;
    if (!this.online(recipientId) && shouldNotify(recipientUnreadBefore, lastBefore, now)) {
      await this.notifyRecipient(thread, side, preview).catch((err) => this.logger.warn(`chat notice failed: ${(err as Error).message}`));
    }
    return { message: view, masked: prepared.masked, notice: notice ? messageView(notice) : null };
  }

  private async notifyRecipient(
    thread: { id: string; requestId: string; offerId: string | null; traderId: string; customerId: string; traderUserId: string; request: { title: string; lineCount: number } },
    fromSide: ThreadSide,
    preview: string,
  ) {
    const toCustomer = fromSide === 'TRADER';
    const recipientId = toCustomer ? thread.customerId : thread.traderUserId;
    const locale = await this.localeOf(recipientId);
    const headline = maskText(thread.request.title) ?? '';
    const no = toCustomer ? await this.numberOf(thread.requestId, thread.offerId, thread.traderId) : 0;
    const texts = (l: string) => ({
      title: toCustomer ? t(l, 'market.chat.newMessage.title', { label: anonymousLabel(no, l) }) : t(l, 'market.chat.newMessage.titleTrader'),
      body: t(l, 'market.chat.newMessage.body', { title: headline, preview }),
    });
    const link = toCustomer ? `/market/chat/${thread.id}` : `/dashboard/market/chat/${thread.id}`;
    await this.push.sendToUsers([recipientId], (l) => ({ ...texts(l), data: { screen: 'market-chat', id: thread.id, requestId: thread.requestId } }));
    const inApp = texts(locale);
    await this.notifications.create({
      ...(toCustomer ? { userId: recipientId } : { traderId: thread.traderId }),
      // No dedicated type (enum change avoided); `metadata.kind` tells them apart, like OFFER_UPDATED.
      type: 'PART_OFFER_RECEIVED',
      title: inApp.title,
      message: inApp.body,
      link,
      metadata: { partRequestId: thread.requestId, threadId: thread.id, kind: 'CHAT_MESSAGE' },
    });
  }

  async markRead(threadId: string, user: Viewer, now = new Date()) {
    const { thread, side } = await this.access(threadId, user);
    if (side === 'ADMIN') return { unread: 0 };
    const data = side === 'CUSTOMER' ? { customerUnread: 0, customerReadAt: now } : { traderUnread: 0, traderReadAt: now };
    await this.prisma.marketThread.update({ where: { id: threadId }, data });
    this.bus.publish({ type: 'read', threadId, side, customerId: thread.customerId, traderUserId: thread.traderUserId });
    return { unread: 0 };
  }

  // ---- mask attempts ---------------------------------------------------------------------------

  async recordAttempt(i: { userId: string; role: 'CUSTOMER' | 'TRADER'; source: 'CHAT' | 'OFFER'; threadId?: string; requestId?: string; messageId?: string; kinds: string[] }) {
    if (!i.kinds.length) return;
    await this.prisma.marketMaskAttempt.create({
      data: { userId: i.userId, role: i.role, source: i.source, threadId: i.threadId, requestId: i.requestId, messageId: i.messageId, kinds: i.kinds as unknown as Prisma.InputJsonValue },
    });
  }

  // ---- admin (read-only) -----------------------------------------------------------------------

  async adminThreads(q: { requestId?: string; userId?: string; page?: number; limit?: number }) {
    const page = Math.max(1, q.page ?? 1);
    const limit = Math.min(100, Math.max(1, q.limit ?? 30));
    const where: Prisma.MarketThreadWhereInput = {
      ...(q.requestId ? { requestId: q.requestId } : {}),
      ...(q.userId ? { OR: [{ customerId: q.userId }, { traderUserId: q.userId }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.marketThread.findMany({
        where,
        orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          request: { select: { id: true, title: true, reference: true, status: true } },
          trader: { select: { id: true, companyName: true } },
          _count: { select: { messages: true } },
        },
      }),
      this.prisma.marketThread.count({ where }),
    ]);
    const customers = await this.prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.customerId))] } }, select: { id: true, name: true, phone: true } });
    const byId = new Map(customers.map((c) => [c.id, c]));
    const attempts = await this.prisma.marketMaskAttempt.groupBy({ by: ['threadId'], where: { threadId: { in: rows.map((r) => r.id) } }, _count: { _all: true } });
    const attemptsBy = new Map(attempts.map((a) => [a.threadId, a._count._all]));
    return {
      items: rows.map((r) => ({
        id: r.id,
        requestId: r.requestId,
        requestTitle: r.request.title,
        requestReference: r.request.reference,
        requestStatus: r.request.status,
        customer: { id: r.customerId, name: byId.get(r.customerId)?.name ?? null, phone: byId.get(r.customerId)?.phone ?? null },
        trader: { id: r.trader.id, companyName: r.trader.companyName, userId: r.traderUserId },
        messages: r._count.messages,
        maskAttempts: attemptsBy.get(r.id) ?? 0,
        lastMessageAt: r.lastMessageAt,
        lastMessagePreview: r.lastMessagePreview,
      })),
      total,
      page,
      limit,
    };
  }

  /** Users with `market.chat.maskFlagThreshold` or more masked attempts in the last 30 days. */
  async adminFlags(now = new Date()) {
    const settings = await readMarketSettings(this.prisma);
    const since = new Date(now.getTime() - MASK_FLAG_WINDOW_DAYS * 86_400_000);
    const rows = await this.prisma.marketMaskAttempt.groupBy({ by: ['userId', 'role'], where: { createdAt: { gte: since } }, _count: { _all: true }, _max: { createdAt: true } });
    const flagged = flaggedUsers(rows.map((r) => ({ userId: r.userId, role: r.role, count: r._count._all, lastAt: r._max.createdAt })), settings.chatMaskFlagThreshold);
    const users = await this.prisma.user.findMany({
      where: { id: { in: flagged.map((f) => f.userId) } },
      select: { id: true, name: true, phone: true, traderProfile: { select: { companyName: true } } },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return {
      threshold: settings.chatMaskFlagThreshold,
      windowDays: MASK_FLAG_WINDOW_DAYS,
      items: flagged.map((f) => ({
        userId: f.userId,
        role: f.role,
        name: byId.get(f.userId)?.traderProfile?.companyName ?? byId.get(f.userId)?.name ?? null,
        phone: byId.get(f.userId)?.phone ?? null,
        attempts: f.count,
        lastAttemptAt: f.lastAt,
      })),
    };
  }

  async adminAttempts(userId: string) {
    const rows = await this.prisma.marketMaskAttempt.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 100 });
    return { items: rows };
  }

  /** Totals for the admin switch card: chat volume and how many requests are open in each mode. */
  async adminSummary(countryCode?: string) {
    const [threads, messages, attempts, open, managed] = await Promise.all([
      this.prisma.marketThread.count(),
      this.prisma.marketMessage.count({ where: { senderRole: { not: 'SYSTEM' } } }),
      this.prisma.marketMaskAttempt.count(),
      this.prisma.partRequest.count({ where: { status: 'OPEN', mode: 'OPEN', ...(countryCode ? { countryCode } : {}) } }),
      this.prisma.partRequest.count({ where: { status: 'OPEN', mode: 'MANAGED', ...(countryCode ? { countryCode } : {}) } }),
    ]);
    const settings = await readMarketSettings(this.prisma, true);
    return {
      countryCode: countryCode ?? null,
      mode: countryCode ? resolveMarketMode(settings, countryCode) : null,
      chatEnabled: settings.chatEnabled,
      openRequests: { OPEN: open, MANAGED: managed },
      threads,
      messages,
      maskAttempts: attempts,
    };
  }
}
