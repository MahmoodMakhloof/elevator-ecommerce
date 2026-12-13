import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WalletService } from '../wallet/wallet.service';
import { PlatformChargesService } from '../platform-charges/platform-charges.service';
import { PushService } from '../open-market/push.service';
import { MarketFilesService } from '../open-market/market-files.service';
import { readMarketSettings } from '../open-market/market-settings';
import { requestMode } from '../open-market/managed-market';
import { appendTraderLedgerEntries } from '../commissions/trader-dues-ledger';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { formatMoney, t, type MessageKey } from '../i18n/i18n';
import { toNumber } from '../common/money.util';
import { MarketChatBus } from './market-chat.bus';
import { MarketChatService } from './market-chat.service';
import { messageView, prepareText, type StoredMessage } from './market-chat';
import { postSystemMessageTx } from './market-invoice-tx';
import {
  INVOICE_ADDRESS_MAX,
  INVOICE_CHARGE_KIND,
  INVOICE_DISPUTE_MAX,
  INVOICE_NOTE_MAX,
  INVOICE_SHIP_PHOTOS_MAX,
  INVOICE_TERMS_MAX,
  INVOICE_WALLET_CURRENCY,
  adminInvoiceView,
  autoReceiptAt,
  buildFigures,
  canIssue,
  customerInvoiceView,
  invoiceKeys,
  invoiceValidUntil,
  newInvoiceReference,
  normalizeLines,
  releaseAtFor,
  settlementSplit,
  statusForResolution,
  traderInvoiceView,
  validResolution,
  type InvoiceLineInput,
  type Resolution,
  type StoredInvoice,
} from './market-invoice';

type Viewer = { id: string; role?: string | null };
type Tx = Prisma.TransactionClient;

export interface IssueInvoiceInput {
  lines?: InvoiceLineInput[];
  deliveryFee?: number;
  fulfilment?: 'DELIVERY' | 'PICKUP';
  deliveryDays?: number;
  terms?: string;
  validDays?: number;
}

const coded = (status: number, code: string, message: string) => new HttpException({ statusCode: status, code, message }, status);

/**
 * The managed market's money loop inside the chat (docs/OPEN_MARKET.md «الفاتورة والدفع داخل المحادثة»):
 *
 *   trader invoice → customer pays MONTRA (wallet, or bank receipt that an admin confirms) → Montra holds the money
 *   → trader ships → customer confirms receipt (or AUTO after N days) → hold window → the trader is credited on the
 *   existing dues ledger (DEPOSIT_PAYABLE − / ACCRUED +), paid out by the existing supplier payout. A dispute is
 *   decided by an admin: release / refund to the customer's wallet / partial.
 *
 * Every state change is a conditional `updateMany` claim; money moves only in the same transaction as its claim, with
 * an idempotency key (docs/MONEY.md §6). The customer never receives a trader identity: every payload below goes
 * through the allow-list views in market-invoice.ts.
 */
@Injectable()
export class MarketInvoiceService {
  private readonly logger = new Logger(MarketInvoiceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: MarketChatService,
    private readonly charges: PlatformChargesService,
    private readonly wallet: WalletService,
    private readonly notifications: NotificationsService,
    private readonly push: PushService,
    private readonly files: MarketFilesService,
    private readonly bus: MarketChatBus,
  ) {}

  // ── helpers ───────────────────────────────────────────────────────────────────────────────────

  private async load(id: string) {
    const inv = await this.prisma.marketInvoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invoice not found');
    return inv;
  }

  /** The invoice if `user` is its customer / trader / an admin; anyone else gets 404, never a hint it exists. */
  private async party(id: string, user: Viewer) {
    const inv = await this.load(id);
    const side = user.id === inv.customerId ? 'CUSTOMER' : user.id === inv.traderUserId ? 'TRADER' : user.role === 'ADMIN' || user.role === 'FINANCE' ? 'ADMIN' : null;
    if (!side) throw new NotFoundException('Invoice not found');
    return { inv, side } as const;
  }

  private async assertFlow(threadId: string, user: Viewer) {
    const { thread, side } = await this.chat.access(threadId, user);
    const locale = await this.chat.localeOf(user.id);
    const settings = await readMarketSettings(this.prisma);
    if (thread.request.mode !== 'MANAGED') throw coded(409, 'INVOICE_NOT_MANAGED', t(locale, 'market.invoice.err.notManaged'));
    if (!settings.chatEnabled || !settings.paymentEnabled) throw coded(409, 'INVOICE_OFF', t(locale, 'market.invoice.err.off'));
    if (thread.request.status === 'CANCELLED' || thread.request.status === 'DRAFT') throw coded(409, 'CHAT_REQUEST_CLOSED', t(locale, 'market.managed.requestClosed'));
    return { thread, side, locale, settings };
  }

  private publishMessage(thread: { id: string; customerId: string; traderUserId: string }, message: StoredMessage, unread: { customer: number; trader: number }) {
    this.bus.publish({ type: 'message', threadId: thread.id, message: messageView(message), customerId: thread.customerId, traderUserId: thread.traderUserId, unread });
  }

  /** After a commit: tell the open sockets the card changed, plus the system message that came with it. */
  private async announce(invoiceId: string, systemOnly = false) {
    const inv = await this.prisma.marketInvoice.findUnique({ where: { id: invoiceId } });
    if (!inv) return;
    const thread = await this.prisma.marketThread.findUniqueOrThrow({ where: { id: inv.threadId } });
    const unread = { customer: thread.customerUnread, trader: thread.traderUnread };
    const sys = await this.prisma.marketMessage.findFirst({ where: { threadId: inv.threadId, refId: inv.id, kind: 'SYSTEM' }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
    if (sys) this.publishMessage(thread, sys as StoredMessage, unread);
    if (!systemOnly) this.bus.publish({ type: 'invoice', threadId: inv.threadId, invoiceId: inv.id, status: inv.status, customerId: inv.customerId, traderUserId: inv.traderUserId });
  }

  private async notifyCustomer(inv: { id: string; threadId: string; requestId: string; customerId: string; traderId: string }, titleKey: MessageKey, bodyKey: MessageKey, params: Record<string, string | number>) {
    try {
      const locale = await this.chat.localeOf(inv.customerId);
      const thread = await this.prisma.marketThread.findUniqueOrThrow({ where: { id: inv.threadId }, select: { requestId: true, offerId: true, traderId: true } });
      const no = await this.chat.numberOf(thread.requestId, thread.offerId, thread.traderId);
      const label = locale === 'en' ? `Trader #${no}` : `تاجر #${no}`;
      const texts = (l: string) => ({ title: t(l, titleKey, { ...params, label }), body: t(l, bodyKey, { ...params, label }) });
      await this.push.sendToUsers([inv.customerId], (l) => ({ ...texts(l), data: { screen: 'market-chat', id: inv.threadId, requestId: inv.requestId } })).catch(() => undefined);
      const inApp = texts(locale);
      await this.notifications.create({
        userId: inv.customerId,
        type: 'PART_OFFER_RECEIVED',
        title: inApp.title,
        message: inApp.body,
        link: `/market/chat/${inv.threadId}`,
        metadata: { partRequestId: inv.requestId, threadId: inv.threadId, invoiceId: inv.id, kind: 'MARKET_INVOICE' },
      });
    } catch (err) {
      this.logger.warn(`invoice customer notice failed: ${(err as Error).message}`);
    }
  }

  private async notifyTrader(inv: { id: string; threadId: string; requestId: string; traderId: string; traderUserId: string }, titleKey: MessageKey, bodyKey: MessageKey, params: Record<string, string | number>) {
    try {
      const locale = await this.chat.localeOf(inv.traderUserId);
      const texts = (l: string) => ({ title: t(l, titleKey, params), body: t(l, bodyKey, params) });
      await this.push.sendToUsers([inv.traderUserId], (l) => ({ ...texts(l), data: { screen: 'market-chat', id: inv.threadId, requestId: inv.requestId } })).catch(() => undefined);
      const inApp = texts(locale);
      await this.notifications.create({
        traderId: inv.traderId,
        type: 'PART_OFFER_RECEIVED',
        title: inApp.title,
        message: inApp.body,
        link: `/dashboard/market/chat/${inv.threadId}`,
        metadata: { partRequestId: inv.requestId, threadId: inv.threadId, invoiceId: inv.id, kind: 'MARKET_INVOICE' },
      });
    } catch (err) {
      this.logger.warn(`invoice trader notice failed: ${(err as Error).message}`);
    }
  }

  private async notifyAdmins(title: string, message: string, link: string, invoiceId: string) {
    await this.notifications.create({ type: 'PAYMENT_RECEIVED', title, message, link, metadata: { marketInvoiceId: invoiceId, kind: 'MARKET_INVOICE' } }).catch(() => undefined);
  }

  private async audit(actorId: string | null, action: string, inv: { id: string; reference: string; payableTotal: unknown; currency: string }, extra: Record<string, unknown> = {}) {
    await this.prisma.activityLog
      .create({
        data: {
          userId: actorId ?? undefined,
          type: 'PAYMENT_PROCESSED',
          entityType: 'market_invoice',
          entityId: inv.id,
          action,
          description: `MARKET_INVOICE ${inv.reference} ${action}`,
          metadata: { amount: toNumber(inv.payableTotal as number), currency: inv.currency, ...extra } as Prisma.InputJsonValue,
        },
      })
      .catch((err) => this.logger.warn(`audit log failed: ${(err as Error).message}`));
  }

  /** The platform charge of an invoice is created on first payment attempt; a dead invoice voids its unpaid one. */
  private async voidChargeOf(tx: Tx, invoiceId: string) {
    await tx.platformCharge.updateMany({ where: { idempotencyKey: invoiceKeys.charge(invoiceId), status: 'PENDING' }, data: { status: 'VOID', rejectionReason: 'invoice closed' } });
  }

  // ── trader: issue / revise / withdraw ─────────────────────────────────────────────────────────

  /** A new invoice in the thread; it supersedes the trader's open one (revisions until paid). Only the latest open one is payable. */
  async issue(threadId: string, user: Viewer, input: IssueInvoiceInput, now = new Date()) {
    const { thread, side, locale, settings } = await this.assertFlow(threadId, user);
    if (side !== 'TRADER') throw new ForbiddenException('Only the trader can send an invoice');
    const norm = normalizeLines(input.lines);
    if (norm.problem) throw coded(400, `INVOICE_${norm.problem}`, t(locale, 'market.invoice.err.lines'));
    const fulfilment = input.fulfilment === 'PICKUP' ? 'PICKUP' : 'DELIVERY';
    const terms = input.terms ? prepareText(input.terms.slice(0, INVOICE_TERMS_MAX * 2)) : null;
    if (terms && terms.body.length > INVOICE_TERMS_MAX) throw coded(400, 'INVOICE_TERMS_TOO_LONG', t(locale, 'market.invoice.err.lines'));
    const offer = await this.prisma.partOffer.findFirst({ where: { requestId: thread.requestId, traderId: thread.traderId }, select: { currency: true } });
    const currency = (offer?.currency ?? 'EGP').toUpperCase();
    const figures = buildFigures({ lines: norm.lines, deliveryFee: fulfilment === 'DELIVERY' ? input.deliveryFee : 0, commissionPercent: settings.commissionPercent });
    const validUntil = invoiceValidUntil(now, input.validDays);

    const out = await this.prisma.$transaction(async (tx) => {
      // One writer per thread: two concurrent issues cannot both leave an OPEN invoice behind.
      await tx.$queryRaw(Prisma.sql`SELECT id FROM market_threads WHERE id = ${threadId} FOR UPDATE`);
      const live = await tx.marketInvoice.findMany({ where: { threadId, traderId: thread.traderId, status: { in: ['OPEN', 'AWAITING_CONFIRMATION'] } }, select: { id: true, status: true } });
      if (canIssue(live.map((i) => i.status)) === 'PAYMENT_PENDING') throw coded(409, 'INVOICE_PAYMENT_PENDING', t(locale, 'market.invoice.err.pending'));
      const previous = live[0] ?? null;
      for (const p of live) {
        await tx.marketInvoice.updateMany({ where: { id: p.id, status: 'OPEN' }, data: { status: 'SUPERSEDED' } });
        await this.voidChargeOf(tx, p.id);
      }
      let reference = newInvoiceReference();
      for (let i = 0; i < 4 && (await tx.marketInvoice.findUnique({ where: { reference }, select: { id: true } })); i++) reference = newInvoiceReference();
      const created = await tx.marketInvoice.create({
        data: {
          threadId,
          requestId: thread.requestId,
          traderId: thread.traderId,
          customerId: thread.customerId,
          traderUserId: thread.traderUserId,
          reference,
          supersedesId: previous?.id ?? null,
          currency,
          lineItems: norm.lines as unknown as Prisma.InputJsonValue,
          goodsSubtotal: figures.goodsSubtotal,
          deliveryFee: figures.deliveryFee,
          traderTotal: figures.traderTotal,
          commissionPercent: settings.commissionPercent,
          serviceFee: figures.serviceFee,
          payableTotal: figures.payableTotal,
          fulfilment,
          deliveryDays: input.deliveryDays ?? null,
          termsNote: terms?.body || null,
          validUntil,
        },
      });
      // The shared message carries no amount (the trader's total and the customer's total differ): each side reads its own card.
      const message = await tx.marketMessage.create({
        data: { threadId, senderRole: 'TRADER', senderUserId: user.id, kind: 'INVOICE', body: `${reference}`, refId: created.id, createdAt: now },
      });
      await tx.marketInvoice.update({ where: { id: created.id }, data: { messageId: message.id } });
      const sys = previous ? await tx.marketMessage.create({ data: { threadId, senderRole: 'SYSTEM', kind: 'SYSTEM', body: t('ar', 'market.invoice.systemRevised', { ref: reference }), refId: created.id, createdAt: new Date(now.getTime() + 1) } }) : null;
      const updated = await tx.marketThread.update({
        where: { id: threadId },
        data: { lastMessageAt: now, lastMessagePreview: `🧾 ${reference}`, customerUnread: { increment: 1 }, traderUnread: 0, traderReadAt: now },
      });
      if (norm.kinds.length || terms?.kinds.length) {
        await tx.marketMaskAttempt.create({ data: { userId: user.id, role: 'TRADER', source: 'CHAT', threadId, requestId: thread.requestId, messageId: message.id, kinds: [...new Set([...norm.kinds, ...(terms?.kinds ?? [])])] as unknown as Prisma.InputJsonValue } });
      }
      return { created, message, sys, updated, previous };
    });

    const unread = { customer: out.updated.customerUnread, trader: out.updated.traderUnread };
    this.publishMessage(thread, out.message as StoredMessage, unread);
    if (out.sys) this.publishMessage(thread, out.sys as StoredMessage, unread);
    this.bus.publish({ type: 'invoice', threadId, invoiceId: out.created.id, status: 'OPEN', customerId: thread.customerId, traderUserId: thread.traderUserId });
    const total = formatMoney(toNumber(figures.payableTotal), currency, 2, null);
    await this.notifyCustomer(
      { id: out.created.id, threadId, requestId: thread.requestId, customerId: thread.customerId, traderId: thread.traderId },
      out.previous ? 'market.invoice.revised.title' : 'market.invoice.new.title',
      out.previous ? 'market.invoice.revised.body' : 'market.invoice.new.body',
      { title: thread.request.title.slice(0, 80), total },
    );
    return this.viewFor(out.created.id, user);
  }

  async withdraw(invoiceId: string, user: Viewer, now = new Date()) {
    const { inv, side } = await this.party(invoiceId, user);
    if (side !== 'TRADER') throw new ForbiddenException('Only the trader can withdraw an invoice');
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.marketInvoice.updateMany({ where: { id: invoiceId, status: 'OPEN' }, data: { status: 'WITHDRAWN' } });
      if (count !== 1) throw coded(409, 'INVOICE_STATE', t('ar', 'market.invoice.err.state'));
      await this.voidChargeOf(tx, invoiceId);
      await postSystemMessageTx(tx, inv.threadId, 'market.invoice.systemWithdrawn', { ref: inv.reference }, invoiceId, now);
    });
    await this.announce(invoiceId);
    return this.viewFor(invoiceId, user);
  }

  // ── customer: pay ─────────────────────────────────────────────────────────────────────────────

  private async customerPayable(invoiceId: string, userId: string, now: Date) {
    const { inv, side } = await this.party(invoiceId, { id: userId });
    if (side !== 'CUSTOMER') throw new ForbiddenException('Only the customer pays an invoice');
    const locale = await this.chat.localeOf(userId);
    const settings = await readMarketSettings(this.prisma);
    if (!settings.paymentEnabled || !settings.chatEnabled) throw coded(409, 'INVOICE_OFF', t(locale, 'market.invoice.err.off'));
    if (inv.status !== 'OPEN') throw coded(409, 'INVOICE_STATE', t(locale, 'market.invoice.err.state'));
    if (inv.validUntil.getTime() <= now.getTime()) throw coded(409, 'INVOICE_EXPIRED', t(locale, 'market.invoice.err.expired'));
    return { inv, locale };
  }

  private addressOf(raw: string | undefined, fulfilment: string, locale: string) {
    const text = (raw ?? '').trim();
    if (fulfilment === 'DELIVERY' && !text) throw coded(400, 'INVOICE_ADDRESS_REQUIRED', t(locale, 'market.invoice.err.address'));
    if (text.length > INVOICE_ADDRESS_MAX) throw coded(400, 'INVOICE_ADDRESS_TOO_LONG', t(locale, 'market.invoice.err.address'));
    // Phone numbers / links typed into the address are masked like chat text: no contact exchange through the courier note.
    return text ? prepareText(text).body : null;
  }

  private async ensureCharge(inv: { id: string; reference: string; customerId: string; payableTotal: unknown; currency: string }) {
    const { charge } = await this.charges.issue({
      kind: INVOICE_CHARGE_KIND as never,
      payerUserId: inv.customerId,
      subjectType: 'MarketInvoice',
      subjectId: inv.id,
      description: `Montra market invoice ${inv.reference}`,
      amount: toNumber(inv.payableTotal as number),
      currency: inv.currency,
      idempotencyKey: invoiceKeys.charge(inv.id),
    });
    await this.prisma.marketInvoice.updateMany({ where: { id: inv.id, chargeId: null }, data: { chargeId: charge.id } });
    return charge;
  }

  /** The customer pays from the wallet: one debit, the invoice goes PAID and Montra holds the money — one transaction. */
  async payWithWallet(invoiceId: string, user: Viewer, input: { deliveryAddress?: string }, now = new Date()) {
    const { inv, locale } = await this.customerPayable(invoiceId, user.id, now);
    if (inv.currency !== INVOICE_WALLET_CURRENCY) throw coded(400, 'WALLET_CURRENCY', t(locale, 'market.invoice.err.currency'));
    const address = this.addressOf(input.deliveryAddress, inv.fulfilment, locale);
    await this.prisma.marketInvoice.updateMany({ where: { id: invoiceId, status: 'OPEN' }, data: { deliveryAddress: address } });
    const charge = await this.ensureCharge(inv);
    await this.charges.payWithWallet(user.id, charge.id, now, 'MARKET');
    await this.audit(user.id, 'paid_wallet', inv);
    await this.afterPaid(invoiceId);
    return this.viewFor(invoiceId, user);
  }

  /** The customer attaches a bank-transfer / InstaPay receipt (POST /upload/receipt first). Montra confirms it from the admin queue. */
  async submitReceipt(invoiceId: string, user: Viewer, input: { proofImageUrl: string; deliveryAddress?: string }, now = new Date()) {
    const { inv, locale } = await this.customerPayable(invoiceId, user.id, now);
    const address = this.addressOf(input.deliveryAddress, inv.fulfilment, locale);
    // Claim first: from here the trader can no longer revise; a failed receipt hands the invoice back.
    const claim = await this.prisma.marketInvoice.updateMany({
      where: { id: invoiceId, status: 'OPEN' },
      data: { status: 'AWAITING_CONFIRMATION', paymentMethod: 'BANK_TRANSFER', deliveryAddress: address },
    });
    if (claim.count !== 1) throw coded(409, 'INVOICE_STATE', t(locale, 'market.invoice.err.state'));
    try {
      const charge = await this.ensureCharge(inv);
      await this.charges.submitReceipt(user.id, charge.id, input.proofImageUrl, now, 'MARKET');
    } catch (err) {
      await this.prisma.marketInvoice.updateMany({ where: { id: invoiceId, status: 'AWAITING_CONFIRMATION' }, data: { status: 'OPEN', paymentMethod: null } });
      throw err;
    }
    await this.prisma.$transaction((tx) => postSystemMessageTx(tx, inv.threadId, 'market.invoice.systemReceipt', { ref: inv.reference }, invoiceId, now));
    await this.announce(invoiceId);
    await this.notifyTrader(inv, 'market.invoice.notify.receiptTrader', 'market.invoice.notify.receiptTrader', { ref: inv.reference });
    await this.notifyAdmins('إيصال فاتورة سوق مُدار بانتظار التأكيد', t('ar', 'market.invoice.notify.adminReceipt', { ref: inv.reference }), '/dashboard/market-payments', invoiceId);
    return this.viewFor(invoiceId, user);
  }

  /** Customer + trader get told once Montra's confirmation is in. */
  private async afterPaid(invoiceId: string) {
    const inv = await this.load(invoiceId);
    await this.announce(invoiceId);
    await this.notifyCustomer(inv, 'market.invoice.notify.paidCustomer', 'market.invoice.notify.paidCustomer', { ref: inv.reference });
    await this.notifyTrader(inv, 'market.invoice.notify.paidTrader', 'market.invoice.notify.paidTrader', { ref: inv.reference });
  }

  // ── admin: confirm / reject the payment ───────────────────────────────────────────────────────

  async adminConfirm(invoiceId: string, adminId: string, now = new Date()) {
    const inv = await this.load(invoiceId);
    if (inv.status !== 'AWAITING_CONFIRMATION') {
      if (['PAID', 'SHIPPED', 'RECEIVED', 'DISPUTED', 'RELEASED', 'REFUNDED', 'SPLIT'].includes(inv.status)) return { replayed: true, invoice: await this.adminView(invoiceId) };
      throw coded(409, 'INVOICE_STATE', t('ar', 'market.invoice.err.state'));
    }
    if (!inv.chargeId) throw coded(409, 'INVOICE_NO_RECEIPT', 'No receipt was attached to this invoice');
    await this.charges.confirm(inv.chargeId, adminId, now, 'MARKET');
    await this.audit(adminId, 'payment_confirmed', inv);
    await this.afterPaid(invoiceId);
    return { replayed: false, invoice: await this.adminView(invoiceId) };
  }

  async adminReject(invoiceId: string, adminId: string, reason: string, now = new Date()) {
    const clean = (reason ?? '').trim();
    if (clean.length < 3) throw new BadRequestException('A reason is required');
    const inv = await this.load(invoiceId);
    if (inv.status !== 'AWAITING_CONFIRMATION') throw coded(409, 'INVOICE_STATE', t('ar', 'market.invoice.err.state'));
    if (inv.chargeId) {
      const charge = await this.prisma.platformCharge.findUnique({ where: { id: inv.chargeId }, select: { status: true } });
      if (charge?.status === 'RECEIPT_SUBMITTED') await this.charges.reject(inv.chargeId, adminId, clean, now, 'MARKET');
    }
    // The obligation stays: the invoice is payable again, with at least a day left to fix the receipt.
    const keepUntil = new Date(Math.max(inv.validUntil.getTime(), now.getTime() + 86_400_000));
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.marketInvoice.updateMany({ where: { id: invoiceId, status: 'AWAITING_CONFIRMATION' }, data: { status: 'OPEN', paymentMethod: null, validUntil: keepUntil } });
      if (count !== 1) throw coded(409, 'INVOICE_STATE', t('ar', 'market.invoice.err.state'));
      await postSystemMessageTx(tx, inv.threadId, 'market.invoice.systemRejected', { ref: inv.reference, reason: clean }, invoiceId, now);
    });
    await this.audit(adminId, 'payment_rejected', inv, { reason: clean });
    await this.announce(invoiceId);
    await this.notifyCustomer(inv, 'market.invoice.notify.rejectedCustomer', 'market.invoice.notify.rejectedCustomer', { ref: inv.reference, reason: clean });
    return { invoice: await this.adminView(invoiceId) };
  }

  // ── trader: ship ──────────────────────────────────────────────────────────────────────────────

  async ship(invoiceId: string, user: Viewer, input: { note?: string; photos?: string[] }, now = new Date()) {
    const { inv, side } = await this.party(invoiceId, user);
    if (side !== 'TRADER') throw new ForbiddenException('Only the trader can mark the order shipped');
    const locale = await this.chat.localeOf(user.id);
    const settings = await readMarketSettings(this.prisma);
    if ((input.photos?.length ?? 0) > INVOICE_SHIP_PHOTOS_MAX) throw coded(400, 'INVOICE_TOO_MANY_PHOTOS', t(locale, 'market.invoice.err.lines'));
    const refs = await this.files.resolveOwn(user.id, input.photos, locale);
    if (refs.some((f) => !f.mime.startsWith('image/'))) throw coded(400, 'CHAT_IMAGES_ONLY', t(locale, 'market.files.type'));
    const note = input.note ? prepareText(input.note.slice(0, INVOICE_NOTE_MAX * 2)).body.slice(0, INVOICE_NOTE_MAX) : null;
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.marketInvoice.updateMany({
        where: { id: invoiceId, status: 'PAID' },
        data: {
          status: 'SHIPPED',
          shippedAt: now,
          shipNote: note,
          shipPhotos: refs.length ? (refs.map((f) => ({ url: f.url, mime: f.mime, size: f.size })) as unknown as Prisma.InputJsonValue) : undefined,
          autoReceiptAt: autoReceiptAt(now, settings.autoReceiptDays),
        },
      });
      if (count !== 1) throw coded(409, 'INVOICE_STATE', t(locale, 'market.invoice.err.state'));
      await postSystemMessageTx(tx, inv.threadId, 'market.invoice.systemShipped', { ref: inv.reference }, invoiceId, now);
    });
    await this.announce(invoiceId);
    await this.notifyCustomer(inv, 'market.invoice.notify.shippedCustomer', 'market.invoice.notify.shippedCustomer', { ref: inv.reference });
    return this.viewFor(invoiceId, user);
  }

  // ── customer: receipt / dispute ───────────────────────────────────────────────────────────────

  async confirmReceipt(invoiceId: string, user: Viewer, now = new Date()) {
    const { inv, side } = await this.party(invoiceId, user);
    if (side !== 'CUSTOMER') throw new ForbiddenException('Only the customer confirms receipt');
    await this.markReceived(invoiceId, 'CUSTOMER', now);
    await this.notifyTrader(inv, 'market.invoice.notify.receivedTrader', 'market.invoice.notify.receivedTrader', { ref: inv.reference });
    return this.viewFor(invoiceId, user);
  }

  /** SHIPPED → RECEIVED (customer, or AUTO from the scheduler); then released at once when there is no hold window. */
  private async markReceived(invoiceId: string, by: 'CUSTOMER' | 'AUTO', now: Date): Promise<boolean> {
    const settings = await readMarketSettings(this.prisma);
    const inv = await this.load(invoiceId);
    const ok = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.marketInvoice.updateMany({
        where: { id: invoiceId, status: 'SHIPPED' },
        data: { status: 'RECEIVED', receivedAt: now, receivedBy: by, releaseAt: releaseAtFor(now, settings.holdHours) },
      });
      if (count !== 1) return false;
      await postSystemMessageTx(tx, inv.threadId, by === 'AUTO' ? 'market.invoice.systemAutoReceived' : 'market.invoice.systemReceived', { ref: inv.reference }, invoiceId, now);
      return true;
    });
    if (!ok) {
      if (by === 'CUSTOMER') throw coded(409, 'INVOICE_STATE', t('ar', 'market.invoice.err.state'));
      return false;
    }
    await this.announce(invoiceId);
    if (by === 'AUTO') await this.notifyCustomer(inv, 'market.invoice.notify.autoReceivedCustomer', 'market.invoice.notify.autoReceivedCustomer', { ref: inv.reference });
    if (settings.holdHours === 0) await this.settle(invoiceId, 'RELEASE', { actorId: null, source: 'RECEIPT' }, now);
    return true;
  }

  async dispute(invoiceId: string, user: Viewer, input: { reason: string }, now = new Date()) {
    const { inv, side } = await this.party(invoiceId, user);
    if (side !== 'CUSTOMER') throw new ForbiddenException('Only the customer can open a dispute');
    const reason = prepareText((input.reason ?? '').slice(0, INVOICE_DISPUTE_MAX * 2)).body.slice(0, INVOICE_DISPUTE_MAX);
    if (reason.length < 3) throw new BadRequestException('A reason is required');
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.marketInvoice.updateMany({
        where: { id: invoiceId, status: { in: ['PAID', 'SHIPPED', 'RECEIVED'] }, settlementKey: null },
        data: { status: 'DISPUTED', disputeReason: reason, disputedAt: now },
      });
      if (count !== 1) throw coded(409, 'INVOICE_STATE', t('ar', 'market.invoice.err.state'));
      await postSystemMessageTx(tx, inv.threadId, 'market.invoice.systemDisputed', { ref: inv.reference }, invoiceId, now);
    });
    await this.audit(user.id, 'disputed', inv, { reason });
    await this.announce(invoiceId);
    await this.notifyTrader(inv, 'market.invoice.notify.disputedTrader', 'market.invoice.notify.disputedTrader', { ref: inv.reference });
    await this.notifyAdmins('نزاع جديد على فاتورة سوق مُدار', t('ar', 'market.invoice.notify.adminDispute', { ref: inv.reference }), '/dashboard/market-payments', invoiceId);
    return this.viewFor(invoiceId, user);
  }

  // ── settlement (the only place money leaves Montra's hold) ────────────────────────────────────

  /**
   * Settles an invoice exactly once. The conditional claim (`settlementKey` null + an allowed status) and every
   * money movement are ONE transaction:
   *   RELEASE  → trader ledger: DEPOSIT_PAYABLE −(held for the trader), ACCRUED +(Montra's dues);  net −traderTotal
   *   REFUND   → customer wallet credit of the whole payment (nothing on the trader ledger)
   *   PARTIAL  → both, pro rata
   * Conservation (checked in settlementSplit): trader net + platform dues + refund = what the customer paid.
   */
  async settle(
    invoiceId: string,
    resolution: Resolution,
    opts: { actorId: string | null; source: 'RECEIPT' | 'HOLD' | 'ADMIN'; traderAmount?: number; note?: string },
    now = new Date(),
  ) {
    const pre = await this.load(invoiceId);
    const from: string[] = resolution === 'RELEASE' ? (opts.source === 'ADMIN' ? ['RECEIVED', 'DISPUTED'] : ['RECEIVED']) : resolution === 'REFUND' ? ['DISPUTED', 'PAID', 'SHIPPED'] : ['DISPUTED'];
    const split = settlementSplit({ payableTotal: pre.payableTotal as never, traderTotal: pre.traderTotal as never, serviceFee: pre.serviceFee as never, resolution, traderAmount: opts.traderAmount });
    const walletOk = pre.currency === INVOICE_WALLET_CURRENCY;
    const walletRow = split.refund.gt(0) && walletOk ? await this.wallet.getOrCreateWallet(pre.customerId) : null;

    const out = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM market_invoices WHERE id = ${invoiceId} FOR UPDATE`);
      const key = invoiceKeys.settlement(invoiceId);
      const { count } = await tx.marketInvoice.updateMany({
        where: { id: invoiceId, settlementKey: null, status: { in: from } },
        data: {
          status: statusForResolution(resolution),
          settlementKey: key,
          resolution,
          resolutionNote: opts.note ?? null,
          resolvedById: opts.actorId,
          resolvedAt: now,
          settledToTrader: split.toTrader,
          platformDues: split.platformDues,
          refundAmount: split.refund,
          refundMethod: split.refund.gt(0) ? (walletOk ? 'WALLET' : 'MANUAL') : null,
          settledAt: now,
        },
      });
      if (count !== 1) {
        const cur = await tx.marketInvoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { settlementKey: true, resolution: true } });
        if (cur.settlementKey === key && cur.resolution === resolution) return { replayed: true as const };
        throw coded(409, 'INVOICE_STATE', t('ar', 'market.invoice.err.state'));
      }
      const held = split.toTrader.plus(split.platformDues);
      if (held.gt(0)) {
        await appendTraderLedgerEntries(tx, pre.traderId, [
          {
            entryType: 'DEPOSIT_PAYABLE',
            amount: held.neg(),
            idempotencyKey: invoiceKeys.payable(invoiceId),
            description: `Managed-market invoice ${pre.reference}: money Montra holds for the trader`,
            metadata: { kind: 'MARKET_INVOICE', marketInvoiceId: invoiceId, resolution },
          },
          ...(split.platformDues.gt(0)
            ? [
                {
                  entryType: 'ACCRUED' as const,
                  amount: split.platformDues,
                  idempotencyKey: invoiceKeys.accrued(invoiceId),
                  description: `Managed-market invoice ${pre.reference}: Montra dues`,
                  metadata: { kind: 'MARKET_INVOICE', marketInvoiceId: invoiceId, resolution },
                },
              ]
            : []),
        ]);
      }
      if (walletRow) {
        await this.wallet.applyEntryTx(tx, walletRow.id, {
          type: 'CREDIT',
          reason: 'REFUND',
          amount: toNumber(split.refund),
          reference: `market-invoice:${pre.reference}`,
          idempotencyKey: invoiceKeys.refund(invoiceId),
          description: `Montra market invoice ${pre.reference} refund`,
          createdById: opts.actorId ?? pre.customerId,
        });
      }
      const key2: MessageKey = resolution === 'RELEASE' ? (opts.source === 'ADMIN' ? 'market.invoice.systemResolvedRelease' : 'market.invoice.systemReleased') : resolution === 'REFUND' ? 'market.invoice.systemResolvedRefund' : 'market.invoice.systemResolvedPartial';
      await postSystemMessageTx(tx, pre.threadId, key2, { ref: pre.reference }, invoiceId, now);
      return { replayed: false as const };
    });

    if (!out.replayed) {
      await this.audit(opts.actorId, `settled_${resolution.toLowerCase()}`, pre, { source: opts.source, toTrader: toNumber(split.toTrader), platformDues: toNumber(split.platformDues), refund: toNumber(split.refund) });
      await this.announce(invoiceId);
      if (resolution === 'RELEASE') await this.notifyTrader(pre, 'market.invoice.notify.releasedTrader', 'market.invoice.notify.releasedTrader', { ref: pre.reference });
      if (opts.source === 'ADMIN') {
        await this.notifyCustomer(pre, 'market.invoice.notify.resolvedCustomer', 'market.invoice.notify.resolvedCustomer', { ref: pre.reference });
        await this.notifyTrader(pre, 'market.invoice.notify.resolvedTrader', 'market.invoice.notify.resolvedTrader', { ref: pre.reference });
      }
    }
    return { replayed: out.replayed, invoice: await this.adminView(invoiceId) };
  }

  async adminResolve(invoiceId: string, adminId: string, input: { resolution: string; traderAmount?: number; note?: string }, now = new Date()) {
    if (!validResolution(input.resolution)) throw new BadRequestException('resolution must be RELEASE, REFUND or PARTIAL');
    const note = (input.note ?? '').trim();
    if (note.length < 3) throw new BadRequestException('A note is required');
    if (input.resolution === 'PARTIAL' && !(Number(input.traderAmount) > 0)) throw new BadRequestException('traderAmount is required for a partial resolution');
    try {
      return await this.settle(invoiceId, input.resolution, { actorId: adminId, source: 'ADMIN', traderAmount: input.traderAmount, note }, now);
    } catch (err) {
      if (err instanceof RangeError) throw coded(400, 'INVOICE_BAD_AMOUNT', err.message);
      throw err;
    }
  }

  // ── scheduler steps ───────────────────────────────────────────────────────────────────────────

  async expireDue(now = new Date()): Promise<number> {
    const due = await this.prisma.marketInvoice.findMany({ where: { status: 'OPEN', validUntil: { lte: now } }, select: { id: true, threadId: true, reference: true }, take: 100 });
    let n = 0;
    for (const i of due) {
      const done = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.marketInvoice.updateMany({ where: { id: i.id, status: 'OPEN', validUntil: { lte: now } }, data: { status: 'EXPIRED' } });
        if (count !== 1) return false;
        await this.voidChargeOf(tx, i.id);
        await postSystemMessageTx(tx, i.threadId, 'market.invoice.systemExpired', { ref: i.reference }, i.id, now);
        return true;
      });
      if (done) {
        n++;
        await this.announce(i.id).catch(() => undefined);
      }
    }
    return n;
  }

  /** Shipped and past the auto-receipt date with no confirmation and no dispute: counted as received. */
  async autoReceiveDue(now = new Date()): Promise<number> {
    const due = await this.prisma.marketInvoice.findMany({ where: { status: 'SHIPPED', autoReceiptAt: { lte: now } }, select: { id: true }, take: 100 });
    let n = 0;
    for (const i of due) {
      try {
        if (await this.markReceived(i.id, 'AUTO', now)) n++;
      } catch (err) {
        this.logger.error(`auto-receipt ${i.id} failed: ${(err as Error).message}`);
      }
    }
    return n;
  }

  /** Received and the hold window is over: credit the trader. */
  async releaseDue(now = new Date()): Promise<number> {
    const due = await this.prisma.marketInvoice.findMany({ where: { status: 'RECEIVED', releaseAt: { lte: now }, settlementKey: null }, select: { id: true }, take: 100 });
    let n = 0;
    for (const i of due) {
      try {
        const r = await this.settle(i.id, 'RELEASE', { actorId: null, source: 'HOLD' }, now);
        if (!r.replayed) n++;
      } catch (err) {
        this.logger.error(`release ${i.id} failed: ${(err as Error).message}`);
      }
    }
    return n;
  }

  // ── reads ─────────────────────────────────────────────────────────────────────────────────────

  private async customerFacts(inv: { id: string; threadId: string; currency: string; payableTotal: unknown; status: string; chargeId: string | null }) {
    const thread = await this.prisma.marketThread.findUniqueOrThrow({ where: { id: inv.threadId }, select: { requestId: true, offerId: true, traderId: true, customerId: true } });
    const no = await this.chat.numberOf(thread.requestId, thread.offerId, thread.traderId);
    const locale = await this.chat.localeOf(thread.customerId);
    let payment = null as null | { bankDetails: unknown; walletBalance: number; walletOk: boolean };
    let rejectionReason: string | null = null;
    if (inv.status === 'OPEN') {
      const [bank, balance] = await Promise.all([getPlatformBankDetails(this.prisma).catch(() => null), this.wallet.getBalance(thread.customerId).catch(() => 0)]);
      payment = { bankDetails: bank, walletBalance: balance, walletOk: inv.currency === INVOICE_WALLET_CURRENCY && balance + 1e-9 >= toNumber(inv.payableTotal as number) };
      if (inv.chargeId) rejectionReason = (await this.prisma.platformCharge.findUnique({ where: { id: inv.chargeId }, select: { rejectionReason: true } }))?.rejectionReason ?? null;
    }
    return { no, locale, payment, rejectionReason };
  }

  private async shape(inv: StoredInvoice, side: 'CUSTOMER' | 'TRADER' | 'ADMIN') {
    if (side === 'TRADER') return traderInvoiceView(inv);
    if (side === 'ADMIN') return adminInvoiceView(inv);
    return customerInvoiceView(inv, await this.customerFacts(inv));
  }

  async viewFor(invoiceId: string, user: Viewer) {
    const { inv, side } = await this.party(invoiceId, user);
    return this.shape(inv as unknown as StoredInvoice, side);
  }

  /** One invoice for the admin screen, with the parties, the payment and the request headline. */
  async adminOne(invoiceId: string) {
    const r = await this.adminList({ page: 1, limit: 1, ids: [invoiceId] });
    if (!r.items[0]) throw new NotFoundException('Invoice not found');
    return r.items[0];
  }

  private async adminView(invoiceId: string) {
    return adminInvoiceView((await this.load(invoiceId)) as unknown as StoredInvoice);
  }

  /** The invoices of a thread as the viewer reads them (newest first); due ones are expired on the way. */
  async listForThread(threadId: string, user: Viewer) {
    const { side } = await this.chat.access(threadId, user);
    await this.expireDue().catch(() => undefined);
    const rows = await this.prisma.marketInvoice.findMany({ where: { threadId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50 });
    const shaped = [];
    for (const r of rows) shaped.push(await this.shape(r as unknown as StoredInvoice, side));
    return { items: shaped };
  }

  // ── admin lists ───────────────────────────────────────────────────────────────────────────────

  async adminSummary() {
    const groups = await this.prisma.marketInvoice.groupBy({ by: ['status', 'currency'], _count: { _all: true }, _sum: { payableTotal: true } });
    const held = groups.filter((g) => ['PAID', 'SHIPPED', 'RECEIVED', 'DISPUTED'].includes(g.status));
    const byStatus: Record<string, number> = {};
    for (const g of groups) byStatus[g.status] = (byStatus[g.status] ?? 0) + g._count._all;
    const heldByCurrency: Record<string, number> = {};
    for (const g of held) heldByCurrency[g.currency] = (heldByCurrency[g.currency] ?? 0) + toNumber(g._sum.payableTotal as never);
    const settled = await this.prisma.marketInvoice.groupBy({ by: ['currency'], where: { status: { in: ['RELEASED', 'REFUNDED', 'SPLIT'] } }, _sum: { settledToTrader: true, platformDues: true, refundAmount: true } });
    const settings = await readMarketSettings(this.prisma, true);
    return {
      paymentEnabled: settings.paymentEnabled,
      commissionPercent: settings.commissionPercent,
      byStatus,
      awaitingConfirmation: byStatus.AWAITING_CONFIRMATION ?? 0,
      disputes: byStatus.DISPUTED ?? 0,
      heldByCurrency,
      settled: settled.map((s) => ({ currency: s.currency, toTraders: toNumber(s._sum.settledToTrader as never), platformDues: toNumber(s._sum.platformDues as never), refunded: toNumber(s._sum.refundAmount as never) })),
    };
  }

  async adminList(q: { status?: string; group?: 'QUEUE' | 'DISPUTES' | 'HELD' | 'SETTLED'; threadId?: string; ids?: string[]; page?: number; limit?: number }) {
    const page = Math.max(1, q.page ?? 1);
    const limit = Math.min(100, Math.max(1, q.limit ?? 30));
    const groupStatuses: Record<string, string[]> = { QUEUE: ['AWAITING_CONFIRMATION'], DISPUTES: ['DISPUTED'], HELD: ['PAID', 'SHIPPED', 'RECEIVED'], SETTLED: ['RELEASED', 'REFUNDED', 'SPLIT'] };
    const where: Prisma.MarketInvoiceWhereInput = {
      ...(q.threadId ? { threadId: q.threadId } : {}),
      ...(q.ids ? { id: { in: q.ids } } : {}),
      ...(q.status ? { status: q.status } : q.group ? { status: { in: groupStatuses[q.group] } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.marketInvoice.findMany({ where, orderBy: { createdAt: q.group === 'QUEUE' || q.group === 'DISPUTES' ? 'asc' : 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.marketInvoice.count({ where }),
    ]);
    const users = await this.prisma.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.customerId, r.traderUserId]))] } }, select: { id: true, name: true, phone: true, loginPhone: true } });
    const traders = await this.prisma.traderProfile.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.traderId))] } }, select: { id: true, companyName: true } });
    const charges = await this.prisma.platformCharge.findMany({ where: { id: { in: rows.map((r) => r.chargeId).filter((x): x is string => !!x) } }, select: { id: true, proofImageUrl: true, status: true, method: true, referenceCode: true } });
    const requests = await this.prisma.partRequest.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.requestId))] } }, select: { id: true, title: true, reference: true } });
    const uBy = new Map(users.map((u) => [u.id, u]));
    const tBy = new Map(traders.map((x) => [x.id, x]));
    const cBy = new Map(charges.map((c) => [c.id, c]));
    const rBy = new Map(requests.map((r) => [r.id, r]));
    return {
      items: rows.map((r) => ({
        ...adminInvoiceView(r as unknown as StoredInvoice),
        requestTitle: rBy.get(r.requestId)?.title ?? '',
        requestReference: rBy.get(r.requestId)?.reference ?? null,
        customer: { id: r.customerId, name: uBy.get(r.customerId)?.name ?? null, phone: uBy.get(r.customerId)?.phone ?? uBy.get(r.customerId)?.loginPhone ?? null },
        trader: { id: r.traderId, companyName: tBy.get(r.traderId)?.companyName ?? null, userId: r.traderUserId },
        payment: r.chargeId ? { referenceCode: cBy.get(r.chargeId)?.referenceCode ?? null, method: cBy.get(r.chargeId)?.method ?? null, chargeStatus: cBy.get(r.chargeId)?.status ?? null, receiptUrl: cBy.get(r.chargeId)?.proofImageUrl ?? null } : null,
      })),
      total,
      page,
      limit,
    };
  }
}
