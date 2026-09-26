import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { seedCustomerSubtree, CustomerSubtree, seedTraderSubtree } from '../helpers/purge.fixtures';
import { findDanglingReferences, describeDangling } from '../helpers/dangling.helper';

const P = '/api/v1';

describe('Superadmin purge — user (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let superadmin: TestActor;
  let sub: CustomerSubtree;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    superadmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    sub = await seedCustomerSubtree(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('identifies a user by email, and warns that another trader loses commission history', async () => {
    const res = await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/preview`)
      .set(auth(superadmin))
      .send({ kind: 'USER', id: sub.customerId, mode: 'PURGE' })
      .expect(201);

    expect(res.body.targetLabel).toContain('purge-buyer-');
    expect(res.body.counts.orders).toBe(1);
    expect(res.body.counts.wallets).toBe(1);
    // The customer's service request (and its money/PII) must be visible on
    // the preview the superadmin confirms before an irreversible purge.
    expect(res.body.counts.serviceRequests).toBe(1);

    // Deleting this customer's order destroys the supplying trader's
    // commission record and its ledger entry. That is somebody else's
    // financial history, so it has to be said out loud before it happens.
    const codes = res.body.blockers.map((b: any) => b.code);
    expect(codes).toContain('FOREIGN_COMMISSION_HISTORY');
  });

  it('refuses a user who is a trader, pointing at the target that handles them', async () => {
    const traderSub = await seedTraderSubtree(prisma);

    const res = await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/preview`)
      .set(auth(superadmin))
      .send({ kind: 'USER', id: traderSub.traderUserId, mode: 'PURGE' })
      .expect(400);

    expect(res.body.message).toMatch(/TRADER/);
  });

  it('purges the customer leaving no dangling reference in ANY table', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: sub.customerId } });

    const before = await findDanglingReferences(prisma, sub.ownedIds);
    expect(before.length).toBeGreaterThan(5);

    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/execute`)
      .set(auth(superadmin))
      .send({
        kind: 'USER',
        id: sub.customerId,
        mode: 'PURGE',
        force: true,
        confirmationText: user.email,
      })
      .expect(201);

    const dangling = await findDanglingReferences(prisma, sub.ownedIds);
    expect(
      dangling.length === 0 ? '' : `dangling references remain: ${describeDangling(dangling)}`,
    ).toBe('');
  });

  it('leaves the supplying trader and the confirming admin untouched', async () => {
    expect(
      await prisma.traderProfile.findUnique({ where: { id: sub.supplierTraderId } }),
    ).not.toBeNull();
    expect(await prisma.user.findUnique({ where: { id: sub.adminId } })).not.toBeNull();
  });
});

describe('Superadmin purge — a staff user who acted on other people’s records (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let superadmin: TestActor;
  let sub: CustomerSubtree;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    superadmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    sub = await seedCustomerSubtree(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses to purge an ACTIVE admin — they must be deactivated first', async () => {
    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/preview`)
      .set(auth(superadmin))
      .send({ kind: 'USER', id: sub.adminId, mode: 'PURGE' })
      .expect(400);
  });

  it('refuses to purge a superadmin (including yourself)', async () => {
    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/preview`)
      .set(auth(superadmin))
      .send({ kind: 'USER', id: superadmin.id, mode: 'PURGE' })
      .expect(400);
  });

  it('warns that this user is named in an audit trail on records that will survive', async () => {
    // Admins are deactivated under Superadmin → Admins before a purge.
    await prisma.user.update({ where: { id: sub.adminId }, data: { isActive: false } });

    const res = await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/preview`)
      .set(auth(superadmin))
      .send({ kind: 'USER', id: sub.adminId, mode: 'PURGE' })
      .expect(201);

    const warn = res.body.blockers.find((b: any) => b.code === 'ACTOR_AUDIT_TRAIL');
    expect(warn).toBeDefined();
    expect(warn.severity).toBe('WARN');
    // One wallet transaction they created, one deposit movement they performed.
    expect(warn.count).toBe(2);
  });

  it('releases the nullable audit references and keeps the non-nullable ones on purpose', async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { id: sub.adminId } });

    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/execute`)
      .set(auth(superadmin))
      .send({
        kind: 'USER',
        id: sub.adminId,
        mode: 'PURGE',
        force: true,
        confirmationText: admin.email,
      })
      .expect(201);

    expect(await prisma.user.findUnique({ where: { id: sub.adminId } })).toBeNull();

    // Nullable audit columns are released: nothing is left pointing at a ghost.
    const order = await prisma.order.findUniqueOrThrow({ where: { id: sub.orderId } });
    expect(order.depositConfirmedBy).toBeNull();
    const topup = await prisma.walletTopup.findFirstOrThrow({ where: { walletId: sub.walletId } });
    expect(topup.reviewedById).toBeNull();

    // These two are non-null with no foreign key. They record WHO moved money
    // on somebody else's order, and that record is the point — blanking it
    // would quietly rewrite a financial audit trail. The id is kept, and the
    // preview warned about it.
    const walletTx = await prisma.walletTransaction.findFirstOrThrow({
      where: { walletId: sub.walletId },
    });
    expect(walletTx.createdById).toBe(sub.adminId);
    const deposit = await prisma.depositTransaction.findFirstOrThrow({
      where: { cabinOrderId: sub.cabinOrderId },
    });
    expect(deposit.performedById).toBe(sub.adminId);
  });

  it("leaves the customer's own records untouched", async () => {
    expect(await prisma.user.findUnique({ where: { id: sub.customerId } })).not.toBeNull();
    expect(await prisma.order.findUnique({ where: { id: sub.orderId } })).not.toBeNull();
  });
});
