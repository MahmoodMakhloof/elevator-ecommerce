import { Inject, Injectable, Logger, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { WhatsAppProvider } from './providers/whatsapp.provider';
import { WhatsAppSessionService } from './whatsapp-session.service';
import { WhatsAppConfigService } from './whatsapp-config.service';
import { WhatsAppLinkService } from './whatsapp-link.service';
import { WhatsAppBotService } from './whatsapp-bot.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { WhatsAppInboxService } from './whatsapp-inbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { extractLinkCode, isHandoffRequest, isOptOut, isSupportedChat } from './commands';
import { ADMIN_TEXT, WA_TEXT } from './texts';
import { detectImageMime } from '../chat/upload/image-magic';
import type { ChatImage } from './whatsapp-bot.service';
import { StorageService } from '../storage/storage.service';
import { detectWaMedia, newWaMediaFile, waMediaKey } from './wa-media';

export type InboundOutcome =
  | 'ignored'
  | 'duplicate'
  | 'linked'
  | 'link-invalid'
  | 'link-locked'
  | 'opted-out'
  | 'human'
  | 'handoff'
  | 'bot-disabled'
  | 'media'
  | 'image'
  | 'bot';

const MEDIA_NOTICE_WINDOW_MS = 3_600_000;

/** Same bound as a web chat turn (ChatTurnDto.text): nothing longer reaches the DB or the LLM. */
export const WA_INBOUND_MAX_CHARS = 2000;

/** Cut to `max` UTF-16 units without leaving half a surrogate pair at the end. */
function truncateText(s: string, max: number): string {
  if (s.length <= max) return s;
  let cut = s.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut;
}

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

/** A failing inbound event is tried this many times, then parked as FAILED. */
export const INBOUND_MAX_ATTEMPTS = 5;
/** A PROCESSING claim older than this is assumed dead (crash/restart) and re-run. */
export const INBOUND_STALE_MS = 10 * 60_000;
/** Wait before retry n (1-based): 30s, 1m, 2m, 4m — about 7.5 minutes before giving up. */
export function inboundRetryDelayMs(attempts: number): number {
  return 30_000 * 2 ** Math.max(0, attempts - 1);
}
const RECOVERY_EVERY_MS = 60_000;
const RECOVERY_LOCK_TTL_MS = 5 * 60_000;
const RECOVERY_CHATS_PER_SWEEP = 100;
const DONE_RETENTION_MS = 7 * 24 * 3_600_000;
const FAILED_RETENTION_MS = 30 * 24 * 3_600_000;
/** Raw body kept on the event: enough for WA_INBOUND_MAX_CHARS after trimming. */
const STORED_BODY_MAX_CHARS = 4 * WA_INBOUND_MAX_CHARS;

function messageId(p: any): string | null {
  const id = p?.id;
  if (typeof id === 'string' && id) return id;
  if (id && typeof id._serialized === 'string') return id._serialized;
  return null;
}

/** Unique key for an inbound event; fits the VARCHAR(191) column. */
function providerKey(p: any): string {
  const id = messageId(p);
  if (id && id.length <= 191) return id;
  // No (or an oversized) id: hash it, or the payload, so a redelivery still dedupes.
  return `sha256:${createHash('sha256').update(id ?? JSON.stringify(p)).digest('hex')}`;
}

/** The subset of an inbound message payload (see meta-webhook.ts) processMessage reads; nothing else is persisted. */
function storedPayload(p: any): Record<string, unknown> {
  const pushName = pushNameOf(p);
  return {
    id: messageId(p),
    from: p.from,
    fromMe: !!p.fromMe,
    body: typeof p.body === 'string' ? truncateText(p.body, STORED_BODY_MAX_CHARS) : '',
    hasMedia: !!p.hasMedia,
    ...(mediaOf(p) ? { media: mediaOf(p) } : {}),
    ...(typeof p.timestamp === 'number' ? { timestamp: p.timestamp } : {}),
    _data: pushName ? { pushName } : {},
  };
}

/** An attached file's url and type, as the webhook reports them; nothing else is kept. */
function mediaOf(p: any): { url: string; mimetype: string } | null {
  const m = p?.media;
  if (!p?.hasMedia || !m || typeof m.url !== 'string' || !m.url || m.url.length > 1000) return null;
  const mimetype = typeof m.mimetype === 'string' ? m.mimetype.slice(0, 100) : '';
  return { url: m.url, mimetype };
}

/** Photo types the model reads; WhatsApp stickers (webp) included. */
const IMAGE_MIMETYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function pushNameOf(p: any): string | null {
  const d = p?._data ?? {};
  const name = d.Info?.PushName ?? d.pushName ?? d.notifyName ?? d.PushName ?? null;
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : null;
}

/**
 * Routes each inbound WhatsApp message. Order matters:
 * (1) link / opt-out commands, (2) HUMAN mode → alert admin and stay silent,
 * (3) handoff keywords → HUMAN + ack, (4) the AI bot.
 *
 * Delivery is durable: handleWebhook stores a WhatsAppInboundEvent before the
 * webhook answers 200 (and throws if it cannot, so Meta retries). Events are
 * then processed per chat in arrival order; a failing event is retried with
 * backoff up to INBOUND_MAX_ATTEMPTS times and holds later messages of its
 * chat behind it until then. recoverPending (every minute, and on boot) picks up events a
 * crash or restart left RECEIVED or stuck PROCESSING.
 */
@Injectable()
export class WhatsAppInboundService implements OnApplicationBootstrap {
  private readonly logger = new Logger(WhatsAppInboundService.name);
  /** Per-chat serial queue: two quick messages never race each other in this process. */
  private readonly chains = new Map<string, Promise<void>>();
  private recovering = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: WhatsAppProvider,
    private readonly session: WhatsAppSessionService,
    private readonly config: WhatsAppConfigService,
    private readonly link: WhatsAppLinkService,
    private readonly bot: WhatsAppBotService,
    private readonly outbox: WhatsAppOutboxService,
    private readonly inbox: WhatsAppInboxService,
    private readonly cronLock: CronLockService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
    /** Private storage for inbound photos / voice notes (concierge item 1). Absent = nothing is kept. */
    @Optional() private readonly storage?: StorageService,
  ) {}

  /**
   * Accepts a verified webhook body. A message is durably stored before this
   * resolves (processing then runs in the background); if it cannot be stored
   * this rejects, and the webhook answers 5xx so Meta redelivers it.
   * A redelivery of an already stored message resolves without new work.
   */
  async handleWebhook(body: any): Promise<void> {
    if (!this.env.enabled || !body || typeof body !== 'object') return;
    if (body.event !== 'message' || !body.payload || typeof body.payload !== 'object') return;

    const payload = body.payload;
    // Cheap filters first: nothing processMessage would ignore by chat is stored.
    if (payload.fromMe || typeof payload.from !== 'string' || !isSupportedChat(payload.from)) return;
    const chatId: string = payload.from;

    try {
      await this.prisma.whatsAppInboundEvent.create({
        data: { providerMessageId: providerKey(payload), chatId, payload: storedPayload(payload) as any },
      });
    } catch (err) {
      if (isUniqueViolation(err)) return; // already accepted earlier
      throw err;
    }
    void this.schedule(chatId);
  }

  /** Queues a drain of the chat's pending events behind any already running in this process. */
  private schedule(chatId: string, now?: Date): Promise<void> {
    const prev = this.chains.get(chatId) ?? Promise.resolve();
    const next = prev
      .then(() => this.drainChat(chatId, now ?? new Date()))
      .then(
        () => undefined,
        (err) => this.logger.error(`WhatsApp inbound drain failed: ${(err as Error).message}`),
      );
    this.chains.set(chatId, next);
    void next.then(() => {
      if (this.chains.get(chatId) === next) this.chains.delete(chatId);
    });
    return next;
  }

  /**
   * Processes the chat's pending events oldest first. Stops at an event that
   * another worker holds (PROCESSING) or that is waiting out its retry delay
   * (compared against `now`), so a later message never overtakes an earlier one.
   */
  async drainChat(chatId: string, now: Date = new Date()): Promise<void> {
    for (;;) {
      const evt = await this.prisma.whatsAppInboundEvent.findFirst({
        where: { chatId, status: { in: ['RECEIVED', 'PROCESSING'] } },
        orderBy: { id: 'asc' },
      });
      if (!evt || evt.status === 'PROCESSING') return;
      if (evt.retryAfter && evt.retryAfter > now) return;

      const claimed = await this.prisma.whatsAppInboundEvent.updateMany({
        where: { id: evt.id, status: 'RECEIVED' },
        data: { status: 'PROCESSING', attempts: { increment: 1 }, lockedAt: new Date() },
      });
      if (claimed.count === 0) continue; // raced with another worker; re-read
      const attempts = evt.attempts + 1;

      try {
        const outcome = await this.processMessage(evt.payload as any);
        await this.prisma.whatsAppInboundEvent.update({
          where: { id: evt.id },
          data: { status: 'DONE', outcome, lastError: null, lockedAt: null, retryAfter: null, processedAt: new Date() },
        });
      } catch (err) {
        const lastError = (err as Error)?.message?.slice(0, 1000) || 'processing failed';
        const failed = attempts >= INBOUND_MAX_ATTEMPTS;
        await this.prisma.whatsAppInboundEvent.update({
          where: { id: evt.id },
          data: {
            status: failed ? 'FAILED' : 'RECEIVED',
            lastError,
            lockedAt: null,
            ...(failed ? { processedAt: new Date() } : { retryAfter: new Date(Date.now() + inboundRetryDelayMs(attempts)) }),
          },
        });
        if (failed) {
          this.logger.error(`WhatsApp inbound event ${evt.id} failed ${attempts} times, giving up: ${lastError}`);
          continue;
        }
        this.logger.warn(`WhatsApp inbound event ${evt.id} failed (attempt ${attempts}/${INBOUND_MAX_ATTEMPTS}): ${lastError}`);
        return; // retried by a sweep once retryAfter passes
      }
    }
  }

  /**
   * Recovery sweep: re-queues PROCESSING claims older than INBOUND_STALE_MS
   * (their worker died), drains every chat with RECEIVED events, and prunes
   * old finished rows. Safe to run anywhere; claims are atomic.
   */
  async recoverPending(now: Date = new Date()): Promise<void> {
    const stale = { status: 'PROCESSING' as const, lockedAt: { lt: new Date(now.getTime() - INBOUND_STALE_MS) } };
    await this.prisma.whatsAppInboundEvent.updateMany({
      where: { ...stale, attempts: { gte: INBOUND_MAX_ATTEMPTS } },
      data: { status: 'FAILED', lastError: 'processing never completed (worker restarted or hung)', lockedAt: null, processedAt: now },
    });
    const requeued = await this.prisma.whatsAppInboundEvent.updateMany({
      where: { ...stale, attempts: { lt: INBOUND_MAX_ATTEMPTS } },
      data: { status: 'RECEIVED', lockedAt: null },
    });
    if (requeued.count) this.logger.warn(`Re-queued ${requeued.count} stale WhatsApp inbound event(s)`);

    const pending = await this.prisma.whatsAppInboundEvent.findMany({
      where: { status: 'RECEIVED', OR: [{ retryAfter: null }, { retryAfter: { lte: now } }] },
      distinct: ['chatId'],
      select: { chatId: true },
      orderBy: { id: 'asc' },
      take: RECOVERY_CHATS_PER_SWEEP,
    });
    await Promise.all(pending.map((p) => this.schedule(p.chatId, now)));

    await this.prisma.whatsAppInboundEvent.deleteMany({
      where: {
        OR: [
          { status: 'DONE', processedAt: { lt: new Date(now.getTime() - DONE_RETENTION_MS) } },
          { status: 'FAILED', processedAt: { lt: new Date(now.getTime() - FAILED_RETENTION_MS) } },
        ],
      },
    });
  }

  @Interval(RECOVERY_EVERY_MS)
  async onRecoveryInterval(): Promise<void> {
    if (!this.env.enabled || this.recovering) return;
    this.recovering = true;
    try {
      await this.cronLock.withLock('whatsapp-inbound-recovery', RECOVERY_LOCK_TTL_MS, () => this.recoverPending());
    } catch (err) {
      this.logger.error(`WhatsApp inbound recovery failed: ${(err as Error).message}`);
    } finally {
      this.recovering = false;
    }
  }

  /** Finish whatever the previous process acknowledged but did not get to. */
  onApplicationBootstrap(): void {
    void this.onRecoveryInterval();
  }

  /** Waits for all scheduled inbound work (tests, shutdown). */
  async drain(): Promise<void> {
    while (this.chains.size) await Promise.all(Array.from(this.chains.values()));
  }

  async processMessage(p: any, now: Date = new Date()): Promise<InboundOutcome> {
    if (!p || p.fromMe) return 'ignored';
    const chatId: string = p.from;
    if (!isSupportedChat(chatId)) return 'ignored';

    const text = truncateText(typeof p.body === 'string' ? p.body.trim() : '', WA_INBOUND_MAX_CHARS);
    const media = mediaOf(p);
    const photo = media && IMAGE_MIMETYPES.has(media.mimetype.toLowerCase()) ? media : null;
    const isMedia = !!p.hasMedia && !text && !photo;
    if (!text && !isMedia && !photo) return 'ignored';
    const placeholder = photo ? WA_TEXT.imagePlaceholder : WA_TEXT.mediaPlaceholder;

    const waId = messageId(p);
    if (waId && (await this.prisma.whatsAppMessage.findUnique({ where: { waMessageId: waId } }))) {
      return 'duplicate';
    }

    // ── conversation ──
    const displayName = pushNameOf(p);
    const existing = await this.prisma.whatsAppConversation.findUnique({ where: { chatId } });
    let phone: string | null = existing?.phone ?? null;
    if (!phone) phone = await this.provider.resolvePhone(chatId).catch(() => null);
    const conv = await this.prisma.whatsAppConversation.upsert({
      where: { chatId },
      create: { chatId, phone, displayName },
      update: {
        ...(displayName ? { displayName } : {}),
        ...(existing && !existing.phone && phone ? { phone } : {}),
      },
    });
    const prevUnread = conv.unread ?? 0;

    let stored: { id: string } | null = null;
    try {
      stored = await this.prisma.whatsAppMessage.create({
        data: {
          conversationId: conv.id,
          direction: 'IN',
          kind: 'CUSTOMER',
          body: text || placeholder,
          status: 'RECEIVED',
          waMessageId: waId,
          sentAt: now,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) return 'duplicate';
      throw err;
    }
    // Keep the photo / voice note privately so the admin can see it and open a request from it.
    // Best effort: never fails the message. The bytes are reused for the bot's photo reading.
    const downloaded = media && this.keepsMedia(media.mimetype) ? await this.downloadMedia(media.url) : null;
    if (downloaded && stored?.id) await this.keepMedia(stored.id, downloaded, now);
    await this.prisma.whatsAppConversation.update({
      where: { id: conv.id },
      data: { unread: { increment: 1 }, lastInboundAt: now, lastMessageAt: now },
    });

    const ref = { id: conv.id, chatId, phone: conv.phone ?? phone, displayName: conv.displayName ?? displayName };
    const reply = (body: string) => this.outbox.enqueue({ conversationId: conv.id, kind: 'SYSTEM', body }, now);

    // (1) commands
    const code = extractLinkCode(text);
    if (code) {
      const res = await this.link.linkByCode({ conversationId: conv.id, chatId, phone: ref.phone ?? null }, code, now);
      if (res.ok) {
        await reply('companyName' in res ? WA_TEXT.linkConfirmed(res.companyName) : WA_TEXT.customerLinkConfirmed(res.customerName));
        return 'linked';
      }
      if ('locked' in res && res.locked) {
        await reply(WA_TEXT.linkLocked);
        return 'link-locked';
      }
      await reply(WA_TEXT.linkInvalid);
      return 'link-invalid';
    }
    if (isOptOut(text)) {
      // Opt out of both roles at once; the trader wording wins when both apply.
      const trader = await this.link.optOut(chatId);
      const customer = await this.link.optOutCustomer(chatId);
      if (trader || customer) {
        await reply(trader ? WA_TEXT.optOutAck : WA_TEXT.customerOptOutAck);
        return 'opted-out';
      }
    }

    // (2) a human owns the conversation
    if (conv.mode === 'HUMAN') {
      if (!conv.humanUntil || new Date(conv.humanUntil).getTime() > now.getTime()) {
        if (prevUnread === 0) await this.inbox.notifyAdmin(ref, ADMIN_TEXT.needsReplyTitle, text || placeholder);
        return 'human';
      }
      await this.prisma.whatsAppConversation.update({
        where: { id: conv.id },
        data: { mode: 'BOT', humanUntil: null },
      });
    }

    // (3) the customer asks for a person
    if (isHandoffRequest(text)) {
      await this.inbox.handoff(ref, WA_TEXT.handoffAck, ADMIN_TEXT.handoffTitle, text, now);
      return 'handoff';
    }

    // (4) the bot
    const cfg = await this.config.get();
    if (!cfg.botEnabled) {
      if (prevUnread === 0) await this.inbox.notifyAdmin(ref, ADMIN_TEXT.needsReplyTitle, text || placeholder);
      return 'bot-disabled';
    }

    if (photo) {
      const image = await this.fetchPhoto(photo.url, downloaded);
      if (image) {
        await this.bot.reply(ref, now, image);
        return 'image';
      }
      if (!text) {
        await reply(WA_TEXT.imageUnreadable);
        return 'media';
      }
      // A caption without its photo is still a question: answer the text.
    }

    if (isMedia) {
      const recentNotice = await this.prisma.whatsAppMessage.findFirst({
        where: {
          conversationId: conv.id,
          direction: 'OUT',
          kind: 'SYSTEM',
          body: WA_TEXT.mediaTextOnly,
          createdAt: { gte: new Date(now.getTime() - MEDIA_NOTICE_WINDOW_MS) },
        },
        select: { id: true },
      });
      if (!recentNotice) await reply(WA_TEXT.mediaTextOnly);
      return 'media';
    }

    await this.bot.reply(ref, now);
    return 'bot';
  }

  /**
   * The photo's bytes for the model, or null. The bytes decide (the declared
   * type proves nothing), and a failure never fails the message: WAHA keeps
   * files only for a few minutes, so a retry would not find it either.
   */
  private async fetchPhoto(url: string, already: Buffer | null = null): Promise<ChatImage | null> {
    try {
      const data = already ?? (await this.provider.downloadMedia(url))?.data ?? null;
      const mimeType = data ? detectImageMime(data) : null;
      if (!data || !mimeType || mimeType === 'image/gif') return null;
      return { mimeType, data: data.toString('base64') };
    } catch (err) {
      this.logger.warn(`WhatsApp photo download failed: ${(err as Error).message}`);
      return null;
    }
  }

  private keepsMedia(mimetype: string): boolean {
    const m = mimetype.toLowerCase();
    return !!this.storage && (m.startsWith('image/') || m.startsWith('audio/'));
  }

  private async downloadMedia(url: string): Promise<Buffer | null> {
    try {
      return (await this.provider.downloadMedia(url))?.data ?? null;
    } catch (err) {
      this.logger.warn(`WhatsApp media download failed: ${(err as Error).message}`);
      return null;
    }
  }

  /** Stores the bytes in private storage and marks the message row; the bytes decide the kind. */
  private async keepMedia(messageId: string, data: Buffer, now: Date): Promise<void> {
    const kind = detectWaMedia(data);
    if (!kind || !this.storage) return;
    const file = newWaMediaFile(kind.ext, now.getTime());
    try {
      await this.storage.put(waMediaKey(file), data, kind.mime, 'private');
      await this.prisma.whatsAppMessage.update({
        where: { id: messageId },
        data: { mediaFile: file, mediaKind: kind.kind, mediaMime: kind.mime },
      });
    } catch (err) {
      this.logger.warn(`WhatsApp media not kept: ${(err as Error).message}`);
      await this.storage.delete(waMediaKey(file), 'private').catch(() => undefined);
    }
  }
}
