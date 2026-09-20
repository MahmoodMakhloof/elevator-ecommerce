import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { seedCustomerSubtree, CustomerSubtree } from '../helpers/purge.fixtures';
import { findDanglingReferences, describeDangling } from '../helpers/dangling.helper';

const P = '/api/v1';

describe('Superadmin purge — order (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let superadmin: TestActor;
  let sub: CustomerSubtree;
  let orderIds: string[];

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    superadmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    sub = await seedCustomerSubtree(prisma);
    orderIds = [sub.orderId, sub.invoiceId, sub.commissionRecordId, sub.ledgerEntryId];
  });

  afterAll(async () => {
    await app.close();
  });

  it('identifies an order by its order number and counts what hangs off it', async () => {
    const res = await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/preview`)
      .set(auth(superadmin))
      .send({ kind: 'ORDER', id: sub.orderId, mode: 'PURGE' })
      .expect(201);

    expect(res.body.targetLabel).toContain('BUYER-ORD-');
    expect(res.body.counts.invoices).toBe(1);
    expect(res.body.counts.commissionRecords).toBe(1);
    expect(res.body.counts.subOrders).toBe(1);
  });

  it('refuses ANONYMIZE, which has no meaning for an order', async () => {
    const order = await prisma.order.findUniqueOrThrow({ where: { id: sub.orderId } });

    const res = await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/execute`)
      .set(auth(superadmin))
      .send({
        kind: 'ORDER',
        id: sub.orderId,
        mode: 'ANONYMIZE',
        force: true,
        confirmationText: order.orderNumber,
      })
      .expect(400);

    expect(res.body.message).toMatch(/anonymi/i);
    expect(await prisma.order.findUnique({ where: { id: sub.orderId } })).not.toBeNull();
  });

  it('purges the order and its financials, leaving no dangling reference', async () => {
    const order = await prisma.order.findUniqueOrThrow({ where: { id: sub.orderId } });

    expect((await findDanglingReferences(prisma, orderIds)).length).toBeGreaterThan(3);

    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/execute`)
      .set(auth(superadmin))
      .send({
        kind: 'ORDER',
        id: sub.orderId,
        mode: 'PURGE',
        force: true,
        confirmationText: order.orderNumber,
      })
      .expect(201);

    const dangling = await findDanglingReferences(prisma, orderIds);
    expect(
      dangling.length === 0 ? '' : `dangling references remain: ${describeDangling(dangling)}`,
    ).toBe('');
  });

  it('leaves the customer, the trader and the rest of their data standing', async () => {
    expect(await prisma.user.findUnique({ where: { id: sub.customerId } })).not.toBeNull();
    expect(
      await prisma.traderProfile.findUnique({ where: { id: sub.supplierTraderId } }),
    ).not.toBeNull();
    // The customer keeps everything that was not part of this order.
    expect(await prisma.customerWallet.findUnique({ where: { id: sub.walletId } })).not.toBeNull();
    expect(await prisma.cabinOrder.findUnique({ where: { id: sub.cabinOrderId } })).not.toBeNull();
    expect(await prisma.project.findUnique({ where: { id: sub.projectId } })).not.toBeNull();
  });
});
