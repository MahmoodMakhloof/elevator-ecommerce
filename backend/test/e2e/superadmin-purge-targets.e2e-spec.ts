import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { seedCustomerSubtree, CustomerSubtree } from '../helpers/purge.fixtures';

const P = '/api/v1';

describe('Superadmin purge — target search (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let superadmin: TestActor;
  let admin: TestActor;
  let sub: CustomerSubtree;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    superadmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    admin = await createActor(app, 'ADMIN');
    sub = await seedCustomerSubtree(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  const search = (kind: string, q = '') =>
    request(app.getHttpServer())
      .get(`${P}/superadmin/purge/targets`)
      .query({ kind, q })
      .set(auth(superadmin));

  it('finds an order by part of its order number, returning the id preview expects', async () => {
    const order = await prisma.order.findUniqueOrThrow({ where: { id: sub.orderId } });
    const res = await search('ORDER', order.orderNumber.slice(-4)).expect(200);

    expect(res.body.map((o: any) => o.id)).toContain(sub.orderId);
    expect(res.body.find((o: any) => o.id === sub.orderId).label).toBe(order.orderNumber);
  });

  it('finds a trader by company name and returns the trader PROFILE id', async () => {
    const trader = await prisma.traderProfile.findUniqueOrThrow({
      where: { id: sub.supplierTraderId },
    });
    const res = await search('TRADER', trader.companyName.slice(0, 5)).expect(200);

    const hit = res.body.find((t: any) => t.id === trader.id);
    expect(hit).toBeDefined();
    expect(hit.label).toBe(trader.companyName);
  });

  it('finds a customer by email but never offers a trader login as a USER', async () => {
    const customer = await prisma.user.findUniqueOrThrow({ where: { id: sub.customerId } });
    const trader = await prisma.traderProfile.findUniqueOrThrow({
      where: { id: sub.supplierTraderId },
    });

    const byEmail = await search('USER', customer.email).expect(200);
    expect(byEmail.body.map((u: any) => u.id)).toContain(customer.id);

    const all = await search('USER').expect(200);
    expect(all.body.map((u: any) => u.id)).not.toContain(trader.userId);
  });

  it('rejects an unknown kind', async () => {
    await search('ITEM').expect(400);
  });

  it('is closed to plain admins', async () => {
    await request(app.getHttpServer())
      .get(`${P}/superadmin/purge/targets`)
      .query({ kind: 'ORDER' })
      .set(auth(admin))
      .expect(403);
  });
});
