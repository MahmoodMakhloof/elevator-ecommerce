import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { uploadReceipt } from '../helpers/receipt.helper';
import { createItem, createListing, createSection } from '../helpers/fixtures';
import { TEST_SHIPPING_ADDRESS, confirmOrderPayment, postOrder } from '../helpers/orders.helper';

const P = '/api/v1';
const BANK = {
  bankName: 'بنك مصر',
  accountName: 'Montra Lift',
  accountNumber: '1234567890',
  iban: 'EG380003000123456789012345',
  instapay: 'montra@instapay',
  instapayLink: 'https://ipn.eg/S/montra/instapay/AbC123',
};

/**
 * No cash on delivery (2026-09-26). Every order is a transfer to the platform:
 * the whole total, or a deposit with the balance paid in cash at the door.
 * Walks both through to PAID and proves the supplier's dues are booked once,
 * net of the deposit share the platform already holds.
 */
describe('Prepaid orders (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let trader: TestActor;

  const http = () => request(app.getHttpServer());
  const setPolicy = (key: string, value: number) =>
    prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: String(value) },
      update: { value: String(value) },
    });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    await createSection(prisma, { name: 'Cairo' });
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
    await http()
      .patch(`${P}/admin/settings`)
      .set(auth(admin))
      .send([{ key: 'platform_bank_details', value: JSON.stringify(BANK) }])
      .expect(200);
    await setPolicy('order_deposit_enabled', 1);
    await setPolicy('order_deposit_percent', 0.25);
  });

  afterAll(async () => {
    await app.close();
  });

  const listed = async (supplierPrice = 20000) => {
    const item = await createItem(prisma);
    await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice, stock: 10 });
    return item;
  };

  const adminStatus = (subOrderId: string, status: string) =>
    http().post(`${P}/sub-orders/${subOrderId}/admin-status`).set(auth(admin)).send({ status });

  it('anonymous visitors read the same payment options checkout and the bots use', async () => {
    const res = await http().get(`${P}/public/payment-options`).expect(200);
    expect(res.body).toMatchObject({
      depositEnabled: true,
      depositPercent: 0.25,
      bank: { accountNumber: BANK.accountNumber, instapayLink: BANK.instapayLink, isConfigured: true },
    });
  });

  it('refuses cash on delivery', async () => {
    const item = await listed();
    const res = await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({
        items: [{ itemId: item.id, quantity: 1 }],
        paymentMethod: 'CASH_ON_DELIVERY',
        bankTransferAmount: 'FULL',
        shippingAddress: TEST_SHIPPING_ADDRESS,
      });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.message)).toContain('الدفع عند الاستلام غير متاح');
  });

  it('DEPOSIT: receipt → admin confirm → deliver → PAID, dues accrued exactly once', async () => {
    const item = await listed(20000);
    const placed = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'DEPOSIT' });
    expect(placed.status).toBe(201);
    const order = placed.body.order;
    expect(order.status).toBe('PENDING');
    expect(order.depositStatus).toBe('PENDING');
    expect(Number(order.depositPercent)).toBe(0.25);
    expect(Number(order.depositAmount)).toBe(Math.round(Number(order.total) * 0.25));
    expect(placed.body.deposit.balance).toBeCloseTo(Number(order.total) - Number(order.depositAmount), 2);
    expect(placed.body.companyAccount.instapayLink).toBe(BANK.instapayLink);
    expect(await prisma.subOrder.count({ where: { orderId: order.id } })).toBe(0);

    await http()
      .post(`${P}/orders/${order.id}/payment-receipt`)
      .set(auth(customer))
      .send({ receiptUrl: await uploadReceipt(app, customer), reference: 'TRX-1' })
      .expect(201);
    await confirmOrderPayment(app, admin, order.id);

    const confirmed = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(confirmed.depositStatus).toBe('CONFIRMED');
    expect(confirmed.paymentStatus).toBe('PENDING'); // the balance is still due at the door

    const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: order.id } });
    expect(sub.traderId).toBe(trader.traderProfileId);

    await adminStatus(sub.id, 'SHIPPED').expect(201);
    await adminStatus(sub.id, 'DELIVERED').expect(201);
    await adminStatus(sub.id, 'DELIVERED').expect(400); // no second delivery, no second accrual

    const delivered = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(delivered.paymentStatus).toBe('PAID');

    const records = await prisma.commissionRecord.findMany({ where: { subOrderId: sub.id } });
    expect(records).toHaveLength(1);
    const deliveredSub = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(Number(records[0].margin)).toBe(Number(deliveredSub.adminMargin));

    const entries = await prisma.commissionLedgerEntry.findMany({ where: { commissionRecordId: records[0].id } });
    expect(entries.filter((e) => e.entryType === 'ACCRUED')).toHaveLength(1);
    const heldEntries = entries.filter((e) => e.entryType === 'DEPOSIT_PAYABLE');
    expect(heldEntries).toHaveLength(1);
    const held = Math.abs(Number(heldEntries[0].amount));
    expect(held).toBeGreaterThan(0);
    expect(held).toBeLessThanOrEqual(Number(delivered.depositAmount));
    // The platform already holds its cut when the deposit share covers the dues.
    expect(records[0].status).toBe(held >= Number(records[0].margin) ? 'PAID' : 'ACCRUED');

    // PAID or not, the supplier is still told to collect the balance at the door.
    const view = await http().get(`${P}/sub-orders/${sub.id}`).set(auth(trader)).expect(200);
    // The amount held is internal; the supplier only learns that the customer paid.
    expect(view.body.supplierView.customerPaidPlatform).toBe(true);
    expect(view.body.supplierView).not.toHaveProperty('depositHeldByPlatform');
    // Exact math, not just "some positive number": the customer-facing total of
    // THIS sub-order (its items + its own shipping cost) minus the deposit
    // share the platform already holds is exactly what's left to collect at
    // the door — proves toCollect isn't silently the full total.
    // The courier also collects this shipment's shipping fee (billed on its
    // own shipping invoice), on top of the product balance.
    const subOrderCustomerTotal = Number(deliveredSub.total) + Number(deliveredSub.shippingCost);
    const fee = Number(deliveredSub.deliveryFee ?? 0);
    expect(view.body.supplierView.amountToCollectFromCustomer).toBeCloseTo(
      subOrderCustomerTotal - held + fee,
      2,
    );
    // This fixture has exactly one sub-order covering the whole order, and the
    // order was repriced from it (assignment happens synchronously on
    // confirm), so the sub-order's customer total equals the order total and
    // the same equality holds at the order level too.
    expect(subOrderCustomerTotal).toBeCloseTo(Number(delivered.total), 2);
    expect(view.body.supplierView.amountToCollectFromCustomer).toBeCloseTo(
      Number(delivered.total) - Number(delivered.depositAmount) + fee,
      2,
    );
  });

  it('FULL: confirm marks it PAID up front and there is nothing to collect at the door', async () => {
    const item = await listed(20000);
    const placed = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'FULL' });
    expect(placed.status).toBe(201);
    expect(Number(placed.body.order.depositPercent)).toBe(1);
    expect(placed.body.deposit.balance).toBe(0);

    await confirmOrderPayment(app, admin, placed.body.order.id);
    const paid = await prisma.order.findUniqueOrThrow({ where: { id: placed.body.order.id } });
    expect(paid.paymentStatus).toBe('PAID');

    const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: paid.id } });
    const view = await http().get(`${P}/sub-orders/${sub.id}`).set(auth(trader)).expect(200);
    expect(view.body.supplierView.amountToCollectFromCustomer).toBe(0);
  });

  it('FULL: confirming the transfer flips the customer invoice to PAID with a paid date', async () => {
    const item = await listed(5000);
    const placed = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'FULL' });
    expect(placed.status).toBe(201);
    const orderId = placed.body.order.id;

    const before = await prisma.invoice.findFirstOrThrow({ where: { orderId, invoiceType: 'CLIENT' } });
    expect(before.status).toBe('ISSUED');

    await confirmOrderPayment(app, admin, orderId);

    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.paymentStatus).toBe('PAID');
    const after = await prisma.invoice.findFirstOrThrow({ where: { orderId, invoiceType: 'CLIENT' } });
    expect(after.id).toBe(before.id);
    expect(after.status).toBe('PAID');
    expect(after.paidAt).not.toBeNull();

    const html = await http().get(`${P}/invoices/${after.id}/html`).set(auth(customer)).expect(200);
    expect(html.text).toContain('مدفوعة');
    expect(html.text).not.toContain('غير مدفوعة');
  });

  it('DEPOSIT: confirming only the deposit leaves the invoice unpaid', async () => {
    const item = await listed(5000);
    const placed = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'DEPOSIT' });
    await confirmOrderPayment(app, admin, placed.body.order.id);
    const inv = await prisma.invoice.findFirstOrThrow({ where: { orderId: placed.body.order.id, invoiceType: 'CLIENT' } });
    expect(inv.status).toBe('ISSUED');
  });

  it('DEPOSIT is refused while deposits are off; FULL still works', async () => {
    await setPolicy('order_deposit_enabled', 0);
    try {
      const item = await listed(5000);
      const deposit = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'DEPOSIT' });
      expect(deposit.status).toBe(400);
      const full = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'FULL' });
      expect(full.status).toBe(201);
    } finally {
      await setPolicy('order_deposit_enabled', 1);
    }
  });
});
