import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsAppSessionService } from './whatsapp-session.service';
import { WhatsAppConfigPatch, WhatsAppConfigService } from './whatsapp-config.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { WhatsAppInboxService } from './whatsapp-inbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { startOfCairoDay } from './scheduling';
import { StorageService } from '../storage/storage.service';
import { WA_MEDIA_FILE, verifyWaMediaLink, waMediaKey, waMediaUrl } from './wa-media';

const SUMMARY_INCLUDE = {
  trader: { select: { id: true, companyName: true } },
  messages: {
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    select: { body: true, direction: true, kind: true, createdAt: true },
  },
};

const MESSAGE_SELECT = {
  id: true,
  direction: true,
  kind: true,
  body: true,
  status: true,
  createdAt: true,
  sentAt: true,
  error: true,
  mediaFile: true,
  mediaKind: true,
  mediaMime: true,
};

/** A message as the inbox shows it: the stored file name never leaves; a short-lived signed link does. */
export function toThreadMessage<T extends { id: string; mediaFile?: string | null; mediaKind?: string | null; mediaMime?: string | null }>(
  m: T,
  now = Date.now(),
): Omit<T, 'mediaFile' | 'mediaKind' | 'mediaMime'> & { media: { kind: 'IMAGE' | 'VOICE'; mime: string; url: string } | null } {
  const { mediaFile, mediaKind, mediaMime, ...rest } = m;
  const media =
    mediaFile && (mediaKind === 'IMAGE' || mediaKind === 'VOICE')
      ? { kind: mediaKind as 'IMAGE' | 'VOICE', mime: mediaMime ?? '', url: waMediaUrl(m.id, now) }
      : null;
  return { ...rest, media };
}

type ConversationWithSummary = Prisma.WhatsAppConversationGetPayload<{ include: typeof SUMMARY_INCLUDE }>;

export function toConversationSummary(c: ConversationWithSummary) {
  const last = c.messages?.[0] ?? null;
  return {
    id: c.id,
    chatId: c.chatId,
    phone: c.phone,
    displayName: c.displayName,
    trader: c.trader ? { id: c.trader.id, companyName: c.trader.companyName } : null,
    mode: c.mode,
    humanUntil: c.humanUntil,
    unread: c.unread,
    lastMessageAt: c.lastMessageAt,
    lastMessage: last
      ? { body: last.body, direction: last.direction, kind: last.kind, createdAt: last.createdAt }
      : null,
  };
}

/** Admin panel operations: connection, kill switches, inbox. */
@Injectable()
export class WhatsAppAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly session: WhatsAppSessionService,
    private readonly config: WhatsAppConfigService,
    private readonly outbox: WhatsAppOutboxService,
    private readonly inbox: WhatsAppInboxService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
    @Optional() private readonly storage?: StorageService,
  ) {}

  async stats(now: Date = new Date()) {
    const today = startOfCairoDay(now);
    const [sentToday, proactiveToday, queued, failed24h] = await Promise.all([
      this.prisma.whatsAppMessage.count({ where: { status: 'SENT', sentAt: { gte: today } } }),
      this.prisma.whatsAppMessage.count({ where: { status: 'SENT', proactive: true, sentAt: { gte: today } } }),
      this.prisma.whatsAppMessage.count({ where: { status: 'QUEUED' } }),
      this.prisma.whatsAppMessage.count({
        where: { status: 'FAILED', createdAt: { gte: new Date(now.getTime() - 86_400_000) } },
      }),
    ]);
    return { sentToday, proactiveToday, queued, failed24h };
  }

  async status(force = false) {
    const [session, config, stats] = await Promise.all([
      this.env.enabled ? this.session.status(force) : Promise.resolve({ status: 'UNKNOWN' as const, me: null }),
      this.config.get(),
      this.stats(),
    ]);
    return { enabled: this.env.enabled, session, config, stats };
  }

  async connect() {
    await this.session.connect();
    return this.status(true);
  }

  qr() {
    return this.session.qr();
  }

  async logout() {
    await this.session.logout();
    return this.status(true);
  }

  updateConfig(patch: WhatsAppConfigPatch) {
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as WhatsAppConfigPatch;
    return this.config.update(clean);
  }

  async listConversations(q: { search?: string; mode?: 'BOT' | 'HUMAN'; page?: number; limit?: number }) {
    const page = Math.max(1, q.page ?? 1);
    const limit = Math.min(100, Math.max(1, q.limit ?? 30));
    const where: Prisma.WhatsAppConversationWhereInput = {
      ...(q.mode ? { mode: q.mode } : {}),
      ...(q.search
        ? {
            OR: [
              { displayName: { contains: q.search } },
              { phone: { contains: q.search } },
              { chatId: { contains: q.search } },
              { trader: { companyName: { contains: q.search } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.whatsAppConversation.findMany({
        where,
        include: SUMMARY_INCLUDE,
        orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.whatsAppConversation.count({ where }),
    ]);
    return { items: rows.map(toConversationSummary), total, page, limit };
  }

  private async requireConversation(id: string) {
    const conv = await this.prisma.whatsAppConversation.findUnique({ where: { id }, include: SUMMARY_INCLUDE });
    if (!conv) throw new NotFoundException('Conversation not found');
    return conv;
  }

  /** Newest `limit` messages (older than `before`), returned oldest first. Marks the thread read. */
  async thread(id: string, q: { before?: string; limit?: number }) {
    const conv = await this.requireConversation(id);
    const limit = Math.min(100, Math.max(1, q.limit ?? 50));
    const messages = await this.prisma.whatsAppMessage.findMany({
      where: { conversationId: id, ...(q.before ? { createdAt: { lt: new Date(q.before) } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: MESSAGE_SELECT,
    });
    if (conv.unread > 0) {
      await this.prisma.whatsAppConversation.update({ where: { id }, data: { unread: 0 } });
    }
    return { conversation: { ...toConversationSummary(conv), unread: 0 }, messages: messages.reverse().map((m) => toThreadMessage(m)) };
  }

  async reply(id: string, text: string, adminUserId: string | undefined, now: Date = new Date()) {
    if (!this.env.enabled) throw new ServiceUnavailableException('WhatsApp channel is disabled');
    const conv = await this.requireConversation(id);
    // Conversations only exist because someone wrote to us; guard anyway.
    if (!conv.lastInboundAt) throw new BadRequestException('This chat has never messaged Montra');
    await this.prisma.whatsAppConversation.update({
      where: { id },
      data: { mode: 'HUMAN', humanUntil: await this.inbox.humanUntil(now) },
    });
    const msg = await this.outbox.enqueue(
      { conversationId: id, kind: 'AGENT', body: text, sentByUserId: adminUserId ?? null },
      now,
    );
    return {
      id: msg.id,
      direction: msg.direction,
      kind: msg.kind,
      body: msg.body,
      status: msg.status,
      createdAt: msg.createdAt,
      sentAt: msg.sentAt,
      error: msg.error,
    };
  }

  async setMode(id: string, mode: 'BOT' | 'HUMAN', now: Date = new Date()) {
    await this.requireConversation(id);
    await this.prisma.whatsAppConversation.update({
      where: { id },
      data: mode === 'HUMAN' ? { mode, humanUntil: await this.inbox.humanUntil(now) } : { mode, humanUntil: null },
    });
    return toConversationSummary(await this.requireConversation(id));
  }

  /** A kept photo / voice note from a signed link (issued with the thread; admins only ever get one). */
  async openMedia(messageId: string, exp: string, sig: string) {
    if (!verifyWaMediaLink(messageId, exp, sig)) throw new NotFoundException('Link expired');
    const m = await this.prisma.whatsAppMessage.findUnique({
      where: { id: messageId },
      select: { mediaFile: true, mediaMime: true, mediaKind: true },
    });
    if (!m?.mediaFile || !WA_MEDIA_FILE.test(m.mediaFile) || !this.storage) throw new NotFoundException('File not found');
    const mime = m.mediaMime || 'application/octet-stream';
    const file = await this.storage.privateFile(waMediaKey(m.mediaFile), mime);
    if (file.kind === 'local' && !(await this.storage.exists(waMediaKey(m.mediaFile), 'private'))) throw new NotFoundException('File not found');
    return { file, mime, name: m.mediaKind === 'VOICE' ? 'voice' : 'photo' };
  }
}
