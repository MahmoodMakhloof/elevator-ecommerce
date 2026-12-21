import { Inject, Injectable, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { MarketChatToolsService } from '../chat/tools/market-chat-tools.service';
import { MARKET_CHAT_TOOL_NAMES } from '../chat/tools/market-chat-tools';
import { PrismaService } from '../prisma/prisma.service';
import { CartSharesService } from '../cart-shares/cart-shares.service';
import { cartShareUrl, CART_SHARE_TTL_MS } from '../cart-shares/cart-share.util';
import { readPayload } from '../chat/agent/pending-actions';
import type { ChannelTools } from '../chat/chat.service';
import type { ToolDeclaration } from '../chat/tools/tool-declarations';
import { AccountToolsService, AccountSession, AccountUser, toolError } from '../chat/agent/account-tools.service';
import { ACCOUNT_TOOL_BY_NAME, declarationsForRole } from '../chat/agent/account-tools';
import { confirmAllowed } from '../chat/tools/market-chat-tools';
import { LoginLinkService } from '../auth/login-link.service';
import { ChatAccount, WhatsAppLinkService } from './whatsapp-link.service';
import { SIGN_IN_PAGES, WA_PENDING_TTL_MS, WHATSAPP_ACCOUNT_DECLARATIONS, accountToolsForWhatsApp, cardsAsData } from './whatsapp-account-tools';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { customerOrderLink, orderNextStepAr, orderStatusLabelAr } from './order-status';

export const WHATSAPP_TOOL_DECLARATIONS: ToolDeclaration[] = [
  {
    name: 'build_cart_link',
    description:
      'جهّز رابط سلة جاهزة للعميل فيه القطع اللي اتفق عليها بالكميات، يفتحه ويكمّل الطلب على الموقع. استخدم itemId من نتايج search_parts أو get_part_details بس. القطع اللي مالهاش سعر أو مش متاحة بتتشال تلقائياً.',
    parameters: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'القطع والكميات',
          items: {
            type: 'object',
            properties: {
              itemId: { type: 'string', description: 'معرّف القطعة' },
              qty: { type: 'number', description: 'الكمية (افتراضي 1)' },
            },
            required: ['itemId'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'get_my_orders',
    description:
      'هات آخر طلبات العميل ده (رقم الطلب، الحالة، الإجمالي، الخطوة الجاية). بتشتغل برقم الواتساب اللي بيكلّمك.',
    parameters: {
      type: 'object',
      properties: {
        reference: { type: 'string', description: 'رقم طلب معيّن (اختياري)' },
      },
    },
  },
];

export const HOW_TO_LINK_AR =
  'مش قادر أحدد رقمك من واتساب. عشان أقدر أشوف طلباتك: ادخل حسابك على مونترا من صفحة "حسابي"، اضغط "ربط واتساب"، وابعت الكود اللي هيظهرلك هنا في الشات.';

export const NO_ACCOUNT_YET = { ok: true, empty: true, message: 'الرقم ده لسه مالوش حساب ولا طلبات على مونترا. لو العميل طلب حاجة هيتفتحله حساب برقمه تلقائيًا.' };

const MAX_ORDERS = 5;

/** The per-chat tools behind the WhatsApp tool declarations. */
export interface WhatsAppChatTools extends ChannelTools {
  /** Cart links built during this turn, newest last. */
  cartLinks: string[];
  /** A one-time sign-in link asked for in this turn (appended to the reply, never shown to the model). */
  signInLink: string | null;
}

/**
 * WhatsApp-only bot tools. Every tool is bound to the chat that is talking:
 * the model can pass a reference or item ids, never a user id, so it cannot
 * reach another customer's orders.
 */
@Injectable()
export class WhatsAppBotToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shares: CartSharesService,
    private readonly link: WhatsAppLinkService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
    // COMPLETE-MARKET: quote requests / «اطلب فني» / «حالة طلباتي» (chat/tools/market-chat-tools*.ts),
    // resolved lazily: ChatMarketModule imports OpenMarketModule, which imports this module.
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  private marketTools(): MarketChatToolsService | null {
    try {
      return this.moduleRef?.get(MarketChatToolsService, { strict: false }) ?? null;
    } catch {
      return null;
    }
  }

  private lazy<T>(type: new (...args: any[]) => T): T | null {
    try {
      return this.moduleRef?.get(type as any, { strict: false }) ?? null;
    } catch {
      return null;
    }
  }

  /** The account this chat acts for, found by its number (null: none yet). Never throws. */
  async accountFor(chatId: string): Promise<ChatAccount | null> {
    return this.link.accountForChat(chatId).catch(() => null);
  }

  /** Keeps a photo the customer sent, so a quote request / technician job can attach it. Never throws. */
  async rememberPhoto(chatId: string, image: { mimeType: string; data: string }): Promise<void> {
    const market = this.marketTools();
    if (!market) return;
    const customer = await this.link.ensureAccountForChat(chatId).catch(() => null);
    await market.rememberPhoto(chatId, customer, image);
  }

  /** `account`: who the chat acts for now (accountFor); a number without one gets the customer's tools. */
  forChat(chatId: string, account: ChatAccount | null = null): WhatsAppChatTools {
    const cartLinks: string[] = [];
    const market = this.marketTools();
    // Reading never opens an account; preparing a request does.
    const marketFor = (create: boolean) =>
      market?.forChat(chatId, () => (create ? this.link.ensureAccountForChat(chatId) : this.link.accountForChat(chatId)), this.env.clientUrl) ?? null;
    const accounts = this.lazy(AccountToolsService);
    const sessions = new Map<string, AccountSession>();
    const out: WhatsAppChatTools = {
      declarations: [
        ...WHATSAPP_TOOL_DECLARATIONS,
        ...(marketFor(false)?.declarations ?? []),
        ...(accounts ? [...WHATSAPP_ACCOUNT_DECLARATIONS, ...accountToolsForWhatsApp(declarationsForRole(account?.role ?? 'CUSTOMER'))] : []),
      ],
      cartLinks,
      signInLink: null,
      execute: async (name: string, args: any) => {
        if (market && MARKET_CHAT_TOOL_NAMES.has(name)) {
          if (name === 'get_my_requests' && !(await this.link.accountForChat(chatId))) return NO_ACCOUNT_YET;
          return marketFor(name.startsWith('prepare_'))!.execute(name, args);
        }
        if (accounts && name === 'confirm_action') return this.confirmAction(accounts, chatId, args);
        if (accounts && name === 'send_sign_in_link') {
          const res = await this.signInLink(chatId, args);
          if (res.url) out.signInLink = res.url;
          return res.data;
        }
        const def = ACCOUNT_TOOL_BY_NAME.get(name);
        if (accounts && def && accountToolsForWhatsApp([def]).length) {
          const user = def.risk === 'read' ? await this.link.accountForChat(chatId) : await this.link.ensureAccountForChat(chatId);
          if (!user) return def.risk === 'read' ? NO_ACCOUNT_YET : { ok: false, linked: false, howToLink: HOW_TO_LINK_AR };
          let session = sessions.get(user.id);
          if (!session) {
            session = accounts.forUser(this.actor(user), {
              locale: 'ar',
              cart: [],
              images: () => market?.photosOf(chatId) ?? Promise.resolve([]),
              pendingTtlMs: WA_PENDING_TTL_MS,
            });
            sessions.set(user.id, session);
          }
          const data = await session.execute(name, args);
          const more = cardsAsData(session.drainCards(), this.env.clientUrl, this.env.traderUrl);
          return more.length && data && typeof data === 'object' ? { ...(data as object), links: more } : data;
        }
        switch (name) {
          case 'build_cart_link':
            return this.buildCartLink(args, cartLinks);
          case 'get_my_orders':
            return this.getMyOrders(chatId, args);
          default:
            return { error: `unknown tool: ${name}` };
        }
      },
    };
    return out;
  }

  private actor(a: ChatAccount): AccountUser {
    return { id: a.id, role: a.role, channel: 'whatsapp' };
  }

  /** The customer wrote «تمام»: runs the newest action prepared in this chat, and only if they wrote after it was prepared. */
  private async confirmAction(accounts: AccountToolsService, chatId: string, args: any, now: Date = new Date()) {
    const account = await this.link.accountForChat(chatId);
    const [row] = account ? (await accounts.store.waiting(account.id, now)).filter((r) => readPayload(r.payload)?.via === 'whatsapp') : [];
    if (!account || !row) return { ok: false, code: 'NOTHING_PENDING', message: 'مفيش إجراء مستني تأكيد (أو وقته خلص): جهّزه من جديد.' };
    const conv = await this.prisma.whatsAppConversation.findUnique({ where: { chatId }, select: { lastInboundAt: true } });
    if (!confirmAllowed(row.createdAt, conv?.lastInboundAt)) {
      return { ok: false, code: 'NEEDS_CONFIRMATION', message: 'لسه العميل ماوافقش: اعرض عليه الملخص واسأله، واستنى رده.' };
    }
    try {
      const user = this.actor(account);
      const res = args?.decision === 'CANCEL' ? await accounts.cancelAction(user, row.id, now) : args?.decision === 'CONFIRM' ? await accounts.confirmAction(user, row.id, now) : null;
      if (!res) return { ok: false, code: 'INVALID_ARGS' };
      return { ok: true, status: res.status, message: res.message, links: cardsAsData(res.cards, this.env.clientUrl, this.env.traderUrl) };
    } catch (err) {
      return toolError(err);
    }
  }

  private async signInLink(chatId: string, args: any): Promise<{ url?: string; data: unknown }> {
    const links = this.lazy(LoginLinkService);
    const account = links ? await this.link.ensureAccountForChat(chatId) : null;
    if (!links || !account) return { data: { ok: false, message: `ابعت للعميل رابط الدخول ${this.env.clientUrl}/login يدخل منه برقمه وكود.` } };
    try {
      const { url, expiresInMinutes } = await links.create(account.id, SIGN_IN_PAGES[String(args?.page)] ?? '/profile');
      return { url, data: { ok: true, sent: true, expiresInMinutes, note: 'الرابط هيتبعت تحت ردك تلقائيًا. قول للعميل يضغط عليه وماحدش غيره يفتحه.' } };
    } catch (err) {
      return { data: toolError(err) };
    }
  }

  async buildCartLink(args: any, sink: string[] = [], now: Date = new Date()) {
    try {
      const share = await this.shares.create(args?.items, now);
      if (!share) {
        return { ok: false, message: 'مفيش ولا قطعة من دول متاحة للطلب أونلاين دلوقتي. اعرض على العميل يكتب "موظف".' };
      }
      const url = cartShareUrl(this.env.clientUrl, share.token);
      sink.push(url);
      const total = share.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
      return {
        ok: true,
        url,
        expiresInDays: Math.round(CART_SHARE_TTL_MS / 86_400_000),
        lines: share.items.map((i) => ({ name: i.nameAr || i.name, quantity: i.quantity, unitPrice: i.price })),
        total,
        droppedCount: share.droppedCount,
      };
    } catch {
      return { ok: false, message: 'مش قادر أجهّز الرابط دلوقتي، جرّب تاني بعد شوية.' };
    }
  }

  async getMyOrders(chatId: string, args: any) {
    const customer = await this.link.accountForChat(chatId);
    if (!customer) return NO_ACCOUNT_YET;

    const reference = typeof args?.reference === 'string' ? args.reference.trim().slice(0, 64) : '';
    const orders = await this.prisma.order.findMany({
      // userId comes from the linked chat, never from the model.
      where: { userId: customer.id, ...(reference ? { orderNumber: reference } : {}) },
      orderBy: { createdAt: 'desc' },
      take: MAX_ORDERS,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        depositStatus: true,
        depositPercent: true,
        depositAmount: true,
        walletPaidAmount: true,
        paymentReceiptRejectedReason: true,
        total: true,
        subOrders: { select: { status: true, deliveryFee: true } },
        createdAt: true,
      },
    });
    return {
      linked: true,
      orders: orders.map((o) => ({
        reference: o.orderNumber,
        status: orderStatusLabelAr(o),
        total: Number(o.total),
        placedOn: o.createdAt.toISOString().slice(0, 10),
        nextStep: orderNextStepAr(o),
        link: customerOrderLink(this.env.clientUrl, o.id),
      })),
      ...(reference && !orders.length ? { note: 'مفيش طلب بالرقم ده على حسابك.' } : {}),
    };
  }
}
