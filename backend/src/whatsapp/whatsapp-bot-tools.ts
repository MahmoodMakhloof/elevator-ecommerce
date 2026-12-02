import { Inject, Injectable, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { MarketChatToolsService } from '../chat/tools/market-chat-tools.service';
import { MARKET_CHAT_TOOL_NAMES } from '../chat/tools/market-chat-tools';
import { PrismaService } from '../prisma/prisma.service';
import { CartSharesService } from '../cart-shares/cart-shares.service';
import { cartShareUrl, CART_SHARE_TTL_MS } from '../cart-shares/cart-share.util';
import type { ChannelTools } from '../chat/chat.service';
import type { ToolDeclaration } from '../chat/tools/tool-declarations';
import { WhatsAppLinkService } from './whatsapp-link.service';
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
      'هات آخر طلبات العميل ده (رقم الطلب، الحالة، الإجمالي، الخطوة الجاية). بتشتغل بس لو رقم الواتساب ده مربوط بحساب العميل؛ لو مش مربوط بترجّع إزاي يربطه.',
    parameters: {
      type: 'object',
      properties: {
        reference: { type: 'string', description: 'رقم طلب معيّن (اختياري)' },
      },
    },
  },
];

export const HOW_TO_LINK_AR =
  'عشان أقدر أشوف طلباتك: ادخل حسابك على مونترا من صفحة "حسابي"، اضغط "ربط واتساب"، وابعت الكود اللي هيظهرلك هنا في الشات.';

const MAX_ORDERS = 5;

/** The per-chat tools behind the WhatsApp tool declarations. */
export interface WhatsAppChatTools extends ChannelTools {
  /** Cart links built during this turn, newest last. */
  cartLinks: string[];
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

  /** Keeps a photo the linked customer sent, so a quote request / technician job can attach it. Never throws. */
  async rememberPhoto(chatId: string, image: { mimeType: string; data: string }): Promise<void> {
    const market = this.marketTools();
    if (!market) return;
    const customer = await this.link.customerForChat(chatId).catch(() => null);
    await market.rememberPhoto(chatId, customer, image);
  }

  forChat(chatId: string): WhatsAppChatTools {
    const cartLinks: string[] = [];
    const market = this.marketTools()?.forChat(chatId, () => this.link.customerForChat(chatId), this.env.clientUrl) ?? null;
    return {
      declarations: market ? [...WHATSAPP_TOOL_DECLARATIONS, ...market.declarations] : WHATSAPP_TOOL_DECLARATIONS,
      cartLinks,
      execute: async (name: string, args: any) => {
        if (market && MARKET_CHAT_TOOL_NAMES.has(name)) return market.execute(name, args);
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
    const customer = await this.link.customerForChat(chatId);
    if (!customer) return { linked: false, howToLink: HOW_TO_LINK_AR };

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
