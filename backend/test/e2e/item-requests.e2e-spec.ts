import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createSubCategory, createItem } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Item Requests (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;
  let customer: TestActor;
  let categoryId: string;
  let mainCategoryId: string;
  let existingItemId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
    // A sub-category: approving a request creates a real catalog item, which
    // is bound by the same sub-category-only rule as admin item creation.
    const main = await createCategory(prisma);
    mainCategoryId = main.id;
    const category = await createSubCategory(prisma, main.id);
    categoryId = category.id;
    const item = await createItem(prisma, {
      name: 'Gearless Traction Machine',
      brand: 'Montanari',
      categoryId,
    });
    existingItemId = item.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const validBody = () => ({
    name: 'Door Operator VVVF',
    nameAr: 'مشغل أبواب',
    categoryId,
    brand: 'Fermator',
    categoryNote: 'might need a Door Systems category',
  });

  describe('POST /item-requests (trader)', () => {
    it('401 without a token', async () => {
      await http().post(`${P}/item-requests`).send(validBody()).expect(401);
    });

    it('403 for customers and admins', async () => {
      await http().post(`${P}/item-requests`).set(auth(customer)).send(validBody()).expect(403);
      await http().post(`${P}/item-requests`).set(auth(admin)).send(validBody()).expect(403);
    });

    it('400 without a name or category', async () => {
      await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ categoryId })
        .expect(400);
      await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ name: 'X-thing' })
        .expect(400);
    });

    it('400 when both names are blank', async () => {
      await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ categoryId, name: '', nameAr: '   ' })
        .expect(400);
    });

    it('201 with an Arabic name only: the Arabic text is kept as-is (never romanised)', async () => {
      const res = await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ categoryId, name: '', nameAr: 'ماكينة جر بدون تروس' })
        .expect(201);
      expect(res.body.nameAr).toBe('ماكينة جر بدون تروس');
      expect(res.body.name).toBe('ماكينة جر بدون تروس');

      const englishOnly = await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ categoryId, name: 'Door operator' })
        .expect(201);
      expect(englishOnly.body.name).toBe('Door operator');
      expect(englishOnly.body.nameAr).toBeNull();
    });

    it('404 for a non-existent category', async () => {
      await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ ...validBody(), categoryId: NIL })
        .expect(404);
    });

    it('201 creates a PENDING request and an admin notification', async () => {
      const res = await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send(validBody())
        .expect(201);
      expect(res.body.status).toBe('PENDING');
      expect(res.body.supplierId).toBe(traderA.traderProfileId);

      const prisma = getPrisma(app);
      const notif = await prisma.notification.findFirst({
        where: { type: 'ITEM_REQUEST_SUBMITTED', userId: null, traderId: null },
      });
      expect(notif).toBeTruthy();
    });
  });

  describe('GET /item-requests/mine + IDOR', () => {
    it("returns only the caller's requests", async () => {
      const res = await http().get(`${P}/item-requests/mine`).set(auth(traderA)).expect(200);
      expect(res.body.length).toBeGreaterThan(0);
      for (const r of res.body) {
        expect(r.supplierId).toBe(traderA.traderProfileId);
      }

      const resB = await http().get(`${P}/item-requests/mine`).set(auth(traderB)).expect(200);
      expect(resB.body).toHaveLength(0);
    });
  });

  describe('GET /item-requests/similar', () => {
    it('400 for a too-short query', async () => {
      await http().get(`${P}/item-requests/similar?q=a`).set(auth(traderA)).expect(400);
    });

    it('matches by name and by brand', async () => {
      const byName = await http()
        .get(`${P}/item-requests/similar?q=Gearless`)
        .set(auth(traderA))
        .expect(200);
      expect(byName.body.map((i: any) => i.id)).toContain(existingItemId);

      const byBrand = await http()
        .get(`${P}/item-requests/similar?q=Montanari`)
        .set(auth(traderA))
        .expect(200);
      expect(byBrand.body.map((i: any) => i.id)).toContain(existingItemId);
    });
  });

  describe('PATCH /item-requests/:id/cancel', () => {
    let requestId: string;

    beforeAll(async () => {
      const res = await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ ...validBody(), name: 'Cancellable Widget' })
        .expect(201);
      requestId = res.body.id;
    });

    it("403 cancelling another trader's request (IDOR)", async () => {
      await http().patch(`${P}/item-requests/${requestId}/cancel`).set(auth(traderB)).expect(403);
    });

    it('200 cancels own pending request, then 409 on a second cancel', async () => {
      const res = await http()
        .patch(`${P}/item-requests/${requestId}/cancel`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.status).toBe('CANCELLED');

      await http().patch(`${P}/item-requests/${requestId}/cancel`).set(auth(traderA)).expect(409);
    });
  });

  describe('GET /item-requests (admin)', () => {
    it('403 for traders', async () => {
      await http().get(`${P}/item-requests`).set(auth(traderA)).expect(403);
    });

    it('200 lists requests with supplier info, filterable by status', async () => {
      const res = await http()
        .get(`${P}/item-requests?status=PENDING`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.length).toBeGreaterThan(0);
      for (const r of res.body) {
        expect(r.status).toBe('PENDING');
        expect(r.supplier).toBeTruthy();
        expect(r.category).toBeTruthy();
      }
    });
  });

  describe('approve / merge / reject lifecycle', () => {
    const submit = async (name: string) => {
      const res = await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ ...validBody(), name })
        .expect(201);
      return res.body.id as string;
    };

    it('approve: 400 when the resulting item would sit on a main category', async () => {
      // Approving creates a real catalog item, so it is bound by the same
      // sub-category rule as admin item creation — otherwise a trader picking a
      // main category would produce an orphan the storefront cannot browse.
      const id = await submit('Wrongly Categorized Part');
      const res = await http()
        .patch(`${P}/item-requests/${id}/approve`)
        .set(auth(admin))
        .send({ categoryId: mainCategoryId })
        .expect(400);
      expect(res.body.message).toMatch(/sub-category/i);
      // A stable code so the admin portal can show the real reason instead of a
      // generic "action failed".
      expect(res.body.error).toBe('CATEGORY_NOT_LEAF');

      // The request must stay PENDING so the admin can retry with a real sub.
      const prisma = getPrisma(app);
      const still = await prisma.itemRequest.findUnique({ where: { id } });
      expect(still!.status).toBe('PENDING');
    });

    it('approve: creates the Item, links it, notifies the supplier; admin override applied', async () => {
      const id = await submit('Approvable Encoder');
      const res = await http()
        .patch(`${P}/item-requests/${id}/approve`)
        .set(auth(admin))
        .send({ name: 'Encoder (corrected)' })
        .expect(200);

      expect(res.body.status).toBe('APPROVED');
      expect(res.body.resultingItemId).toBeTruthy();

      const prisma = getPrisma(app);
      const item = await prisma.item.findUnique({ where: { id: res.body.resultingItemId } });
      expect(item?.name).toBe('Encoder (corrected)');

      const notif = await prisma.notification.findFirst({
        where: { type: 'ITEM_REQUEST_REVIEWED', traderId: traderA.traderProfileId },
      });
      expect(notif).toBeTruthy();

      // second decision on the same request → 409
      await http()
        .patch(`${P}/item-requests/${id}/reject`)
        .set(auth(admin))
        .send({ reason: 'late' })
        .expect(409);
    });

    it('race: concurrent approve + reject + cancel — exactly one wins, others 409, one Item at most', async () => {
      const id = await submit('Contended Part');
      const prisma = getPrisma(app);
      const itemsBefore = await prisma.item.count();
      const results = await Promise.all([
        http().patch(`${P}/item-requests/${id}/approve`).set(auth(admin)).send({}),
        http().patch(`${P}/item-requests/${id}/approve`).set(auth(admin)).send({}),
        http().patch(`${P}/item-requests/${id}/reject`).set(auth(admin)).send({ reason: 'dup' }),
        http().patch(`${P}/item-requests/${id}/cancel`).set(auth(traderA)),
      ]);
      const codes = results.map((r) => r.status);
      expect(codes.filter((c) => c === 200)).toHaveLength(1);
      expect(codes.filter((c) => c === 409)).toHaveLength(3);
      const final = await prisma.itemRequest.findUnique({ where: { id } });
      const created = (await prisma.item.count()) - itemsBefore;
      expect(created).toBe(final!.status === 'APPROVED' ? 1 : 0);
    });

    it('merge: links to an existing item; 404 for a ghost item', async () => {
      const id = await submit('Mergeable Machine');
      await http()
        .patch(`${P}/item-requests/${id}/merge`)
        .set(auth(admin))
        .send({ itemId: NIL })
        .expect(404);

      const res = await http()
        .patch(`${P}/item-requests/${id}/merge`)
        .set(auth(admin))
        .send({ itemId: existingItemId })
        .expect(200);
      expect(res.body.status).toBe('MERGED');
      expect(res.body.resultingItemId).toBe(existingItemId);
    });

    it('reject: requires a reason and stores it', async () => {
      const id = await submit('Rejectable Gadget');
      await http()
        .patch(`${P}/item-requests/${id}/reject`)
        .set(auth(admin))
        .send({})
        .expect(400);

      const res = await http()
        .patch(`${P}/item-requests/${id}/reject`)
        .set(auth(admin))
        .send({ reason: 'Out of marketplace scope' })
        .expect(200);
      expect(res.body.status).toBe('REJECTED');
      expect(res.body.rejectionReason).toBe('Out of marketplace scope');
    });

    it('admin decision endpoints are 403 for traders', async () => {
      const id = await submit('Forbidden Probe');
      await http()
        .patch(`${P}/item-requests/${id}/approve`)
        .set(auth(traderA))
        .send({})
        .expect(403);
    });
  });
});
