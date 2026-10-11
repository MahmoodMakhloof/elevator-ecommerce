import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createProjectOrder, createReturnableOrder } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Defects found in the follow-up audit (state races and supplier views),
 * against a real MySQL.
 */
describe('Audit follow-ups (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let trader: TestActor;
  let otherTrader: TestActor;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
    otherTrader = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
  });

  it('a line of a cancelled shipment on a DELIVERED order cannot be returned (no refund, no second stock restore)', async () => {
    // Shipment A delivered, shipment B cancelled (its stock already restored):
    // the parent reads DELIVERED because B is inactive.
    const { order } = await createReturnableOrder(prisma, { userId: customer.id, traderId: trader.traderProfileId! });
    const item = await createItem(prisma);
    const cancelledLine = await prisma.orderItem.create({
      data: { orderId: order.id, itemId: item.id, quantity: 2, price: 100, subtotal: 200 },
    });
    const cancelled = await prisma.subOrder.create({
      data: { orderId: order.id, traderId: otherTrader.traderProfileId!, status: 'CANCELLED', total: 200, internalPrice: 160, adminMargin: 40 },
    });
    await prisma.subOrderItem.create({ data: { subOrderId: cancelled.id, orderItemId: cancelledLine.id } });

    const res = await http()
      .post(`${P}/returns`)
      .set(auth(customer))
      .send({ orderId: order.id, reason: 'refund me', items: [{ orderItemId: cancelledLine.id, quantity: 2 }] })
      .expect(400);
    expect(JSON.stringify(res.body)).toMatch(/not associated/);
    expect(await prisma.returnRequest.count({ where: { orderId: order.id } })).toBe(0);
  });

  it('two concurrent cancels of a confirmed project order restore its stock once', async () => {
    const item = await createItem(prisma);
    const po = await createProjectOrder(
      prisma,
      { userId: customer.id, traderId: trader.traderProfileId! },
      [{ itemId: item.id, quantity: 3, unitPrice: 100 }],
    );
    await http().patch(`${P}/trader/project-orders/${po.id}/status`).set(auth(trader)).send({ status: 'CONFIRMED' }).expect(200);
    const confirmedStock = (await prisma.supplierListing.findFirstOrThrow({ where: { itemId: item.id } })).stock;

    const results = await Promise.all([
      http().patch(`${P}/trader/project-orders/${po.id}/status`).set(auth(trader)).send({ status: 'CANCELLED', cancellationReason: 'a' }),
      http().patch(`${P}/trader/project-orders/${po.id}/status`).set(auth(trader)).send({ status: 'CANCELLED', cancellationReason: 'b' }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses[0]).toBe(200);
    expect([400, 409]).toContain(statuses[1]);
    const after = (await prisma.supplierListing.findFirstOrThrow({ where: { itemId: item.id } })).stock;
    expect(after - confirmedStock).toBe(3);
  });

  it("a supplier's shipping invoice and its list never carry the customer's email", async () => {
    const { order, subOrder } = await createReturnableOrder(prisma, { userId: customer.id, traderId: trader.traderProfileId! });
    const inv = await prisma.invoice.create({
      data: {
        invoiceNumber: `SHP-TEST-${Date.now()}`,
        invoiceType: 'SHIPPING',
        orderId: order.id,
        subOrderId: subOrder.id,
        userId: customer.id,
        subtotal: 50,
        total: 50,
        items: [],
        clientName: 'Customer',
      },
    });
    const email = (await prisma.user.findUniqueOrThrow({ where: { id: customer.id } })).email;

    const one = await http().get(`${P}/invoices/${inv.id}`).set(auth(trader)).expect(200);
    expect(JSON.stringify(one.body)).not.toContain(email);
    const html = await http().get(`${P}/invoices/${inv.id}/html`).set(auth(trader)).expect(200);
    expect(html.text).not.toContain(email);
    const list = await http().get(`${P}/invoices`).set(auth(trader)).expect(200);
    expect(JSON.stringify(list.body)).not.toContain(email);
    // The customer still sees their own email on their invoice.
    const mine = await http().get(`${P}/invoices/${inv.id}/html`).set(auth(customer)).expect(200);
    expect(mine.text).toContain(email);
  });
});
