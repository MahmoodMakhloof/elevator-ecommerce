import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createReturnableOrder } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * The checkout form is stored as the order's shippingAddress, and it carries
 * the customer's email and phone next to the street. Supplier views trimmed
 * `user` down to a name but passed the address JSON through, so the contact
 * data came back nested. Suppliers never see the email; the phone only where
 * delivery needs it (sub-order fulfilment), not on returns, which the
 * platform coordinates.
 */
describe('Supplier view of customer contact data (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let trader: TestActor;
  let otherTrader: TestActor;

  const http = () => request(app.getHttpServer());
  const ADDRESS = {
    fullName: 'Customer Name',
    phone: '01099998888',
    email: 'private.customer@example.com',
    street: '12 Tahrir St',
    city: 'Cairo',
    governorate: 'Cairo',
    postalCode: '11511',
  };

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

  const seeded = () =>
    createReturnableOrder(prisma, {
      userId: customer.id,
      traderId: trader.traderProfileId!,
      shippingAddress: ADDRESS,
    });

  /** Every string anywhere in the body. */
  const strings = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

  it('a return, as the supplier sees it, carries neither the email nor the phone, at any depth', async () => {
    const { order, orderItem } = await seeded();
    const created = await http()
      .post(`${P}/returns`)
      .set(auth(customer))
      .send({ orderId: order.id, reason: 'arrived damaged', items: [{ orderItemId: orderItem.id, quantity: 1 }] })
      .expect(201);
    const returnId = created.body.id ?? created.body.returns?.[0]?.id ?? created.body[0]?.id;
    expect(returnId).toBeDefined();

    const res = await http().get(`${P}/returns/${returnId}`).set(auth(trader)).expect(200);
    const all = strings(res.body);
    expect(all).not.toContain(ADDRESS.email);
    expect(all).not.toContain(ADDRESS.phone);
    // The supplier still gets what pickup paperwork needs.
    expect(res.body.order.shippingAddress).toMatchObject({ street: ADDRESS.street, city: ADDRESS.city, fullName: ADDRESS.fullName });

    const list = await http().get(`${P}/returns/trader`).set(auth(trader)).expect(200);
    expect(strings(list.body)).not.toContain(ADDRESS.email);
    expect(strings(list.body)).not.toContain(ADDRESS.phone);

    // Another supplier sees nothing of it.
    const foreign = await http().get(`${P}/returns/${returnId}`).set(auth(otherTrader));
    expect([403, 404]).toContain(foreign.status);
  });

  it('a sub-order, as its supplier sees it, keeps the delivery phone but never the email', async () => {
    const { subOrder } = await seeded();
    const res = await http().get(`${P}/sub-orders/${subOrder.id}`).set(auth(trader)).expect(200);
    const all = strings(res.body);
    expect(all).not.toContain(ADDRESS.email);
    expect(res.body.order.shippingAddress).toMatchObject({ street: ADDRESS.street, phone: ADDRESS.phone });
    expect(res.body.order.shippingAddress).not.toHaveProperty('email');

    const orders = await http().get(`${P}/orders`).set(auth(trader)).expect(200);
    expect(strings(orders.body)).not.toContain(ADDRESS.email);
  });
});
