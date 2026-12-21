import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/common/configure-app';
import { PrismaService } from '../../src/prisma/prisma.service';
import { LlmService } from '../../src/chat/llm/llm.service';
import { WhatsAppProvider } from '../../src/whatsapp/providers/whatsapp.provider';
import { WhatsAppInboundService } from '../../src/whatsapp/whatsapp-inbound.service';
import { NO_ACCOUNT_YET, WhatsAppBotToolsService } from '../../src/whatsapp/whatsapp-bot-tools';
import { WhatsAppLinkService } from '../../src/whatsapp/whatsapp-link.service';
import { WhatsAppOrderNotifierService } from '../../src/whatsapp/whatsapp-order-notifier.service';
import { CartSharesService } from '../../src/cart-shares/cart-shares.service';
import { FakeWhatsAppProvider } from '../../src/whatsapp/testing/fake-provider';
import { createActor, TestActor } from '../helpers/auth.helper';
import { createItem, createListing, createOrder } from '../helpers/fixtures';
import { truncateAll } from '../helpers/db.helper';
import { META_WA_ENV_KEYS, metaSignature, metaWebhookBody } from '../helpers/meta-webhook.helper';

const P = '/api/v1';
const WA_KEYS = META_WA_ENV_KEYS;
const SECRET = 'e2e-webhook-secret';
const CHAT_A = '201444444444@c.us';
const CHAT_B = '201555555555@c.us';
const CHAT_STRANGER = '201666666666@c.us';

async function boot(overrides: (b: ReturnType<typeof Test.createTestingModule>) => void) {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  overrides(builder);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.init();
  const scheduler = app.get(SchedulerRegistry, { strict: false });
  for (const [, job] of scheduler.getCronJobs()) job.stop();
  for (const name of scheduler.getIntervals()) scheduler.deleteInterval(name);
  return app;
}

const bearer = (a: TestActor) => ({ Authorization: `Bearer ${a.token}` });

describe('WhatsApp ordering (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let provider: FakeWhatsAppProvider;
  let trader: TestActor;
  let customerA: TestActor;
  let customerB: TestActor;
  let seq = 0;
  const saved: Record<string, string | undefined> = {};
  const llmGenerate = jest.fn().mockResolvedValue({ text: 'تمام' });

  let pricedItem: { id: string };
  let unpricedItem: { id: string };
  let inactiveItem: { id: string };

  beforeAll(async () => {
    for (const k of WA_KEYS) saved[k] = process.env[k];
    process.env.WHATSAPP_ENABLED = 'true';
    process.env.META_WA_APP_SECRET = SECRET;
    provider = new FakeWhatsAppProvider();
    app = await boot((b) => {
      b.overrideProvider(WhatsAppProvider).useValue(provider);
      b.overrideProvider(LlmService).useValue({ generate: llmGenerate });
    });
    prisma = app.get(PrismaService);
    await truncateAll(prisma);
    trader = await createActor(app, 'TRADER');
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');

    pricedItem = await createItem(prisma, { nameAr: 'موتور باب', slug: 'موتور-باب-e2e', isActive: true });
    await createListing(prisma, { itemId: pricedItem.id, supplierId: trader.traderProfileId!, supplierPrice: 500 });
    unpricedItem = await createItem(prisma, { nameAr: 'كالون', isActive: true });
    inactiveItem = await createItem(prisma, { nameAr: 'قديم', isActive: false });
    await createListing(prisma, { itemId: inactiveItem.id, supplierId: trader.traderProfileId!, supplierPrice: 300 });
  });

  afterAll(async () => {
    await app.close();
    for (const k of WA_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  const http = () => request(app.getHttpServer());
  const drain = () => app.get(WhatsAppInboundService).drain();

  function signedMessage(from: string, body: string) {
    const payload = metaWebhookBody({ id: `wamid.e2e-${++seq}`, from, text: body });
    return http()
      .post(`${P}/whatsapp/webhook`)
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', metaSignature(payload, SECRET))
      .send(payload);
  }

  async function link(customer: TestActor, chat: string) {
    const code = await http().post(`${P}/client/whatsapp/link-code`).set(bearer(customer)).expect(201);
    expect(code.body.code).toMatch(/^MONTRA-[A-HJKMNP-Z2-9]{8}$/);
    await signedMessage(chat, `ربط حسابي على مونترا ${code.body.code}`).expect(200);
    await drain();
  }

  describe('cart shares', () => {
    it('a valid link shows purchasable items at today’s price and drops the rest', async () => {
      const share = await app
        .get(CartSharesService)
        .create([{ itemId: pricedItem.id, qty: 3 }, { itemId: unpricedItem.id }, { itemId: inactiveItem.id }]);
      expect(share).not.toBeNull();
      expect(share!.droppedCount).toBe(2);

      const res = await http().get(`${P}/client/cart-shares/${share!.token}`).expect(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({ itemId: pricedItem.id, quantity: 3, slug: 'موتور-باب-e2e', nameAr: 'موتور باب' });
      expect(res.body.items[0].price).toBeGreaterThan(0);
      // Never a supplier in a customer-facing payload.
      expect(JSON.stringify(res.body)).not.toMatch(/supplier|trader|Test Co/i);
    });

    it('an item deactivated after the link was made is dropped on read', async () => {
      const other = await createItem(prisma, { nameAr: 'كارت', isActive: true });
      await createListing(prisma, { itemId: other.id, supplierId: trader.traderProfileId!, supplierPrice: 200 });
      const share = await app.get(CartSharesService).create([{ itemId: pricedItem.id }, { itemId: other.id }]);
      await prisma.item.update({ where: { id: other.id }, data: { isActive: false } });
      const res = await http().get(`${P}/client/cart-shares/${share!.token}`).expect(200);
      expect(res.body.items.map((i: any) => i.itemId)).toEqual([pricedItem.id]);
      expect(res.body.droppedCount).toBe(1);
    });

    it('an expired link is 410, an unknown or malformed one 404', async () => {
      const share = await app.get(CartSharesService).create([{ itemId: pricedItem.id }]);
      await prisma.cartShare.update({ where: { id: share!.token }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await http().get(`${P}/client/cart-shares/${share!.token}`).expect(410);
      await http().get(`${P}/client/cart-shares/AAAAAAAAAAAAAAAAAAAAAA`).expect(404);
      await http().get(`${P}/client/cart-shares/nope`).expect(404);
    });

    it('nothing purchasable → no link is created', async () => {
      expect(await app.get(CartSharesService).create([{ itemId: unpricedItem.id }])).toBeNull();
    });

    it('the bot tool returns a link on the configured site', async () => {
      const res: any = await app.get(WhatsAppBotToolsService).buildCartLink({ items: [{ itemId: pricedItem.id, qty: 2 }] });
      expect(res.ok).toBe(true);
      expect(res.url).toMatch(/^https:\/\/montralift\.com\/cart\/share\/[A-Za-z0-9_-]{22}$/);
      const token = res.url.split('/').pop();
      await http().get(`${P}/client/cart-shares/${token}`).expect(200);
    });
  });

  describe('customer link + order lookup isolation', () => {
    let orderA: { id: string; orderNumber: string };
    let orderB: { id: string; orderNumber: string };

    beforeAll(async () => {
      orderA = await createOrder(prisma, { userId: customerA.id, paymentMethod: 'BANK_TRANSFER', depositStatus: 'PENDING', depositPercent: 1 });
      orderB = await createOrder(prisma, { userId: customerB.id, paymentMethod: 'BANK_TRANSFER', depositStatus: 'PENDING', depositPercent: 1 });
    });

    it('the customer card is customer-only and starts unlinked', async () => {
      const res = await http().get(`${P}/client/whatsapp`).set(bearer(customerA)).expect(200);
      expect(res.body).toMatchObject({ available: true, linked: false });
      await http().get(`${P}/client/whatsapp`).set(bearer(trader)).expect(403);
      await http().get(`${P}/client/whatsapp`).expect(401);
    });

    it('a number without an account gets no orders, and asking does not open one', async () => {
      await signedMessage(CHAT_STRANGER, 'طلبي فين؟').expect(200);
      await drain();
      const res: any = await app.get(WhatsAppBotToolsService).getMyOrders(CHAT_STRANGER, { reference: orderA.orderNumber });
      expect(res).toEqual(NO_ACCOUNT_YET);
      const conv = await prisma.whatsAppConversation.findUnique({ where: { chatId: CHAT_STRANGER } });
      expect(await prisma.user.count({ where: { loginPhone: `+${conv!.phone}` } })).toBe(0);
    });

    it('linking by code sees only that customer’s orders', async () => {
      await link(customerA, CHAT_A);
      await link(customerB, CHAT_B);

      const card = await http().get(`${P}/client/whatsapp`).set(bearer(customerA)).expect(200);
      expect(card.body).toMatchObject({ linked: true, notify: true, phone: '201444444444' });

      const tools = app.get(WhatsAppBotToolsService);
      const a: any = await tools.getMyOrders(CHAT_A, {});
      expect(a.orders.map((o: any) => o.reference)).toEqual([orderA.orderNumber]);
      expect(a.orders[0].nextStep).toContain('ارفع إيصال التحويل');

      // Asking for someone else's reference from A's chat finds nothing.
      const cross: any = await tools.getMyOrders(CHAT_A, { reference: orderB.orderNumber });
      expect(cross.orders).toEqual([]);

      const b: any = await tools.getMyOrders(CHAT_B, {});
      expect(b.orders.map((o: any) => o.reference)).toEqual([orderB.orderNumber]);
    });

    it('status changes reach the linked customer once; opt-out stops them', async () => {
      const notifier = app.get(WhatsAppOrderNotifierService);
      await prisma.order.update({ where: { id: orderA.id }, data: { status: 'SHIPPED', depositStatus: 'CONFIRMED', paymentStatus: 'PAID' } });

      expect(await notifier.scan()).toBe(1);
      expect(await notifier.scan()).toBe(0); // idempotent

      const conv = await prisma.whatsAppConversation.findUnique({ where: { chatId: CHAT_A } });
      const notes = await prisma.whatsAppMessage.findMany({ where: { conversationId: conv!.id, kind: 'NOTIFICATION' } });
      expect(notes).toHaveLength(1);
      expect(notes[0]).toMatchObject({ proactive: true, status: 'QUEUED' });
      expect(notes[0].body).toContain(orderA.orderNumber);
      expect(notes[0].body).toContain(`https://montralift.com/orders/${orderA.id}`);

      // Nothing leaked into B's chat.
      const convB = await prisma.whatsAppConversation.findUnique({ where: { chatId: CHAT_B } });
      expect(await prisma.whatsAppMessage.count({ where: { conversationId: convB!.id, kind: 'NOTIFICATION' } })).toBe(0);

      await signedMessage(CHAT_A, 'إيقاف').expect(200);
      await drain();
      const card = await http().get(`${P}/client/whatsapp`).set(bearer(customerA)).expect(200);
      expect(card.body).toMatchObject({ linked: true, notify: false });

      await prisma.order.update({ where: { id: orderA.id }, data: { status: 'DELIVERED' } });
      expect(await notifier.scan()).toBe(0);
    });

    it('without the link, a chat sees only the account that signs in with its own number', async () => {
      await http().delete(`${P}/client/whatsapp`).set(bearer(customerB)).expect(200);
      const res: any = await app.get(WhatsAppBotToolsService).getMyOrders(CHAT_B, {});
      expect(res).toEqual(NO_ACCOUNT_YET);

      const conv = await prisma.whatsAppConversation.findUnique({ where: { chatId: CHAT_B } });
      await prisma.user.update({ where: { id: customerB.id }, data: { loginPhone: `+${conv!.phone}` } });
      const own: any = await app.get(WhatsAppBotToolsService).getMyOrders(CHAT_B, {});
      expect(own.orders.map((o: any) => o.reference)).toEqual([orderB.orderNumber]);
    });

    it('asking for something opens an account for the number once, linked to the chat', async () => {
      const accounts = app.get(WhatsAppLinkService);
      const chat = '201222222222@c.us';
      await signedMessage(chat, 'السلام عليكم').expect(200);
      await drain();
      const first = await accounts.ensureAccountForChat(chat);
      const again = await accounts.ensureAccountForChat(chat);
      expect(again?.id).toBe(first!.id);
      const user = await prisma.user.findUnique({ where: { id: first!.id } });
      expect(user).toMatchObject({ role: 'CUSTOMER', isShadow: true, claimedAt: null, whatsappChatId: chat });
    });
  });
});
