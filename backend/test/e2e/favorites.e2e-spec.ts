import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing, createTrader } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * Favorites (src/favorites). JWT-gated, no @Roles. Duplicate add is a 409
 * Conflict (NOT idempotent) per FavoritesService.add; removing a missing
 * favorite is 404.
 */
describe('Favorites (e2e)', () => {
  let app: INestApplication;
  let customer1: TestActor;
  let customer2: TestActor;

  let categoryId: string;
  let item1Id: string; // has an ACTIVE supplier listing (price 777)
  let item2Id: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    customer1 = await createActor(app, 'CUSTOMER');
    customer2 = await createActor(app, 'CUSTOMER');

    const cat = await createCategory(prisma);
    categoryId = cat.id;
    item1Id = (await createItem(prisma, { categoryId })).id;
    item2Id = (await createItem(prisma, { categoryId })).id;

    const trader = await createTrader(prisma);
    await createListing(prisma, {
      itemId: item1Id,
      supplierId: trader.id,
      supplierPrice: 777,
      stock: 9,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- Auth ----------------

  describe('auth', () => {
    it('GET /favorites -> 401 without token', async () => {
      await http().get(`${P}/favorites`).expect(401);
    });

    it('POST /favorites/:itemId -> 401 without token', async () => {
      await http().post(`${P}/favorites/${item1Id}`).expect(401);
    });

    it('DELETE /favorites/:itemId -> 401 without token', async () => {
      await http().delete(`${P}/favorites/${item1Id}`).expect(401);
    });
  });

  // ---------------- POST /favorites/:itemId ----------------

  describe('POST /favorites/:itemId', () => {
    it('201: adds the item with its category included', async () => {
      const res = await http().post(`${P}/favorites/${item1Id}`).set(auth(customer1)).expect(201);
      expect(res.body).toEqual(
        expect.objectContaining({ userId: customer1.id, itemId: item1Id }),
      );
      expect(res.body.item.category.id).toBe(categoryId);

      const db = await getPrisma(app).favorite.findUnique({
        where: { userId_itemId: { userId: customer1.id, itemId: item1Id } },
      });
      expect(db).not.toBeNull();
    });

    it('409: adding the same item twice conflicts (not idempotent)', async () => {
      const res = await http().post(`${P}/favorites/${item1Id}`).set(auth(customer1)).expect(409);
      expect(res.body.message).toMatch(/already in favorites/i);
    });

    it('400: nonexistent itemId fails the FK constraint', async () => {
      await http().post(`${P}/favorites/${NIL}`).set(auth(customer1)).expect(400);
    });

    it('201: a different user can favorite the same item independently', async () => {
      await http().post(`${P}/favorites/${item2Id}`).set(auth(customer2)).expect(201);
    });
  });

  // ---------------- GET /favorites ----------------

  describe('GET /favorites', () => {
    it('200: each user sees ONLY their own favorites (two-actor)', async () => {
      const res1 = await http().get(`${P}/favorites`).set(auth(customer1)).expect(200);
      expect(res1.body.map((f: any) => f.itemId)).toEqual([item1Id]);
      for (const f of res1.body) expect(f.userId).toBe(customer1.id);

      const res2 = await http().get(`${P}/favorites`).set(auth(customer2)).expect(200);
      expect(res2.body.map((f: any) => f.itemId)).toEqual([item2Id]);
    });

    // BUG: src/favorites/favorites.service.ts:74-87 — findAll includes the
    // item's raw `supplierListings` rows (supplierPrice, supplierId, stock)
    // plus the supplier's user name. ClientItemsService deliberately strips
    // all supplier internals from the public catalog ("Supplier info is
    // HIDDEN from client"), but the favorites list of the very same items
    // leaks the wholesale supplierPrice — letting any customer compute the
    // platform margin. Correct behavior: favorites responses must not
    // contain supplierPrice or supplier identity.
    it.skip('200: favorites list never exposes supplier internals', async () => {
      const res = await http().get(`${P}/favorites`).set(auth(customer1)).expect(200);
      const raw = JSON.stringify(res.body);
      expect(raw).not.toContain('supplierPrice');
      expect(raw).not.toContain('"supplier"');
    });
  });

  // ---------------- DELETE /favorites/:itemId ----------------

  describe('DELETE /favorites/:itemId', () => {
    it("404 (scoping): removing an item only favorited by ANOTHER user does not touch their row", async () => {
      await http().delete(`${P}/favorites/${item1Id}`).set(auth(customer2)).expect(404);
      const still = await getPrisma(app).favorite.findUnique({
        where: { userId_itemId: { userId: customer1.id, itemId: item1Id } },
      });
      expect(still).not.toBeNull();
    });

    it('200: removes own favorite; a second delete 404s', async () => {
      const res = await http()
        .delete(`${P}/favorites/${item1Id}`)
        .set(auth(customer1))
        .expect(200);
      expect(res.body.message).toMatch(/removed/i);
      const gone = await getPrisma(app).favorite.findUnique({
        where: { userId_itemId: { userId: customer1.id, itemId: item1Id } },
      });
      expect(gone).toBeNull();

      await http().delete(`${P}/favorites/${item1Id}`).set(auth(customer1)).expect(404);
    });
  });
});
