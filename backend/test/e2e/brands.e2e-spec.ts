import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createSubCategory, createItem } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Brands (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customer: TestActor;

  let subCategoryId: string;
  let usedBrandId: string; // has an item linked
  let freeBrandId: string; // nothing linked
  let inactiveBrandId: string;
  let linkedItemId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');

    const parent = await createCategory(prisma, { name: 'Parts', slug: 'parts' });
    subCategoryId = (await createSubCategory(prisma, parent.id)).id;

    const used = await prisma.brand.create({ data: { name: 'EGEC', slug: 'egec' } });
    usedBrandId = used.id;
    const free = await prisma.brand.create({ data: { name: 'Aurora', slug: 'aurora' } });
    freeBrandId = free.id;
    const inactive = await prisma.brand.create({
      data: { name: 'Retired Brand', slug: 'retired-brand', isActive: false },
    });
    inactiveBrandId = inactive.id;

    const item = await createItem(prisma, {
      categoryId: subCategoryId,
      brand: 'EGEC',
      brandId: usedBrandId,
    });
    linkedItemId = item.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('GET /brands (public)', () => {
    it('200: returns active brands to an anonymous caller', async () => {
      const res = await http().get(`${P}/brands`).expect(200);
      const ids = res.body.map((b: any) => b.id);
      expect(ids).toContain(usedBrandId);
      expect(ids).toContain(freeBrandId);
      expect(ids).not.toContain(inactiveBrandId);
    });

    it('200: carries the item count so the admin table needs no second query', async () => {
      const res = await http().get(`${P}/brands`).expect(200);
      const egec = res.body.find((b: any) => b.id === usedBrandId);
      expect(egec._count.items).toBe(1);
    });

    it('200: includeInactive=true also returns deactivated brands', async () => {
      const res = await http().get(`${P}/brands?includeInactive=true`).expect(200);
      expect(res.body.map((b: any) => b.id)).toContain(inactiveBrandId);
    });
  });

  describe('GET /brands/:id (public)', () => {
    it('200: returns the brand', async () => {
      const res = await http().get(`${P}/brands/${usedBrandId}`).expect(200);
      expect(res.body.name).toBe('EGEC');
    });

    it('404: unknown id', async () => {
      await http().get(`${P}/brands/${NIL}`).expect(404);
    });
  });

  describe('POST /brands', () => {
    it('401: anonymous', async () => {
      await http().post(`${P}/brands`).send({ name: 'Nope' }).expect(401);
    });

    it('403: non-admin', async () => {
      await http().post(`${P}/brands`).set(auth(customer)).send({ name: 'Nope' }).expect(403);
    });

    it('201: admin creates a brand and gets a derived slug', async () => {
      const res = await http()
        .post(`${P}/brands`)
        .set(auth(admin))
        .send({ name: 'Star Tek', nameAr: 'ستار تك' })
        .expect(201);
      expect(res.body.slug).toBe('star-tek');
      expect(res.body.nameAr).toBe('ستار تك');
      expect(res.body.isActive).toBe(true);
    });

    it('409: duplicate name', async () => {
      await http().post(`${P}/brands`).set(auth(admin)).send({ name: 'EGEC' }).expect(409);
    });

    it('400: blank name', async () => {
      await http().post(`${P}/brands`).set(auth(admin)).send({ name: '' }).expect(400);
    });
  });

  describe('PATCH /brands/:id', () => {
    it('403: non-admin', async () => {
      await http()
        .patch(`${P}/brands/${freeBrandId}`)
        .set(auth(customer))
        .send({ name: 'X' })
        .expect(403);
    });

    it('200: admin updates the logo', async () => {
      const res = await http()
        .patch(`${P}/brands/${freeBrandId}`)
        .set(auth(admin))
        .send({ logo: 'https://cdn.example/aurora.webp' })
        .expect(200);
      expect(res.body.logo).toBe('https://cdn.example/aurora.webp');
    });

    it('409: renaming onto an existing brand name', async () => {
      await http()
        .patch(`${P}/brands/${freeBrandId}`)
        .set(auth(admin))
        .send({ name: 'EGEC' })
        .expect(409);
    });

    it('404: unknown id', async () => {
      await http().patch(`${P}/brands/${NIL}`).set(auth(admin)).send({ name: 'X' }).expect(404);
    });
  });

  describe('DELETE /brands/:id', () => {
    it('403: non-admin', async () => {
      await http().delete(`${P}/brands/${freeBrandId}`).set(auth(customer)).expect(403);
    });

    // The FK is ON DELETE SET NULL, so without this guard the delete would
    // silently unlink every product instead of refusing.
    it('409: brand still has items, and the item keeps its link', async () => {
      await http().delete(`${P}/brands/${usedBrandId}`).set(auth(admin)).expect(409);

      const prisma = getPrisma(app);
      const item = await prisma.item.findUnique({ where: { id: linkedItemId } });
      expect(item?.brandId).toBe(usedBrandId);
    });

    it('200: deletes a brand nothing links to', async () => {
      const prisma = getPrisma(app);
      const doomed = await prisma.brand.create({ data: { name: 'Doomed', slug: 'doomed' } });

      await http().delete(`${P}/brands/${doomed.id}`).set(auth(admin)).expect(200);

      expect(await prisma.brand.findUnique({ where: { id: doomed.id } })).toBeNull();
    });

    it('404: unknown id', async () => {
      await http().delete(`${P}/brands/${NIL}`).set(auth(admin)).expect(404);
    });
  });

  describe('items carry their brand', () => {
    it('200: GET /items/:id includes the linked brand as brandRef', async () => {
      const res = await http().get(`${P}/items/${linkedItemId}`).set(auth(admin)).expect(200);
      expect(res.body.brandRef.name).toBe('EGEC');
      // The denormalised text column is untouched by this feature.
      expect(res.body.brand).toBe('EGEC');
    });

    it('201: admin can create an item linked to a brand', async () => {
      const res = await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Braking Resistor', categoryId: subCategoryId, brandId: freeBrandId })
        .expect(201);
      expect(res.body.brandId).toBe(freeBrandId);
      expect(res.body.brandRef.name).toBe('Aurora');
    });

    it('404: creating an item with an unknown brandId', async () => {
      await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Ghost Brand Item', categoryId: subCategoryId, brandId: NIL })
        .expect(404);
    });

    it('200: admin can unlink a brand by sending null', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId: subCategoryId, brandId: freeBrandId });

      const res = await http()
        .patch(`${P}/items/${item.id}`)
        .set(auth(admin))
        .send({ brandId: null })
        .expect(200);

      expect(res.body.brandId).toBeNull();
    });
  });

  describe('GET /items/search?brandId', () => {
    it('200: filters to one brand', async () => {
      const res = await http()
        .get(`${P}/items/search?brandId=${usedBrandId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data.every((i: any) => i.brandId === usedBrandId)).toBe(true);
      expect(res.body.data.map((i: any) => i.id)).toContain(linkedItemId);
    });

    it('200: brandId=none returns the products no brand is linked to', async () => {
      const prisma = getPrisma(app);
      const orphan = await createItem(prisma, { categoryId: subCategoryId, brand: 'Kone' });

      const res = await http()
        .get(`${P}/items/search?brandId=none`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.data.every((i: any) => i.brandId === null)).toBe(true);
      expect(res.body.data.map((i: any) => i.id)).toContain(orphan.id);
    });
  });
});
