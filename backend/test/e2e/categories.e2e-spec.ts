import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Categories (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customer: TestActor;

  let parentAId: string; // active parent with children
  let childA1Id: string; // active child of A
  let childA2Id: string; // INACTIVE child of A
  let inactiveParentId: string; // inactive parent
  let soloId: string; // active parent without children

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');

    const parentA = await createCategory(prisma, { name: 'Parent A', slug: 'parent-a' });
    parentAId = parentA.id;
    const childA1 = await createCategory(prisma, {
      name: 'Child A1',
      slug: 'child-a1',
      parentId: parentAId,
    });
    childA1Id = childA1.id;
    const childA2 = await createCategory(prisma, {
      name: 'Child A2',
      slug: 'child-a2',
      parentId: parentAId,
      isActive: false,
    });
    childA2Id = childA2.id;
    const inactiveParent = await createCategory(prisma, {
      name: 'Inactive Parent',
      slug: 'inactive-parent',
      isActive: false,
    });
    inactiveParentId = inactiveParent.id;
    const solo = await createCategory(prisma, { name: 'Solo', slug: 'solo' });
    soloId = solo.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- Public reads ----------------

  describe('GET /categories (public)', () => {
    it('200: returns only ACTIVE parent categories, with only ACTIVE children', async () => {
      const res = await http().get(`${P}/categories`).expect(200);
      const ids = res.body.map((c: any) => c.id);
      expect(ids).toContain(parentAId);
      expect(ids).toContain(soloId);
      expect(ids).not.toContain(inactiveParentId);
      expect(ids).not.toContain(childA1Id); // children are nested, not top-level

      const parentA = res.body.find((c: any) => c.id === parentAId);
      const childIds = parentA.children.map((c: any) => c.id);
      expect(childIds).toContain(childA1Id);
      expect(childIds).not.toContain(childA2Id); // inactive child hidden
      expect(parentA._count).toEqual(expect.objectContaining({ items: expect.any(Number) }));
    });
  });

  describe('GET /categories/parents (public)', () => {
    it('200: returns active parents only, children nested', async () => {
      const res = await http().get(`${P}/categories/parents`).expect(200);
      const ids = res.body.map((c: any) => c.id);
      expect(ids).toContain(parentAId);
      expect(ids).toContain(soloId);
      expect(ids).not.toContain(inactiveParentId);
      expect(ids).not.toContain(childA1Id);
      const parentA = res.body.find((c: any) => c.id === parentAId);
      expect(parentA.children.map((c: any) => c.id)).toEqual([childA1Id]);
    });
  });

  describe('GET /categories/flat (public)', () => {
    it('200: returns active categories flat, including children', async () => {
      const res = await http().get(`${P}/categories/flat`).expect(200);
      const ids = res.body.map((c: any) => c.id);
      expect(ids).toContain(parentAId);
      expect(ids).toContain(childA1Id); // child appears top-level in flat list
      expect(ids).toContain(soloId);
      expect(ids).not.toContain(inactiveParentId);
      expect(ids).not.toContain(childA2Id);
    });
  });

  describe('GET /categories/:id (public)', () => {
    it('200: returns category with parent, children and item count', async () => {
      const res = await http().get(`${P}/categories/${childA1Id}`).expect(200);
      expect(res.body.id).toBe(childA1Id);
      expect(res.body.parent.id).toBe(parentAId);
      expect(res.body._count).toEqual(expect.objectContaining({ items: 0 }));
    });

    it('404: nonexistent id', async () => {
      await http().get(`${P}/categories/${NIL}`).expect(404);
    });
  });

  // ---------------- POST /categories (admin only) ----------------

  describe('POST /categories', () => {
    it('401: without token', async () => {
      await http().post(`${P}/categories`).send({ name: 'X' }).expect(401);
    });

    it('403: CUSTOMER cannot create', async () => {
      await http().post(`${P}/categories`).set(auth(customer)).send({ name: 'X' }).expect(403);
    });

    it('400: missing name', async () => {
      await http().post(`${P}/categories`).set(auth(admin)).send({}).expect(400);
    });

    it('201: creates category, auto-generating slug from name', async () => {
      const res = await http()
        .post(`${P}/categories`)
        .set(auth(admin))
        .send({ name: 'Door  Motors & Parts' })
        .expect(201);
      expect(res.body.slug).toBe('door-motors-parts');
      expect(res.body.isActive).toBe(true);

      const db = await getPrisma(app).category.findUnique({ where: { id: res.body.id } });
      expect(db).not.toBeNull();

      // Activity is logged for the admin
      const log = await getPrisma(app).activityLog.findFirst({
        where: { entityId: res.body.id, entityType: 'category' },
      });
      expect(log).not.toBeNull();
    });

    it('201: duplicate slug gets a unique suffix instead of failing', async () => {
      const res = await http()
        .post(`${P}/categories`)
        .set(auth(admin))
        .send({ name: 'Another Solo', slug: 'solo' })
        .expect(201);
      expect(res.body.slug).toBe('solo-1');
    });

    it('201: Arabic name produces a generated unique slug', async () => {
      const res = await http()
        .post(`${P}/categories`)
        .set(auth(admin))
        .send({ name: 'محركات' })
        .expect(201);
      expect(res.body.slug).toMatch(/^category-/);
    });
  });

  // ---------------- PATCH /categories/:id (admin only) ----------------

  describe('PATCH /categories/:id', () => {
    it('401: without token', async () => {
      await http().patch(`${P}/categories/${soloId}`).send({ name: 'New' }).expect(401);
    });

    it('403: CUSTOMER cannot update', async () => {
      await http()
        .patch(`${P}/categories/${soloId}`)
        .set(auth(customer))
        .send({ name: 'New' })
        .expect(403);
    });

    it('404: nonexistent id', async () => {
      await http()
        .patch(`${P}/categories/${NIL}`)
        .set(auth(admin))
        .send({ name: 'New' })
        .expect(404);
    });

    it('200: renaming without slug regenerates the slug from the new name', async () => {
      const prisma = getPrisma(app);
      const cat = await createCategory(prisma, { name: 'Rename Me', slug: 'rename-me' });
      const res = await http()
        .patch(`${P}/categories/${cat.id}`)
        .set(auth(admin))
        .send({ name: 'Renamed Widgets' })
        .expect(200);
      expect(res.body.name).toBe('Renamed Widgets');
      expect(res.body.slug).toBe('renamed-widgets');
    });

    it('200: explicit slug colliding with another category is suffixed', async () => {
      const prisma = getPrisma(app);
      await createCategory(prisma, { name: 'Collide Target', slug: 'collide-target' });
      const cat = await createCategory(prisma, { name: 'Collide', slug: 'collide-src' });
      const res = await http()
        .patch(`${P}/categories/${cat.id}`)
        .set(auth(admin))
        .send({ slug: 'collide-target' })
        .expect(200);
      expect(res.body.slug).toBe('collide-target-1');
    });

    it('200: isActive is NOT updatable via the API (not in DTO; whitelist strips it)', async () => {
      const prisma = getPrisma(app);
      const cat = await createCategory(prisma, { name: 'Hide Me', slug: 'hide-me' });
      await http()
        .patch(`${P}/categories/${cat.id}`)
        .set(auth(admin))
        .send({ isActive: false })
        .expect(200);
      const db = await prisma.category.findUnique({ where: { id: cat.id } });
      expect(db!.isActive).toBe(true); // unchanged — field is silently dropped
    });
  });

  // ---------------- DELETE /categories/:id (admin only) ----------------

  describe('DELETE /categories/:id', () => {
    it('401: without token', async () => {
      await http().delete(`${P}/categories/${soloId}`).expect(401);
    });

    it('403: CUSTOMER cannot delete', async () => {
      await http().delete(`${P}/categories/${soloId}`).set(auth(customer)).expect(403);
    });

    it('404: nonexistent id', async () => {
      await http().delete(`${P}/categories/${NIL}`).set(auth(admin)).expect(404);
    });

    it('400: deleting a category that has items is rejected (FK restraint) and category survives', async () => {
      const prisma = getPrisma(app);
      const cat = await createCategory(prisma, { name: 'Has Items', slug: 'has-items' });
      await createItem(prisma, { categoryId: cat.id });

      // Service does a bare delete; the DB FK (no cascade on Item.categoryId)
      // rejects it, surfaced as 400 by the global Prisma error mapping.
      await http().delete(`${P}/categories/${cat.id}`).set(auth(admin)).expect(400);
      const still = await prisma.category.findUnique({ where: { id: cat.id } });
      expect(still).not.toBeNull();
    });

    it('200: deleting a parent category orphans its children (parentId set to null)', async () => {
      // The self-relation is optional, so the DB applies SET NULL on delete:
      // children survive and become top-level categories.
      const prisma = getPrisma(app);
      const parent = await createCategory(prisma, { name: 'Doomed Parent', slug: 'doomed-parent' });
      const child = await createCategory(prisma, {
        name: 'Orphan Child',
        slug: 'orphan-child',
        parentId: parent.id,
      });

      await http().delete(`${P}/categories/${parent.id}`).set(auth(admin)).expect(200);
      const orphan = await prisma.category.findUnique({ where: { id: child.id } });
      expect(orphan).not.toBeNull();
      expect(orphan!.parentId).toBeNull();
    });

    it('200: deletes an empty category', async () => {
      const prisma = getPrisma(app);
      const cat = await createCategory(prisma, { name: 'Deletable', slug: 'deletable' });
      const res = await http().delete(`${P}/categories/${cat.id}`).set(auth(admin)).expect(200);
      expect(res.body.message).toMatch(/deleted/i);
      const gone = await prisma.category.findUnique({ where: { id: cat.id } });
      expect(gone).toBeNull();
    });
  });

  // ---------------- GET /categories/tree (admin) ----------------

  describe('GET /categories/tree', () => {
    it('401 without a token', async () => {
      await http().get(`${P}/categories/tree`).expect(401);
    });

    it('403 as CUSTOMER', async () => {
      await http().get(`${P}/categories/tree`).set(auth(customer)).expect(403);
    });

    it('returns main categories with their children', async () => {
      const res = await http().get(`${P}/categories/tree`).set(auth(admin)).expect(200);

      // Only mains at the top level.
      expect(res.body.every((c: any) => c.parentId === null)).toBe(true);

      const parentA = res.body.find((c: any) => c.id === parentAId);
      expect(parentA.children.map((c: any) => c.id)).toContain(childA1Id);
    });

    it('reports DIRECT item counts, not counts rolled up from children', async () => {
      const prisma = getPrisma(app);
      const main = await createCategory(prisma, { name: 'Tree Main', slug: 'tree-main' });
      const sub = await createCategory(prisma, {
        name: 'Tree Sub',
        slug: 'tree-sub',
        parentId: main.id,
      });
      await createItem(prisma, { categoryId: sub.id });

      const res = await http().get(`${P}/categories/tree`).set(auth(admin)).expect(200);
      const node = res.body.find((c: any) => c.id === main.id);

      // The storefront rolls these up; the admin needs to see which node
      // actually holds the products so it can be fixed.
      expect(node._count.items).toBe(0);
      expect(node.children.find((c: any) => c.id === sub.id)._count.items).toBe(1);
    });

    it('counts disabled products too — the admin must see what it is hiding', async () => {
      const prisma = getPrisma(app);
      const main = await createCategory(prisma, { name: 'Hidden Count', slug: 'hidden-count' });
      const sub = await createCategory(prisma, {
        name: 'Hidden Count Sub',
        slug: 'hidden-count-sub',
        parentId: main.id,
      });
      await createItem(prisma, { categoryId: sub.id, isActive: false });

      const res = await http().get(`${P}/categories/tree`).set(auth(admin)).expect(200);
      const node = res.body.find((c: any) => c.id === main.id);
      expect(node.children.find((c: any) => c.id === sub.id)._count.items).toBe(1);
    });

    it('includes inactive categories, which the public endpoints hide', async () => {
      const res = await http().get(`${P}/categories/tree`).set(auth(admin)).expect(200);
      expect(res.body.map((c: any) => c.id)).toContain(inactiveParentId);

      const parentA = res.body.find((c: any) => c.id === parentAId);
      expect(parentA.children.map((c: any) => c.id)).toContain(childA2Id);
    });
  });
});
