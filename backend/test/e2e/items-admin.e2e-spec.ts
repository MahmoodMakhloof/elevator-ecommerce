import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  createCategory,
  createSubCategory,
  createItem,
  createOrder,
} from '../helpers/fixtures';

const P = '/api/v1';

/**
 * Admin product control: the paged/sorted/filtered table query and the bulk
 * operations behind its multi-select toolbar.
 */
describe('Items admin search (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;
  let mainId: string;
  let subAId: string;
  let subBId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');

    const main = await createCategory(prisma, { name: 'Machines' });
    mainId = main.id;
    subAId = (await createSubCategory(prisma, mainId, { name: 'Traction' })).id;
    subBId = (await createSubCategory(prisma, mainId, { name: 'Hydraulic' })).id;

    await createItem(prisma, {
      name: 'Alpha Machine',
      categoryId: subAId,
      brand: 'Ziehl',
    });
    await createItem(prisma, {
      name: 'Beta Machine',
      categoryId: subBId,
      isActive: false,
    });
    // Deliberately attached to a MAIN category: the legacy shape the
    // orphanCategory filter exists to surface.
    await createItem(prisma, { name: 'Orphan Machine', categoryId: mainId });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('auth', () => {
    it('401 without a token', async () => {
      await http().get(`${P}/items/search`).expect(401);
    });

    it('403 as TRADER', async () => {
      await http().get(`${P}/items/search`).set(auth(trader)).expect(403);
    });

    it('403 as CUSTOMER', async () => {
      await http().get(`${P}/items/search`).set(auth(customer)).expect(403);
    });
  });

  describe('paging', () => {
    it('returns a paged envelope', async () => {
      const res = await http()
        .get(`${P}/items/search?page=1&limit=2`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.total).toBe(3);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.page).toBe(1);
      expect(res.body.limit).toBe(2);
    });

    it('returns the remainder on page 2', async () => {
      const res = await http()
        .get(`${P}/items/search?page=2&limit=2`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.total).toBe(3);
    });

    it('400 on a limit above the cap', async () => {
      await http().get(`${P}/items/search?limit=500`).set(auth(admin)).expect(400);
    });
  });

  describe('filtering', () => {
    it('does NOT hide disabled items from admin', async () => {
      const res = await http().get(`${P}/items/search`).set(auth(admin)).expect(200);
      expect(res.body.data.map((i: any) => i.name)).toContain('Beta Machine');
    });

    it('filters by isActive=false', async () => {
      const res = await http()
        .get(`${P}/items/search?isActive=false`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data.map((i: any) => i.name)).toEqual(['Beta Machine']);
    });

    it('filters by isActive=true', async () => {
      const res = await http()
        .get(`${P}/items/search?isActive=true`)
        .set(auth(admin))
        .expect(200);
      const names = res.body.data.map((i: any) => i.name);
      expect(names).toContain('Alpha Machine');
      expect(names).not.toContain('Beta Machine');
    });

    it('searches by name', async () => {
      const res = await http()
        .get(`${P}/items/search?search=Alpha`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.total).toBe(1);
      expect(res.body.data[0].name).toBe('Alpha Machine');
    });

    it('searches by brand', async () => {
      const res = await http()
        .get(`${P}/items/search?search=Ziehl`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data.map((i: any) => i.name)).toEqual(['Alpha Machine']);
    });

    it('matches a main category AND its descendants', async () => {
      const res = await http()
        .get(`${P}/items/search?categoryId=${mainId}`)
        .set(auth(admin))
        .expect(200);
      // 2 sitting in sub-categories + 1 sitting on the main itself
      expect(res.body.total).toBe(3);
    });

    it('matches a sub category exactly', async () => {
      const res = await http()
        .get(`${P}/items/search?categoryId=${subAId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data.map((i: any) => i.name)).toEqual(['Alpha Machine']);
    });

    it('orphanCategory finds items sitting on a main category', async () => {
      const res = await http()
        .get(`${P}/items/search?orphanCategory=true`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data.map((i: any) => i.name)).toEqual(['Orphan Machine']);
    });

    it('includes the category parent so the table can show a full path', async () => {
      const res = await http()
        .get(`${P}/items/search?categoryId=${subAId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data[0].category.name).toBe('Traction');
      expect(res.body.data[0].category.parent.name).toBe('Machines');
    });
  });

  describe('sorting', () => {
    it('sorts by name ascending', async () => {
      const res = await http()
        .get(`${P}/items/search?sortBy=name&sortDir=asc`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data.map((i: any) => i.name)).toEqual([
        'Alpha Machine',
        'Beta Machine',
        'Orphan Machine',
      ]);
    });

    it('sorts by name descending', async () => {
      const res = await http()
        .get(`${P}/items/search?sortBy=name&sortDir=desc`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data.map((i: any) => i.name)).toEqual([
        'Orphan Machine',
        'Beta Machine',
        'Alpha Machine',
      ]);
    });

    it('sorts by category name', async () => {
      const res = await http()
        .get(`${P}/items/search?sortBy=category&sortDir=asc`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.data.map((i: any) => i.category.name)).toEqual([
        'Hydraulic',
        'Machines',
        'Traction',
      ]);
    });

    it('400 on an unknown sort field', async () => {
      await http().get(`${P}/items/search?sortBy=price`).set(auth(admin)).expect(400);
    });
  });
});
