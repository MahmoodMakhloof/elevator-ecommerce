import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

/**
 * BOM patterns (src/projects/bom-patterns.controller.ts). Whole controller is
 * @Roles('ADMIN') behind JwtAuthGuard + RolesGuard. Update contract per
 * bom-patterns.service.ts: PATCH with `items` undefined preserves existing
 * items; with `items` present it REPLACES the whole set (deleteMany +
 * createMany in a transaction).
 */
describe('BomPatterns (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customer: TestActor;
  let trader: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const validItem = {
    label: 'Landing Doors',
    bomCategory: 'DOOR',
    productRole: 'landing-door',
    quantityFormula: 'stops * elevatorsCount',
    unit: 'PCS',
    requiredAttributes: { grade: 'A' },
    sortOrder: 1,
  };

  // ---------------- Auth matrix ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, string]> = [
      ['post', `${P}/bom-patterns`],
      ['get', `${P}/bom-patterns`],
      ['get', `${P}/bom-patterns/${NIL}`],
      ['patch', `${P}/bom-patterns/${NIL}`],
      ['delete', `${P}/bom-patterns/${NIL}`],
    ];

    it.each(routes)('%s %s -> 401 without token', async (method, url) => {
      await (http() as any)[method](url).expect(401);
    });

    it.each(routes)('%s %s -> 403 as CUSTOMER', async (method, url) => {
      await (http() as any)[method](url).set(auth(customer)).expect(403);
    });

    it.each(routes)('%s %s -> 403 as TRADER', async (method, url) => {
      await (http() as any)[method](url).set(auth(trader)).expect(403);
    });
  });

  // ---------------- POST /bom-patterns ----------------

  describe('POST /bom-patterns', () => {
    it('400: name missing', async () => {
      await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ description: 'no name' })
        .expect(400);
    });

    it('400: priority negative', async () => {
      await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Bad priority', priority: -1 })
        .expect(400);
    });

    it('400: items not an array', async () => {
      await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Bad items', items: 'nope' })
        .expect(400);
    });

    // BUG: src/projects/dto/create-bom-pattern.dto.ts:122-125 — `items` lacks
    // @ValidateNested({ each: true }) + @Type(() => CreateBomPatternItemDto),
    // so nested pattern items are never validated. A malformed item (missing
    // required quantityFormula/bomCategory/unit) sails past the pipe and blows
    // up inside Prisma with a 500. Correct behavior: 400 from validation.
    it.skip('400: nested item missing required fields (currently 500)', async () => {
      await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Malformed nested item', items: [{ label: 'only-label' }] })
        .expect(400);
    });

    it('201: creates pattern with items and defaults', async () => {
      const res = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({
          name: 'Standard MRL pattern',
          description: 'desc',
          priority: 5,
          items: [
            validItem,
            {
              bomCategory: 'MACHINE',
              productRole: 'machine',
              quantityFormula: 'elevatorsCount',
              unit: 'PCS',
            },
          ],
        })
        .expect(201);

      expect(res.body.name).toBe('Standard MRL pattern');
      expect(res.body.isActive).toBe(true); // default
      expect(res.body.priority).toBe(5);
      expect(res.body.items).toHaveLength(2);
      const door = res.body.items.find((i: any) => i.bomCategory === 'DOOR');
      expect(door).toMatchObject({
        label: 'Landing Doors',
        productRole: 'landing-door',
        quantityFormula: 'stops * elevatorsCount',
        unit: 'PCS',
        requiredAttributes: { grade: 'A' },
        sortOrder: 1,
      });
      const machine = res.body.items.find((i: any) => i.bomCategory === 'MACHINE');
      expect(machine.sortOrder).toBe(0); // default
    });

    it('201: creates pattern without items', async () => {
      const res = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Empty pattern', isActive: false })
        .expect(201);
      expect(res.body.items).toEqual([]);
      expect(res.body.isActive).toBe(false);
    });
  });

  // ---------------- GET /bom-patterns ----------------

  describe('GET /bom-patterns', () => {
    it('200: lists patterns ordered by priority desc, items included', async () => {
      const lo = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'List lo', priority: 1 })
        .expect(201);
      const hi = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'List hi', priority: 99, items: [validItem] })
        .expect(201);

      const res = await http().get(`${P}/bom-patterns`).set(auth(admin)).expect(200);
      const ids = res.body.map((p: any) => p.id);
      expect(ids).toContain(lo.body.id);
      expect(ids).toContain(hi.body.id);
      // hi (priority 99) must come before lo (priority 1)
      expect(ids.indexOf(hi.body.id)).toBeLessThan(ids.indexOf(lo.body.id));
      const hiRow = res.body.find((p: any) => p.id === hi.body.id);
      expect(hiRow.items).toHaveLength(1);
    });
  });

  // ---------------- GET /bom-patterns/:id ----------------

  describe('GET /bom-patterns/:id', () => {
    it('404: nonexistent pattern', async () => {
      await http().get(`${P}/bom-patterns/${NIL}`).set(auth(admin)).expect(404);
    });

    it('200: returns pattern with its items', async () => {
      const created = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Get me', items: [validItem] })
        .expect(201);
      const res = await http()
        .get(`${P}/bom-patterns/${created.body.id}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.id).toBe(created.body.id);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].quantityFormula).toBe('stops * elevatorsCount');
    });
  });

  // ---------------- PATCH /bom-patterns/:id ----------------

  describe('PATCH /bom-patterns/:id', () => {
    it('404: nonexistent pattern', async () => {
      await http()
        .patch(`${P}/bom-patterns/${NIL}`)
        .set(auth(admin))
        .send({ name: 'x' })
        .expect(404);
    });

    it('200: update without `items` preserves existing items', async () => {
      const created = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Keep items', items: [validItem] })
        .expect(201);

      const res = await http()
        .patch(`${P}/bom-patterns/${created.body.id}`)
        .set(auth(admin))
        .send({ name: 'Keep items renamed' })
        .expect(200);

      expect(res.body.name).toBe('Keep items renamed');
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].id).toBe(created.body.items[0].id);
    });

    // BUG: src/projects/dto/create-bom-pattern.dto.ts:114,120 +
    // bom-patterns.controller.ts:46 — PATCH reuses CreateBomPatternDto, whose
    // property initializers (`isActive?: boolean = true`, `priority?: number
    // = 0`) are materialized by the global ValidationPipe (transform: true)
    // whenever the fields are omitted. The service's preserve logic
    // (`patternData.isActive ?? existing.isActive`, bom-patterns.service.ts:97-101)
    // therefore never sees `undefined`: a rename-only PATCH silently
    // re-activates a deactivated pattern and resets its priority to 0 —
    // changing which pattern wins BOM auto-generation. Correct behavior:
    // omitted fields are preserved.
    it.skip('200: rename-only PATCH preserves isActive and priority (currently resets them)', async () => {
      const created = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Keep flags', isActive: false, priority: 7 })
        .expect(201);

      const res = await http()
        .patch(`${P}/bom-patterns/${created.body.id}`)
        .set(auth(admin))
        .send({ name: 'Keep flags renamed' })
        .expect(200);

      expect(res.body.isActive).toBe(false);
      expect(res.body.priority).toBe(7);
    });

    it('200: update with `items` replaces the whole set', async () => {
      const created = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Replace items', items: [validItem] })
        .expect(201);
      const oldItemId = created.body.items[0].id;

      const res = await http()
        .patch(`${P}/bom-patterns/${created.body.id}`)
        .set(auth(admin))
        .send({
          name: 'Replace items',
          items: [
            {
              bomCategory: 'RAIL',
              productRole: 'guide-rail',
              quantityFormula: 'stops * 2',
              unit: 'M',
            },
          ],
        })
        .expect(200);

      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].id).not.toBe(oldItemId);
      expect(res.body.items[0].bomCategory).toBe('RAIL');

      // old item row is really gone
      const prisma = getPrisma(app);
      const old = await prisma.bomPatternItem.findUnique({ where: { id: oldItemId } });
      expect(old).toBeNull();
    });

    it('200: update with empty `items` array removes all items', async () => {
      const created = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Clear items', items: [validItem] })
        .expect(201);

      const res = await http()
        .patch(`${P}/bom-patterns/${created.body.id}`)
        .set(auth(admin))
        .send({ name: 'Clear items', items: [] })
        .expect(200);

      expect(res.body.items).toEqual([]);
    });
  });

  // ---------------- DELETE /bom-patterns/:id ----------------

  describe('DELETE /bom-patterns/:id', () => {
    it('404: nonexistent pattern', async () => {
      await http().delete(`${P}/bom-patterns/${NIL}`).set(auth(admin)).expect(404);
    });

    it('200: deletes pattern and cascades its items', async () => {
      const created = await http()
        .post(`${P}/bom-patterns`)
        .set(auth(admin))
        .send({ name: 'Delete me', items: [validItem] })
        .expect(201);
      const itemId = created.body.items[0].id;

      const res = await http()
        .delete(`${P}/bom-patterns/${created.body.id}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body).toEqual({ success: true });

      await http().get(`${P}/bom-patterns/${created.body.id}`).set(auth(admin)).expect(404);

      const prisma = getPrisma(app);
      expect(
        await prisma.bomPatternItem.findUnique({ where: { id: itemId } }),
      ).toBeNull();
    });
  });
});
