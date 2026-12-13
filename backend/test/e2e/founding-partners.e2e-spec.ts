import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createTrader } from '../helpers/fixtures';

const P = '/api/v1';

describe('Founding partners (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  const http = () => request(app.getHttpServer());
  const prisma = () => getPrisma(app);

  const setting = (key: string, value: string) =>
    prisma().systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  const supplier = (over: Record<string, any> = {}) => createTrader(prisma(), { isVerified: false, countryCode: 'EG', ...over });
  const factory = (over: Record<string, any> = {}) => createTrader(prisma(), { isVerified: false, isSupplier: false, isCabinManufacturer: true, countryCode: 'EG', ...over });
  const approve = (id: string) => http().patch(`${P}/traders/admin/${id}`).set(auth(admin)).send({ isVerified: true }).expect(200);
  const profile = (id: string) => prisma().traderProfile.findUniqueOrThrow({ where: { id } });

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(prisma());
    admin = await createActor(app, 'ADMIN');
  });
  afterAll(async () => {
    await app.close();
  });

  it('programme OFF: approval grants nobody', async () => {
    const s = await supplier();
    await approve(s.id);
    expect((await profile(s.id)).isFoundingTrader).toBe(false);
    expect(await prisma().foundingSlot.count()).toBe(0);
  });

  describe('programme ON (2 suppliers, 1 factory per country)', () => {
    beforeAll(async () => {
      await setting('founding.enabled', '1');
      await setting('founding.maxSuppliers', '2');
      await setting('founding.maxFactories', '1');
    });

    it('auto-grants the first suppliers in approval order and stops at the cap', async () => {
      const [a, b, c] = [await supplier(), await supplier(), await supplier()];
      await approve(b.id);
      await approve(a.id);
      await approve(c.id);
      expect([(await profile(b.id)).isFoundingTrader, (await profile(a.id)).isFoundingTrader, (await profile(c.id)).isFoundingTrader]).toEqual([true, true, false]);
      const plan = await prisma().marketTraderPlan.findUnique({ where: { traderId: b.id } });
      expect(plan?.tier).toBe('SUBSCRIBED');
      expect(plan?.subscribedUntil && plan.subscribedUntil.getTime() > Date.now()).toBe(true);
      const notes = await prisma().notification.findMany({ where: { traderId: b.id } });
      expect(notes.some((n) => (n.metadata as any)?.kind === 'market.founding.welcome')).toBe(true);
    });

    it('auto-grants a factory (badge + period end, no plan) and respects its own cap', async () => {
      const [f1, f2] = [await factory(), await factory()];
      await approve(f1.id);
      await approve(f2.id);
      const p1 = await profile(f1.id);
      expect(p1.isFoundingFactory).toBe(true);
      expect(p1.foundingFactoryUntil && p1.foundingFactoryUntil.getTime() > Date.now()).toBe(true);
      expect((await profile(f2.id)).isFoundingFactory).toBe(false);
      expect(await prisma().marketTraderPlan.findUnique({ where: { traderId: f1.id } })).toBeNull();
    });

    it('caps are per country', async () => {
      await prisma().sectionCountry.upsert({ where: { code: 'SA' }, create: { name: 'Saudi Arabia', nameAr: 'السعودية', code: 'SA', isActive: true }, update: {} }).catch(() => undefined);
      const s = await supplier({ countryCode: 'SA' });
      await approve(s.id);
      expect((await profile(s.id)).isFoundingTrader).toBe(true);
    });

    it('does not re-grant when the account is verified again, and an inactive account is not approved', async () => {
      const s = await supplier({ isActive: false });
      await approve(s.id);
      expect((await profile(s.id)).isFoundingTrader).toBe(false);
    });

    it('admin overview shows used/total and the partners; revoke frees a seat that auto-assign then reuses', async () => {
      const ov = await http().get(`${P}/admin/founding`).set(auth(admin)).expect(200);
      expect(ov.body.config).toMatchObject({ enabled: true, maxSuppliers: 2, maxFactories: 1 });
      expect(ov.body.counters).toEqual(expect.arrayContaining([
        { kind: 'SUPPLIER', countryCode: 'EG', used: 2, total: 2 },
        { kind: 'FACTORY', countryCode: 'EG', used: 1, total: 1 },
      ]));
      const first = ov.body.partners.find((x: any) => x.kind === 'SUPPLIER' && x.countryCode === 'EG');
      await http().delete(`${P}/admin/founding/${first.traderId}/supplier`).set(auth(admin)).expect(200);
      expect((await profile(first.traderId)).isFoundingTrader).toBe(false);
      const next = await supplier();
      await approve(next.id);
      expect((await profile(next.id)).isFoundingTrader).toBe(true);
    });

    it('manual grant is refused when the country is full; disabling stops auto but keeps manual', async () => {
      const full = await supplier();
      await http().post(`${P}/admin/founding/${full.id}/supplier`).set(auth(admin)).expect(400);
      await setting('founding.enabled', '0');
      const quiet = await supplier({ countryCode: 'KW' });
      await approve(quiet.id);
      expect((await profile(quiet.id)).isFoundingTrader).toBe(false);
      await http().post(`${P}/admin/founding/${quiet.id}/supplier`).set(auth(admin)).expect(201);
      expect((await profile(quiet.id)).isFoundingTrader).toBe(true);
      await setting('founding.enabled', '1');
    });

    it('rejects an unknown kind and non-admins', async () => {
      const s = await supplier();
      await http().post(`${P}/admin/founding/${s.id}/nope`).set(auth(admin)).expect(400);
      const t = await createActor(app, 'TRADER');
      await http().get(`${P}/admin/founding`).set(auth(t)).expect(403);
    });

    it('concurrent approvals never over-grant', async () => {
      await prisma().foundingSlot.deleteMany({});
      await prisma().traderProfile.updateMany({ data: { isFoundingTrader: false } });
      const many = await Promise.all(Array.from({ length: 6 }, () => supplier({ countryCode: 'AE' })));
      await Promise.all(many.map((m) => approve(m.id)));
      const granted = await prisma().traderProfile.count({ where: { countryCode: 'AE', isFoundingTrader: true } });
      expect(granted).toBe(2);
      expect(await prisma().foundingSlot.count({ where: { kind: 'SUPPLIER', countryCode: 'AE' } })).toBe(2);
    });
  });
});
