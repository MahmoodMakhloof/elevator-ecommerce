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
