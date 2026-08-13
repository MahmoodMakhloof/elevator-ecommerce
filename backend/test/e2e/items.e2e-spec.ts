import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  createCategory,
  createSubCategory,
  createItem,
  createListing,
  createTrader,
} from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Items admin CRUD (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;
  /** A SUB-category — items may only be attached to these. */
  let categoryId: string;
  /** Its parent, used to prove the sub-category rule rejects a main category. */
  let mainCategoryId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
    const main = await createCategory(prisma);
    mainCategoryId = main.id;
    const sub = await createSubCategory(prisma, main.id);
    categoryId = sub.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- Auth matrix (controller is fully ADMIN-gated) ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, (r: request.SuperTest<request.Test>) => request.Test]> = [
      ['GET /items', (r) => r.get(`${P}/items`)],
      ['POST /items', (r) => r.post(`${P}/items`)],
      [`GET /items/:id`, (r) => r.get(`${P}/items/${NIL}`)],
      [`PATCH /items/:id`, (r) => r.patch(`${P}/items/${NIL}`)],
      [`DELETE /items/:id`, (r) => r.delete(`${P}/items/${NIL}`)],
      [`PATCH /items/:id/min-stock`, (r) => r.patch(`${P}/items/${NIL}/min-stock`)],
    ];

    it.each(routes)('%s -> 401 without token', async (_name, mk) => {
      await mk(http() as any).expect(401);
    });

    it.each(routes)('%s -> 403 as TRADER', async (_name, mk) => {
      await mk(http() as any).set(auth(trader)).expect(403);
    });

    it.each(routes)('%s -> 403 as CUSTOMER', async (_name, mk) => {
      await mk(http() as any).set(auth(customer)).expect(403);
    });
  });

  // ---------------- POST /items ----------------

  describe('POST /items', () => {
    it('400: missing name', async () => {
      await http().post(`${P}/items`).set(auth(admin)).send({ categoryId }).expect(400);
    });

    it('400: missing categoryId', async () => {
      await http().post(`${P}/items`).set(auth(admin)).send({ name: 'No Category' }).expect(400);
    });

    it('400: negative minStock', async () => {
      await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Bad MinStock', categoryId, minStock: -1 })
        .expect(400);
    });

    it('404: nonexistent categoryId', async () => {
      await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Ghost Category', categoryId: NIL })
        .expect(404);
    });

    it('201: creates item with defaults, includes category, and logs activity', async () => {
      const res = await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({
          name: 'Traction Motor 7.5kW',
          categoryId,
          brand: 'Montra',
          specifications: { power: '7.5kW' },
          images: ['https://example.com/motor.jpg'],
          weight: 120.5,
        })
        .expect(201);

      expect(res.body).toEqual(
        expect.objectContaining({
          name: 'Traction Motor 7.5kW',
          brand: 'Montra',
          minStock: 10, // default
          weight: 120.5,
        }),
      );
      expect(res.body.category.id).toBe(categoryId);

      const log = await getPrisma(app).activityLog.findFirst({
        where: { entityType: 'item', entityId: res.body.id, type: 'ITEM_CREATED' },
      });
      expect(log).not.toBeNull();
    });
  });

  // ---------------- GET /items ----------------

  describe('GET /items', () => {
    it('200: returns seeded items with their category', async () => {
      const prisma = getPrisma(app);
      const a = await createItem(prisma, { categoryId });
      const b = await createItem(prisma, { categoryId });

      const res = await http().get(`${P}/items`).set(auth(admin)).expect(200);
      const ids = res.body.map((i: any) => i.id);
      expect(ids).toEqual(expect.arrayContaining([a.id, b.id]));
      const found = res.body.find((i: any) => i.id === a.id);
      expect(found.category.id).toBe(categoryId);
    });
  });

  describe('GET /items/:id', () => {
    it('200: returns the item', async () => {
      const item = await createItem(getPrisma(app), { categoryId });
      const res = await http().get(`${P}/items/${item.id}`).set(auth(admin)).expect(200);
      expect(res.body.id).toBe(item.id);
      expect(res.body.category.id).toBe(categoryId);
    });

    it('404: nonexistent id', async () => {
      await http().get(`${P}/items/${NIL}`).set(auth(admin)).expect(404);
    });
  });

  // ---------------- PATCH /items/:id ----------------

  describe('PATCH /items/:id', () => {
    it('404: nonexistent item', async () => {
      await http().patch(`${P}/items/${NIL}`).set(auth(admin)).send({ name: 'X' }).expect(404);
    });

    it('404: moving item to a nonexistent category', async () => {
      const item = await createItem(getPrisma(app), { categoryId });
      await http()
        .patch(`${P}/items/${item.id}`)
        .set(auth(admin))
        .send({ categoryId: NIL })
        .expect(404);
      // unchanged
      const db = await getPrisma(app).item.findUnique({ where: { id: item.id } });
      expect(db!.categoryId).toBe(categoryId);
    });

    it('200: updates provided fields only', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId, brand: 'OldBrand' });
      const res = await http()
        .patch(`${P}/items/${item.id}`)
        .set(auth(admin))
        .send({ name: 'Updated Name', weight: 9.5 })
        .expect(200);
      expect(res.body.name).toBe('Updated Name');
      expect(res.body.weight).toBe(9.5);
      expect(res.body.brand).toBe('OldBrand'); // untouched
    });

    it('200: PATCH /items/:id/min-stock updates the threshold', async () => {
      const item = await createItem(getPrisma(app), { categoryId });
      const res = await http()
        .patch(`${P}/items/${item.id}/min-stock`)
        .set(auth(admin))
        .send({ minStock: 42 })
        .expect(200);
      expect(res.body.minStock).toBe(42);
    });
  });

  // ---------------- DELETE /items/:id ----------------

  describe('DELETE /items/:id', () => {
    it('404: nonexistent item', async () => {
      await http().delete(`${P}/items/${NIL}`).set(auth(admin)).expect(404);
    });

    it('403: cannot delete an item that has supplier listings; item survives', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId });
      const supplier = await createTrader(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: supplier.id });

      const res = await http().delete(`${P}/items/${item.id}`).set(auth(admin)).expect(403);
      expect(res.body.message).toMatch(/listing/i);
      const still = await prisma.item.findUnique({ where: { id: item.id } });
      expect(still).not.toBeNull();
    });

    it('200: deletes an item without listings', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId });
      const res = await http().delete(`${P}/items/${item.id}`).set(auth(admin)).expect(200);
      expect(res.body.message).toMatch(/deleted/i);
      const gone = await prisma.item.findUnique({ where: { id: item.id } });
      expect(gone).toBeNull();
    });
  });

  // ---------------- isActive ----------------

  describe('isActive', () => {
    it('defaults to true on create', async () => {
      const res = await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Active By Default', categoryId })
        .expect(201);
      expect(res.body.isActive).toBe(true);
    });

    it('can be set false on create and toggled back on update', async () => {
      const created = await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Starts Hidden', categoryId, isActive: false })
        .expect(201);
      expect(created.body.isActive).toBe(false);

      const updated = await http()
        .patch(`${P}/items/${created.body.id}`)
        .set(auth(admin))
        .send({ isActive: true })
        .expect(200);
      expect(updated.body.isActive).toBe(true);
    });

    // The global pipe's implicit conversion is a truthiness cast, so without an
    // explicit parser the STRING "false" would enable the item. Spreadsheet
    // imports and query params both send booleans as text, so this matters.
    it('reads the string "false" as false, not as truthy', async () => {
      const res = await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'String False Flag', categoryId, isActive: 'false' })
        .expect(201);
      expect(res.body.isActive).toBe(false);
    });

    it('400 when isActive is not boolean-ish', async () => {
      await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Bad Flag', categoryId, isActive: 'maybe' })
        .expect(400);
    });
  });

  // ---------------- sub-category rule ----------------

  describe('sub-category rule', () => {
    it('400 when creating an item on a main category', async () => {
      const res = await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'On A Main', categoryId: mainCategoryId })
        .expect(400);
      expect(res.body.message).toMatch(/sub-category/i);
    });

    it('201 when creating an item on a sub category', async () => {
      await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'On A Sub', categoryId })
        .expect(201);
    });

    it('400 when moving an existing item onto a main category', async () => {
      const created = await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Movable Item', categoryId })
        .expect(201);

      const res = await http()
        .patch(`${P}/items/${created.body.id}`)
        .set(auth(admin))
        .send({ categoryId: mainCategoryId })
        .expect(400);
      expect(res.body.message).toMatch(/sub-category/i);
    });

    it('allows editing a legacy item that already sits on a main category', async () => {
      // The scraped catalog still holds these. Enforcement applies to the
      // category being SET, not to the row's existing state — otherwise every
      // edit to a legacy product would be blocked.
      const prisma = getPrisma(app);
      const legacy = await createItem(prisma, {
        name: 'Legacy Orphan',
        categoryId: mainCategoryId,
      });

      await http()
        .patch(`${P}/items/${legacy.id}`)
        .set(auth(admin))
        .send({ brand: 'Renamed Brand' })
        .expect(200);
    });
  });
});
