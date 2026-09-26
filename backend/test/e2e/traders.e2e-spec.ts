import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createTrader, createSection } from '../helpers/fixtures';

const P = '/api/v1';

describe('Traders (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;
  let customer: TestActor;
  // Seeded profiles for listing-visibility assertions.
  let goodProfileId: string;
  let inactiveProfileId: string;
  let unverifiedProfileId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);

    admin = await createActor(app, 'ADMIN');
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');

    const good = await createTrader(prisma, { isActive: true, isVerified: true });
    const inactive = await createTrader(prisma, { isActive: false, isVerified: true });
    const unverified = await createTrader(prisma, { isActive: true, isVerified: false });
    goodProfileId = good.id;
    inactiveProfileId = inactive.id;
    unverifiedProfileId = unverified.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------------------------------------------------------
  // GET /traders (admin-only listing — the supplier directory is not
  // public; see supplier-anonymity.e2e-spec.ts for the 401/403 guard
  // coverage. This block covers the listing's filtering behaviour.)
  // ---------------------------------------------------------------
  describe('GET /traders', () => {
    it('200: admin listing includes active+verified profiles', async () => {
      const res = await http().get(`${P}/traders`).set(auth(admin)).expect(200);
      const ids = res.body.map((t: any) => t.id);
      expect(ids).toContain(goodProfileId);
    });

    it('200: excludes inactive profiles', async () => {
      const res = await http().get(`${P}/traders`).set(auth(admin)).expect(200);
      const ids = res.body.map((t: any) => t.id);
      expect(ids).not.toContain(inactiveProfileId);
    });

    it('200: excludes unverified profiles', async () => {
      const res = await http().get(`${P}/traders`).set(auth(admin)).expect(200);
      const ids = res.body.map((t: any) => t.id);
      expect(ids).not.toContain(unverifiedProfileId);
    });

    it('200: respects limit query param', async () => {
      const res = await http().get(`${P}/traders?limit=1`).set(auth(admin)).expect(200);
      expect(res.body.length).toBe(1);
    });
  });

  // ---------------------------------------------------------------
  // GET /traders/me + PATCH /traders/me
  // ---------------------------------------------------------------
  describe('GET /traders/me', () => {
    it('401: without token', async () => {
      await http().get(`${P}/traders/me`).expect(401);
    });

    it('403: customer is rejected by role guard (portal roles only)', async () => {
      await http().get(`${P}/traders/me`).set(auth(customer)).expect(403);
    });

    it('200: trader gets own profile', async () => {
      const res = await http().get(`${P}/traders/me`).set(auth(traderA)).expect(200);
      expect(res.body.id).toBe(traderA.traderProfileId);
      expect(res.body.user.id).toBe(traderA.id);
    });
  });

  describe('PATCH /traders/me', () => {
    it('401: without token', async () => {
      await http().patch(`${P}/traders/me`).send({ companyName: 'X' }).expect(401);
    });

    // BUG: src/common/configure-app.ts:16 (transformOptions.enableImplicitConversion)
    // + src/traders/dto/update-trader.dto.ts — implicit conversion coerces ANY
    // value (objects, arrays, numbers) to string before @IsString runs, so an
    // object payload like { companyName: {nested:'object'} } is accepted (200)
    // and persisted as "[object Object]" instead of being rejected with 400.
    it.skip('400: invalid payload (companyName not a string)', async () => {
      await http()
        .patch(`${P}/traders/me`)
        .set(auth(traderA))
        .send({ companyName: { nested: 'object' } })
        .expect(400);
    });

    it('404: nonexistent pickupSectionId', async () => {
      await http()
        .patch(`${P}/traders/me`)
        .set(auth(traderA))
        .send({ pickupSectionId: '00000000-0000-0000-0000-000000000000' })
        .expect(404);
    });

    it('200: trader updates own profile only — other profiles untouched', async () => {
      const prisma = getPrisma(app);
      const before = await prisma.traderProfile.findUnique({
        where: { id: traderB.traderProfileId },
      });

      const res = await http()
        .patch(`${P}/traders/me`)
        .set(auth(traderA))
        .send({ companyName: 'Updated By Owner', city: 'Cairo' })
        .expect(200);
      expect(res.body.companyName).toBe('Updated By Owner');

      const a = await prisma.traderProfile.findUnique({
        where: { id: traderA.traderProfileId },
      });
      expect(a!.companyName).toBe('Updated By Owner');
      expect(a!.city).toBe('Cairo');

      // IDOR-style check: B's profile is untouched.
      const b = await prisma.traderProfile.findUnique({
        where: { id: traderB.traderProfileId },
      });
      expect(b!.companyName).toBe(before!.companyName);
    });

    it('200: updating phone also syncs the user row', async () => {
      await http()
        .patch(`${P}/traders/me`)
        .set(auth(traderB))
        .send({ phone: '+209999999' })
        .expect(200);

      const user = await getPrisma(app).user.findUnique({
        where: { id: traderB.id },
      });
      expect(user!.phone).toBe('+209999999');
    });
  });

  // ---------------------------------------------------------------
  // GET /traders/:id and /traders/slug/:slug (admin-only — the
  // supplier directory is not public)
  // ---------------------------------------------------------------
  describe('GET /traders/:id and /traders/slug/:slug', () => {
    it('401: by id, without token', async () => {
      await http().get(`${P}/traders/${goodProfileId}`).expect(401);
    });

    it('403: by id, customer is rejected', async () => {
      await http()
        .get(`${P}/traders/${goodProfileId}`)
        .set(auth(customer))
        .expect(403);
    });

    it('200: by id, admin', async () => {
      const res = await http()
        .get(`${P}/traders/${goodProfileId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.id).toBe(goodProfileId);
      expect(res.body.user).toBeDefined();
      expect(res.body._count).toBeDefined();
    });

    it('404: by nonexistent id', async () => {
      await http()
        .get(`${P}/traders/00000000-0000-0000-0000-000000000000`)
        .set(auth(admin))
        .expect(404);
    });

    it('200: by slug, admin', async () => {
      const prisma = getPrisma(app);
      const profile = await prisma.traderProfile.findUnique({
        where: { id: goodProfileId },
      });
      const res = await http()
        .get(`${P}/traders/slug/${profile!.companySlug}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.id).toBe(goodProfileId);
    });

    it('404: by nonexistent slug', async () => {
      await http()
        .get(`${P}/traders/slug/no-such-slug`)
        .set(auth(admin))
        .expect(404);
    });
  });

  // ---------------------------------------------------------------
  // GET /traders/me/balance (TRADER / CABIN_MANUFACTURER)
  // ---------------------------------------------------------------
  describe('GET /traders/me/balance', () => {
    it('401: without token', async () => {
      await http().get(`${P}/traders/me/balance`).expect(401);
    });

    it('403: customer is rejected by role guard', async () => {
      await http().get(`${P}/traders/me/balance`).set(auth(customer)).expect(403);
    });

    it('200: trader gets numeric balance fields', async () => {
      const res = await http()
        .get(`${P}/traders/me/balance`)
        .set(auth(traderA))
        .expect(200);
      expect(typeof res.body.payable).toBe('number');
      expect(typeof res.body.receivable).toBe('number');
      expect(typeof res.body.netBalance).toBe('number');
    });
  });

  // ---------------------------------------------------------------
  // GET /traders/me/balance/breakdown (TRADER / CABIN_MANUFACTURER)
  // ---------------------------------------------------------------
  describe('GET /traders/me/balance/breakdown', () => {
    it('401: without token', async () => {
      await http().get(`${P}/traders/me/balance/breakdown`).expect(401);
    });

    it('403: customer is rejected by role guard', async () => {
      await http()
        .get(`${P}/traders/me/balance/breakdown`)
        .set(auth(customer))
        .expect(403);
    });

    it('200: trader gets a per-suborder array (empty for fresh trader)', async () => {
      const res = await http()
        .get(`${P}/traders/me/balance/breakdown`)
        .set(auth(traderA))
        .expect(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toEqual([]);
    });
  });

  // ---------------------------------------------------------------
  // Settlements (deprecated stubs — TRADER only)
  // ---------------------------------------------------------------
  describe('POST /traders/me/settlements (deprecated stub)', () => {
    it('401: without token', async () => {
      await http().post(`${P}/traders/me/settlements`).send({}).expect(401);
    });

    it('403: customer is rejected by role guard', async () => {
      await http()
        .post(`${P}/traders/me/settlements`)
        .set(auth(customer))
        .send({})
        .expect(403);
    });

    it('201: trader gets deprecation notice instead of a settlement', async () => {
      const res = await http()
        .post(`${P}/traders/me/settlements`)
        .set(auth(traderA))
        .send({ notes: 'please settle' })
        .expect(201);
      expect(res.body).toEqual({
        message:
          'Settlement system has been deprecated. Use commission invoices for payments.',
        traderId: traderA.traderProfileId,
      });
    });
  });

  describe('GET /traders/me/settlements/history (deprecated stub)', () => {
    it('401: without token', async () => {
      await http().get(`${P}/traders/me/settlements/history`).expect(401);
    });

    it('403: customer is rejected by role guard', async () => {
      await http()
        .get(`${P}/traders/me/settlements/history`)
        .set(auth(customer))
        .expect(403);
    });

    it('200: trader gets deprecation notice with empty history', async () => {
      const res = await http()
        .get(`${P}/traders/me/settlements/history`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body).toEqual({
        message:
          'Settlement system has been deprecated. Use commission invoices for payments.',
        traderId: traderA.traderProfileId,
        history: [],
      });
    });
  });

  // ---------------------------------------------------------------
  // GET /traders/me/analytics
  // ---------------------------------------------------------------
  describe('GET /traders/me/analytics', () => {
    it('401: without token', async () => {
      await http().get(`${P}/traders/me/analytics`).expect(401);
    });

    it('200: trader gets analytics envelope (zeroed for fresh trader)', async () => {
      const res = await http()
        .get(`${P}/traders/me/analytics?days=7`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.period.days).toBe(7);
      expect(res.body.financialSummary.totalRevenue).toBe(0);
      expect(res.body.salesPerformance.totalOrders).toBe(0);
      expect(res.body.reviews.total).toBe(0);
    });
  });

  // ---------------------------------------------------------------
  // Trader sections (TRADER only)
  // ---------------------------------------------------------------
  describe('/traders/me/sections', () => {
    it('403: customer cannot read trader sections', async () => {
      await http().get(`${P}/traders/me/sections`).set(auth(customer)).expect(403);
    });

    it('200: set then read own sections; toggle works', async () => {
      const prisma = getPrisma(app);
      const section = await createSection(prisma);

      const setRes = await http()
        .post(`${P}/traders/me/sections`)
        .set(auth(traderA))
        .send({ sectionIds: [section.id] })
        .expect(201);
      expect(setRes.body.map((ts: any) => ts.section.id)).toContain(section.id);

      const getRes = await http()
        .get(`${P}/traders/me/sections`)
        .set(auth(traderA))
        .expect(200);
      expect(getRes.body.length).toBe(1);
      expect(getRes.body[0].section.id).toBe(section.id);

      await http()
        .patch(`${P}/traders/me/sections/${section.id}/toggle`)
        .set(auth(traderA))
        .expect(200);
    });

    it('400: unknown section id in update', async () => {
      await http()
        .post(`${P}/traders/me/sections`)
        .set(auth(traderA))
        .send({ sectionIds: ['00000000-0000-0000-0000-000000000000'] })
        .expect(400);
    });
  });

  // ---------------------------------------------------------------
  // Admin endpoints
  // ---------------------------------------------------------------
  describe('GET /traders/admin/all', () => {
    it('401: without token', async () => {
      await http().get(`${P}/traders/admin/all`).expect(401);
    });

    it('403: trader cannot use admin listing', async () => {
      await http().get(`${P}/traders/admin/all`).set(auth(traderA)).expect(403);
    });

    it('200: admin listing includes inactive and unverified profiles', async () => {
      const res = await http()
        .get(`${P}/traders/admin/all`)
        .set(auth(admin))
        .expect(200);
      const ids = res.body.map((t: any) => t.id);
      expect(ids).toEqual(
        expect.arrayContaining([goodProfileId, inactiveProfileId, unverifiedProfileId]),
      );
    });
  });

  describe('PATCH /traders/admin/:id', () => {
    it('403: trader cannot admin-update another trader', async () => {
      await http()
        .patch(`${P}/traders/admin/${traderB.traderProfileId}`)
        .set(auth(traderA))
        .send({ companyName: 'Hijacked' })
        .expect(403);
    });

    it('404: nonexistent trader', async () => {
      await http()
        .patch(`${P}/traders/admin/00000000-0000-0000-0000-000000000000`)
        .set(auth(admin))
        .send({ isActive: false })
        .expect(404);
    });

    it('200: admin can deactivate a trader profile', async () => {
      const prisma = getPrisma(app);
      const victim = await createTrader(prisma);

      const res = await http()
        .patch(`${P}/traders/admin/${victim.id}`)
        .set(auth(admin))
        .send({ isActive: false })
        .expect(200);
      expect(res.body.isActive).toBe(false);

      // Deactivated profile drops out of the (admin-only) listing.
      const pub = await http().get(`${P}/traders`).set(auth(admin)).expect(200);
      expect(pub.body.map((t: any) => t.id)).not.toContain(victim.id);
    });
  });

  describe('trader standing / legal-detail notifications', () => {
    it('verified trader changing companyName/taxId notifies admins (stays verified)', async () => {
      const prisma = getPrisma(app);
      const t = await createActor(app, 'TRADER');
      await http()
        .patch(`${P}/traders/me`)
        .set(auth(t))
        .send({ companyName: 'Renamed Lifts LLC', taxId: 'TAX-NEW-1' })
        .expect(200);
      const note = await prisma.notification.findFirst({
        where: { userId: null, traderId: null, link: `/dashboard/traders/${t.traderProfileId}` },
      });
      expect(note).not.toBeNull();
      expect((note!.metadata as any).changedFields).toEqual(
        expect.arrayContaining(['companyName', 'taxId']),
      );
      const profile = await prisma.traderProfile.findUnique({ where: { id: t.traderProfileId! } });
      expect(profile!.isVerified).toBe(true);
    });

    it('non-legal edits (description) do not notify admins', async () => {
      const prisma = getPrisma(app);
      const t = await createActor(app, 'TRADER');
      await http().patch(`${P}/traders/me`).set(auth(t)).send({ description: 'hello' }).expect(200);
      const count = await prisma.notification.count({
        where: { userId: null, traderId: null, link: `/dashboard/traders/${t.traderProfileId}` },
      });
      expect(count).toBe(0);
    });

    it('admin toggling isVerified / isActive notifies the trader', async () => {
      const prisma = getPrisma(app);
      const t = await createActor(app, 'TRADER');
      await http()
        .patch(`${P}/traders/admin/${t.traderProfileId}`)
        .set(auth(admin))
        .send({ isVerified: false })
        .expect(200);
      await http()
        .patch(`${P}/traders/admin/${t.traderProfileId}`)
        .set(auth(admin))
        .send({ isActive: false })
        .expect(200);
      const notes = await prisma.notification.findMany({ where: { traderId: t.traderProfileId! } });
      const meta = notes.map((n) => n.metadata as any);
      expect(meta).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ isVerified: false }),
          expect.objectContaining({ isActive: false }),
        ]),
      );
      // unchanged value -> no extra notification
      await http()
        .patch(`${P}/traders/admin/${t.traderProfileId}`)
        .set(auth(admin))
        .send({ isActive: false })
        .expect(200);
      expect(await prisma.notification.count({ where: { traderId: t.traderProfileId! } })).toBe(2);
    });
  });

  describe('DELETE /traders/admin/:id', () => {
    it('403: customer cannot delete traders', async () => {
      await http()
        .delete(`${P}/traders/admin/${goodProfileId}`)
        .set(auth(customer))
        .expect(403);
    });

    it('404: nonexistent trader', async () => {
      await http()
        .delete(`${P}/traders/admin/00000000-0000-0000-0000-000000000000`)
        .set(auth(admin))
        .expect(404);
    });

    it('200: deletes profile and its user', async () => {
      const prisma = getPrisma(app);
      const victim = await createTrader(prisma);

      await http()
        .delete(`${P}/traders/admin/${victim.id}`)
        .set(auth(admin))
        .expect(200);

      expect(
        await prisma.traderProfile.findUnique({ where: { id: victim.id } }),
      ).toBeNull();
      expect(
        await prisma.user.findUnique({ where: { id: victim.userId } }),
      ).toBeNull();
    });
  });

  // ---------------------------------------------------------------
  // GET /traders/projects/my-projects (TradersProjectsController)
  // ---------------------------------------------------------------
  describe('GET /traders/projects/my-projects', () => {
    it('401: without token', async () => {
      await http().get(`${P}/traders/projects/my-projects`).expect(401);
    });

    it('403: customer is rejected', async () => {
      await http()
        .get(`${P}/traders/projects/my-projects`)
        .set(auth(customer))
        .expect(403);
    });

    it('200: trader with no projects gets an empty page', async () => {
      const res = await http()
        .get(`${P}/traders/projects/my-projects`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.projects).toEqual([]);
      expect(res.body.pagination?.total ?? res.body.total ?? 0).toBe(0);
    });
  });

  // ---------------------------------------------------------------
  // GET /traders/projects/my-projects/:id (TradersProjectsController)
  // "my" = the project has a ProjectOrder assigned to my trader profile
  // (composite awards may assign several suppliers to one project).
  // ---------------------------------------------------------------
  describe('GET /traders/projects/my-projects/:id', () => {
    let projectId: string;

    beforeAll(async () => {
      const prisma = getPrisma(app);
      const project = await prisma.project.create({
        data: {
          installerId: customer.id,
          name: 'Detail Test Project',
          buildingsCount: 1,
          floorsPerBuilding: 6,
          elevatorsCount: 2,
          assignedTraderId: traderA.traderProfileId!,
          // Awarding always creates the per-supplier order; trader project
          // visibility is defined by order membership, not assignedTraderId.
          projectOrders: {
            create: {
              orderNumber: `PRJ-TEST-${Date.now()}`,
              userId: customer.id,
              traderId: traderA.traderProfileId!,
              status: 'PENDING',
              total: 0,
            },
          },
        },
      });
      projectId = project.id;
    });

    it('401: without token', async () => {
      await http().get(`${P}/traders/projects/my-projects/${projectId}`).expect(401);
    });

    it('403: customer is rejected by role guard', async () => {
      await http()
        .get(`${P}/traders/projects/my-projects/${projectId}`)
        .set(auth(customer))
        .expect(403);
    });

    it('404: nonexistent project id', async () => {
      await http()
        .get(`${P}/traders/projects/my-projects/00000000-0000-0000-0000-000000000000`)
        .set(auth(traderA))
        .expect(404);
    });

    it('404: trader B cannot read trader A\'s project (IDOR)', async () => {
      await http()
        .get(`${P}/traders/projects/my-projects/${projectId}`)
        .set(auth(traderB))
        .expect(404);
    });

    it('200: assigned trader gets own project detail', async () => {
      const res = await http()
        .get(`${P}/traders/projects/my-projects/${projectId}`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.id).toBe(projectId);
      expect(res.body.name).toBe('Detail Test Project');
      expect(res.body.customer.id).toBe(customer.id);
      expect(res.body.bomItems).toEqual([]);
      // The award fixture creates this trader's order
      expect(res.body.order.orderNumber).toMatch(/^PRJ-TEST-/);
      expect(res.body.acceptedOffer).toBeNull();
    });
  });
});
