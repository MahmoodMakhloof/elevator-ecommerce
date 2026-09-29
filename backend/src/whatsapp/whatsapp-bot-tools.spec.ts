import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { readWhatsAppEnv } from './whatsapp.env';
import { HOW_TO_LINK_AR, WHATSAPP_TOOL_DECLARATIONS, WhatsAppBotToolsService } from './whatsapp-bot-tools';

describe('WhatsAppBotToolsService', () => {
  const CHAT = '201111111111@c.us';
  let prisma: ReturnType<typeof createMockPrisma>;
  let shares: { create: jest.Mock };
  let link: { customerForChat: jest.Mock };
  let service: WhatsAppBotToolsService;
  const env = { ...readWhatsAppEnv({}), enabled: true };

  beforeEach(() => {
    prisma = createMockPrisma(['order']);
    shares = { create: jest.fn() };
    link = { customerForChat: jest.fn() };
    service = new WhatsAppBotToolsService(prisma as any, shares as any, link as any, env);
  });

  it('declares exactly the two WhatsApp tools, and no user-id parameter anywhere', () => {
    expect(WHATSAPP_TOOL_DECLARATIONS.map((t) => t.name)).toEqual(['build_cart_link', 'get_my_orders']);
    expect(JSON.stringify(WHATSAPP_TOOL_DECLARATIONS)).not.toMatch(/userId|chatId|phone/);
  });

  describe('get_my_orders', () => {
    it('an unlinked chat gets how-to-link and no order query at all', async () => {
      link.customerForChat.mockResolvedValue(null);
      const res = await service.forChat(CHAT).execute('get_my_orders', {});
      expect(res).toEqual({ linked: false, howToLink: HOW_TO_LINK_AR });
      expect(prisma.order.findMany).not.toHaveBeenCalled();
    });

    it('reads only the linked account, whatever the model passes', async () => {
      link.customerForChat.mockResolvedValue({ id: 'u1', name: 'A' });
      prisma.order.findMany.mockResolvedValue([]);
      await service.forChat(CHAT).execute('get_my_orders', { reference: 'ORD-9', userId: 'u2' });
      expect(link.customerForChat).toHaveBeenCalledWith(CHAT);
      expect(prisma.order.findMany.mock.calls[0][0].where).toEqual({ userId: 'u1', orderNumber: 'ORD-9' });
    });

    it('returns reference, Arabic status, total, next step and our own link', async () => {
      link.customerForChat.mockResolvedValue({ id: 'u1', name: 'A' });
      prisma.order.findMany.mockResolvedValue([
        {
          id: 'o1',
          orderNumber: 'ORD-1',
          status: 'PENDING',
          paymentStatus: 'PENDING',
          paymentMethod: 'BANK_TRANSFER',
          depositStatus: 'PENDING',
          depositPercent: 1,
          depositAmount: 500,
          paymentReceiptRejectedReason: null,
          total: 500,
          createdAt: new Date('2026-09-29T10:00:00Z'),
        },
      ]);
      const res: any = await service.getMyOrders(CHAT, {});
      expect(res.orders).toEqual([
        {
          reference: 'ORD-1',
          status: 'مستني الدفع',
          total: 500,
          placedOn: '2026-09-29',
          nextStep: expect.stringContaining('ارفع إيصال التحويل'),
          link: 'https://montralift.com/orders/o1',
        },
      ]);
      // Never select supplier/trader fields.
      expect(prisma.order.findMany.mock.calls[0][0].select).not.toHaveProperty('traderId');
    });

    it('says so when a reference is not on this account', async () => {
      link.customerForChat.mockResolvedValue({ id: 'u1', name: 'A' });
      prisma.order.findMany.mockResolvedValue([]);
      const res: any = await service.getMyOrders(CHAT, { reference: 'ORD-X' });
      expect(res).toMatchObject({ linked: true, orders: [], note: expect.any(String) });
    });
  });

  describe('build_cart_link', () => {
    it('returns the storefront link and records it for the reply', async () => {
      shares.create.mockResolvedValue({
        token: 'AbCdEfGhIjKlMnOpQrStUv',
        expiresAt: new Date(),
        items: [{ itemId: 'i1', name: 'Motor', nameAr: 'موتور', price: 100, quantity: 2 }],
        droppedCount: 1,
      });
      const tools = service.forChat(CHAT);
      const res: any = await tools.execute('build_cart_link', { items: [{ itemId: 'i1', qty: 2 }, { itemId: 'gone' }] });
      expect(shares.create).toHaveBeenCalledWith([{ itemId: 'i1', qty: 2 }, { itemId: 'gone' }], expect.any(Date));
      expect(res).toMatchObject({
        ok: true,
        url: 'https://montralift.com/cart/share/AbCdEfGhIjKlMnOpQrStUv',
        total: 200,
        droppedCount: 1,
        lines: [{ name: 'موتور', quantity: 2, unitPrice: 100 }],
      });
      expect(tools.cartLinks).toEqual([res.url]);
    });

    it('reports when nothing is orderable', async () => {
      shares.create.mockResolvedValue(null);
      const tools = service.forChat(CHAT);
      expect(await tools.execute('build_cart_link', { items: [] })).toMatchObject({ ok: false });
      expect(tools.cartLinks).toEqual([]);
    });
  });
});
