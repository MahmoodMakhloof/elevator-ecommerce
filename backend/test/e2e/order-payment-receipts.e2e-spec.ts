import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { uploadReceipt } from '../helpers/receipt.helper';
import { createItem, createListing, createSection } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Offline payment receipts (e2e) — proves the whole online-payment removal
 * end to end against a real DB, not the mocked-Prisma unit tests:
 *
 *   customer places a BANK_TRANSFER order -> order held (depositStatus
 *   PENDING, no supplier committed) -> customer POSTs a receipt URL ->
 *   RECEIPT_SUBMITTED -> admin PATCHes CONFIRM -> sub-orders created, and
 *   for a full-total transfer the order also goes paymentStatus PAID.
 *
 * There is no online payment gateway anywhere in this flow: only an admin
 * ever moves a receipt out of RECEIPT_SUBMITTED.
 */
describe('Order payment receipts (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let trader: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    // Orders must resolve a destination section (governorate coverage); this
    // name-matches the shippingAddress.governorate used below.
    await createSection(prisma, { name: 'Cairo' });
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Item + ACTIVE listing owned by `trader`, in stock. */
  const seedSellableItem = async () => {
    const item = await createItem(prisma);
    await createListing(prisma, {
      itemId: item.id,
      supplierId: trader.traderProfileId!,
      supplierPrice: 500,
      stock: 100,
    });
    return item;
  };

  const shippingAddress = { name: 'Buyer', phone: '01000000000', street: '1 Test St', city: 'Cairo', governorate: 'Cairo' };

  /** Places a FULL bank-transfer order for `customer` and returns its id. */
  const placeFullBankTransferOrder = async (customer: TestActor, itemId: string) => {
    const res = await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({
        items: [{ itemId, quantity: 1 }],
        paymentMethod: 'BANK_TRANSFER',
        bankTransferAmount: 'FULL',
        shippingAddress,
      });
    expect(res.status).toBe(201);
    expect(res.body.companyAccount).toBeDefined();
    expect(res.body.order.depositStatus).toBe('PENDING');
    expect(res.body.order.status).toBe('PENDING');
    return res.body.order.id as string;
  };

  // A well-formed receipt path stands for "a receipt this customer uploaded":
  // only the uploader can attach one, so it is uploaded for real and the
  // stored (server-built) URL is remembered under the placeholder.
  const uploaded = new Map<string, string>();
  const stored = (placeholder: string) => uploaded.get(placeholder);
  const submitReceipt = (customer: TestActor, orderId: string, receiptUrl: string, reference?: string) => {
    const run = (async () => {
      let url = receiptUrl;
      if (/^\/api\/v1\/files\/receipts\/\d+-[a-f0-9]+\.png$/.test(receiptUrl)) {
        url = await uploadReceipt(app, customer);
        uploaded.set(receiptUrl, url);
      }
      return http()
        .post(`${P}/orders/${orderId}/payment-receipt`)
        .set(auth(customer))
        .send(reference ? { receiptUrl: url, reference } : { receiptUrl: url });
    })();
    return {
      expect: (status: number) =>
        run.then((res) => {
          expect(res.status).toBe(status);
          return res;
        }),
      then: (ok: (r: any) => any, fail?: (e: any) => any) => run.then(ok, fail),
    };
  };

  it('rejects executable receipt URLs', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();
    const orderId = await placeFullBankTransferOrder(customer, item.id);
    await submitReceipt(customer, orderId, 'javascript:alert(1)').expect(400);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.depositStatus).toBe('PENDING');
    expect(order.paymentReceiptUrl).toBeNull();
  });

  it('does not release a cancelled order after receiving an offline payment', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();
    const orderId = await placeFullBankTransferOrder(customer, item.id);
    await prisma.order.update({ where: { id: orderId }, data: { status: 'CANCELLED' } });
    await submitReceipt(customer, orderId, 'https://example.com/receipt.png').expect(400);
    await http().patch(`${P}/orders/${orderId}/deposit`).set(auth(admin)).send({ action: 'CONFIRM' }).expect(400);
    expect(await prisma.subOrder.count({ where: { orderId } })).toBe(0);
    const queue = await http().get(`${P}/orders/pending-deposit`).set(auth(admin)).expect(200);
    expect(queue.body.map((order: any) => order.id)).not.toContain(orderId);
  });

  /**
   * The customer-facing "voice" of this feature is a Notification row. The
   * create() calls behind submitPaymentReceipt / settleDeposit(REJECT) /
   * releasePaidOrder are wrapped in try/catch and only logged on failure, so
   * an invalid `type` (e.g. the old `"ORDER"`, not a NotificationType member)
   * silently drops the notification while every HTTP assertion above still
   * passes. Look the row up by its exact title so a bad `type` value (which
   * makes the Prisma write throw before any row exists) is caught here.
   */
  const findNotification = (userId: string, title: string) =>
    prisma.notification.findFirst({ where: { userId, title }, orderBy: { createdAt: 'desc' } });

  it('full bank transfer: place -> upload -> admin confirm -> order confirmed and paid', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();

    const orderId = await placeFullBankTransferOrder(customer, item.id);

    // No supplier is committed yet while the transfer is unverified.
    expect(await prisma.subOrder.count({ where: { orderId } })).toBe(0);

    const receipt = await submitReceipt(customer, orderId, '/api/v1/files/receipts/1700000000001-aa11bb.png', 'TRX-1');
    expect(receipt.status).toBe(201);

    const afterSubmit = await prisma.order.findUnique({ where: { id: orderId } });
    expect(afterSubmit?.depositStatus).toBe('RECEIPT_SUBMITTED');
    expect(afterSubmit?.paymentReceiptUrl).toBe(stored('/api/v1/files/receipts/1700000000001-aa11bb.png'));
    expect(afterSubmit?.paymentReceiptRef).toBe('TRX-1');

    // The customer was actually told we received the receipt — not just that
    // the HTTP call succeeded. This is the assertion that fails silently if
    // NotificationsService.create() is given an invalid `type`.
    const submittedNotif = await findNotification(customer.id, 'تم استلام إيصال التحويل');
    expect(submittedNotif).not.toBeNull();
    expect(submittedNotif?.type).toBe('SYSTEM_ALERT');

    // Order shows up in the admin's pending-deposit queue while awaiting review.
    const queue = await http()
      .get(`${P}/orders/pending-deposit`)
      .set(auth(admin));
    expect(queue.status).toBe(200);
    expect(queue.body.map((o: any) => o.id)).toContain(orderId);

    const settle = await http()
      .patch(`${P}/orders/${orderId}/deposit`)
      .set(auth(admin))
      .send({ action: 'CONFIRM' });
    expect(settle.status).toBe(200);

    const after = await http()
      .get(`${P}/orders/${orderId}`)
      .set(auth(customer));
    expect(after.status).toBe(200);
    // settleDeposit sets status CONFIRMED, but releasing fulfillment force-
    // assigns sub-orders synchronously and can advance status further (e.g.
    // to PROCESSING) within the same request — see the same caveat in
    // fake-order-protection.e2e-spec.ts. What must hold is that it left
    // PENDING and that the transfer settled the payment outright.
    expect(after.body.status).not.toBe('PENDING');
    expect(after.body.paymentStatus).toBe('PAID');
    expect(after.body.depositStatus).toBe('CONFIRMED');

    // Fulfillment released now that the transfer is confirmed.
    expect(await prisma.subOrder.count({ where: { orderId } })).toBeGreaterThan(0);

    // The money actually arrived — the customer must be told, via
    // releasePaidOrder's own notification (not the generic "deposit
    // settled" one settleDeposit sends for every action).
    const confirmedNotif = await findNotification(customer.id, 'تم تأكيد الدفع');
    expect(confirmedNotif).not.toBeNull();
    expect(confirmedNotif?.type).toBe('PAYMENT_RECEIVED');
  });

  it('rejected receipt returns the order to PENDING and can be resubmitted', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();

    const orderId = await placeFullBankTransferOrder(customer, item.id);
    const receipt = await submitReceipt(customer, orderId, '/api/v1/files/receipts/1700000000001-aa11bb.png');
    expect(receipt.status).toBe(201);

    const reject = await http()
      .patch(`${P}/orders/${orderId}/deposit`)
      .set(auth(admin))
      .send({ action: 'REJECT', reason: 'الإيصال غير واضح' });
    expect(reject.status).toBe(200);

    const rejected = await http()
      .get(`${P}/orders/${orderId}`)
      .set(auth(customer));
    expect(rejected.status).toBe(200);
    expect(rejected.body.depositStatus).toBe('PENDING');
    expect(rejected.body.paymentReceiptRejectedReason).toBe('الإيصال غير واضح');
    expect(rejected.body.paymentReceiptUrl).toBeNull();

    // The customer was actually told the receipt was rejected and why.
    const rejectedNotif = await findNotification(customer.id, 'لم يتم تأكيد إيصال التحويل');
    expect(rejectedNotif).not.toBeNull();
    expect(rejectedNotif?.type).toBe('SYSTEM_ALERT');
    expect(rejectedNotif?.message).toContain('الإيصال غير واضح');

    // No supplier was ever committed across the reject.
    expect(await prisma.subOrder.count({ where: { orderId } })).toBe(0);

    const resubmit = await submitReceipt(customer, orderId, '/api/v1/files/receipts/1700000000002-cc22dd.png');
    expect(resubmit.status).toBe(201);

    const afterResubmit = await prisma.order.findUnique({ where: { id: orderId } });
    expect(afterResubmit?.depositStatus).toBe('RECEIPT_SUBMITTED');
    expect(afterResubmit?.paymentReceiptUrl).toBe(stored('/api/v1/files/receipts/1700000000002-cc22dd.png'));
    expect(afterResubmit?.paymentReceiptRejectedReason).toBeNull();
  });

  it('REJECT without a reason is rejected with 400', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();
    const orderId = await placeFullBankTransferOrder(customer, item.id);
    await submitReceipt(customer, orderId, '/api/v1/files/receipts/1700000000001-aa11bb.png');

    const res = await http()
      .patch(`${P}/orders/${orderId}/deposit`)
      .set(auth(admin))
      .send({ action: 'REJECT' });
    expect(res.status).toBe(400);
  });

  it('an unrecognized or absent deposit action 400s', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();
    const orderId = await placeFullBankTransferOrder(customer, item.id);

    const bogus = await http()
      .patch(`${P}/orders/${orderId}/deposit`)
      .set(auth(admin))
      .send({ action: 'APPROVE' });
    expect(bogus.status).toBe(400);

    const absent = await http()
      .patch(`${P}/orders/${orderId}/deposit`)
      .set(auth(admin))
      .send({});
    expect(absent.status).toBe(400);
  });

  it('a customer cannot settle their own order', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();
    const orderId = await placeFullBankTransferOrder(customer, item.id);
    await submitReceipt(customer, orderId, '/api/v1/files/receipts/1700000000001-aa11bb.png');

    const res = await http()
      .patch(`${P}/orders/${orderId}/deposit`)
      .set(auth(customer))
      .send({ action: 'CONFIRM' });
    expect(res.status).toBe(403);
  });

  it('a trader cannot settle an order', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();
    const orderId = await placeFullBankTransferOrder(customer, item.id);
    await submitReceipt(customer, orderId, '/api/v1/files/receipts/1700000000001-aa11bb.png');

    const res = await http()
      .patch(`${P}/orders/${orderId}/deposit`)
      .set(auth(trader))
      .send({ action: 'CONFIRM' });
    expect(res.status).toBe(403);
  });

  it("a customer cannot attach a receipt to someone else's order", async () => {
    const owner = await createActor(app, 'CUSTOMER');
    const otherCustomer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();
    const orderId = await placeFullBankTransferOrder(owner, item.id);

    const res = await submitReceipt(otherCustomer, orderId, '/api/v1/files/receipts/1700000000001-aa11bb.png');
    expect(res.status).toBe(404);
  });

  it('rejects CARD as a payment method', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();

    const res = await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({
        items: [{ itemId: item.id, quantity: 1 }],
        paymentMethod: 'CARD',
        shippingAddress,
      });
    expect(res.status).toBe(400);
  });

  it('rejects cash on delivery at checkout', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();
    const res = await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({ items: [{ itemId: item.id, quantity: 1 }], paymentMethod: 'CASH_ON_DELIVERY', bankTransferAmount: 'FULL', shippingAddress });
    expect(res.status).toBe(400);
  });
});
