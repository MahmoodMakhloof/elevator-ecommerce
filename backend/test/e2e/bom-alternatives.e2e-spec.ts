import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * BOM alternatives (docs/superpowers/specs/2026-10-03-bom-alternatives-design.md):
 * criteria alternatives → stored candidates → availability pick, re-resolved
 * per supplier at offer time.
 */
describe('BOM alternatives (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let trader1: TestActor;
  let trader2: TestActor;
  let machines: { id: string };
  let geared: { id: string };
  let italian10: { id: string };
  let turkish10: { id: string };
  let italian7: { id: string };
  let patternId: string;

  const http = () => request(app.getHttpServer());

  const projectPayload = (over: Record<string, any> = {}) => ({
    name: 'Alt project',
    buildingsCount: 1,
    floorsPerBuilding: 6,
    elevatorsCount: 1,
    patternId,
    spec: {
      capacityKg: 630, speedMps: 1, stops: 6, doorType: 'AUTOMATIC',
      machineType: 'GEARED', machineOriginPreference: 'ITALY', controlType: 'PLC',
      ...over,
    },
  });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    trader1 = await createActor(app, 'TRADER');
    trader2 = await createActor(app, 'TRADER');

    machines = await createCategory(prisma, { slug: 'machines-and-traction' });
    geared = await createCategory(prisma, { slug: 'geared-machines', parentId: machines.id });
    italian10 = await createItem(prisma, { categoryId: geared.id, name: 'IT 10', specifications: { 'المنشأ': 'إيطالي', 'القدرة': '10 حصان' } });
    turkish10 = await createItem(prisma, { categoryId: geared.id, name: 'TR 10', specifications: { 'المنشأ': 'تركي', 'القدرة': '10 حصان' } });
    italian7 = await createItem(prisma, { categoryId: geared.id, name: 'IT 7.5', specifications: { 'المنشأ': 'إيطالي', 'القدرة': '7.5 حصان' } });

    const res = await http()
      .post(`${P}/bom-patterns`)
      .set(auth(admin))
      .send({
        name: 'Alt pattern',
        priority: 50,
        items: [{
          label: 'الماكينة',
          bomCategory: 'MACHINE',
          productRole: 'machine',
          quantityFormula: '1',
          unit: 'SET',
          alternatives: [
            { label: 'المنشأ المفضل', categoryId: geared.id, specs: [
              { key: 'المنشأ', op: 'eq', value: '=originAr(machineOriginPreference)' },
              { key: 'القدرة', op: 'eq', value: '=requiredHp', unit: 'حصان' } ] },
            { label: 'أي منشأ', categoryId: machines.id, specs: [
              { key: 'القدرة', op: 'eq', value: '=requiredHp', unit: 'حصان' } ] },
          ],
        }],
      })
      .expect(201);
    patternId = res.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const traderProfileId = async (t: TestActor) =>
    t.traderProfileId ??
    (await prisma.traderProfile.findFirstOrThrow({ where: { userId: t.id } })).id;

  it('round-trips alternatives on the pattern', async () => {
    const res = await http().get(`${P}/bom-patterns/${patternId}`).set(auth(admin)).expect(200);
    expect(res.body.items[0].alternatives).toHaveLength(2);
    expect(res.body.items[0].bomCategory).toBe('MACHINE');
  });

  it('rejects an alternative without a category', async () => {
    await http()
      .post(`${P}/bom-patterns`)
      .set(auth(admin))
      .send({ name: 'bad', items: [{ bomCategory: 'MACHINE', productRole: 'm', quantityFormula: '1', unit: 'SET', alternatives: [{ label: 'x' }] }] })
      .expect(400);
  });

  it('stores ordered candidates and picks the preferred-origin item', async () => {
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const line = await prisma.billOfMaterialItem.findFirstOrThrow({ where: { projectId: created.body.id } });
    expect(line.candidateItemIds).toEqual([italian10.id, turkish10.id]);
    expect(line.itemId).toBe(italian10.id); // nobody stocks anything → UNAVAILABLE keeps first
    expect(line.customerPinned).toBe(false);
  });

  it('picks the next alternative when the first has no stock', async () => {
    await createListing(prisma, { itemId: turkish10.id, supplierId: await traderProfileId(trader1), stock: 5 });
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const line = await prisma.billOfMaterialItem.findFirstOrThrow({ where: { projectId: created.body.id } });
    expect(line.itemId).toBe(turkish10.id);
  });

  it('never exposes candidateItemIds or customerPinned to the customer', async () => {
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const res = await http().get(`${P}/projects/${created.body.id}`).set(auth(customer)).expect(200);
    expect(res.body.bomItems.length).toBeGreaterThan(0);
    for (const b of res.body.bomItems) {
      expect(b).not.toHaveProperty('candidateItemIds');
      expect(b).not.toHaveProperty('customerPinned');
    }
  });

  it('confirm-bom early exit returns no raw BOM rows', async () => {
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    await prisma.project.update({ where: { id: created.body.id }, data: { bomConfirmedAt: new Date() } });
    const res = await http().post(`${P}/projects/${created.body.id}/confirm-bom`).set(auth(customer)).expect(201);
    expect(res.body).not.toHaveProperty('bomItems');
  });

  it('uses shaft dimensions from the spec', async () => {
    const created = await http()
      .post(`${P}/projects`)
      .set(auth(customer))
      .send(projectPayload({ floorHeightM: 3.5, doorWidthCm: 90, pitDepthM: 1.5, overheadM: 4.2 }))
      .expect(201);
    const spec = await prisma.projectSpecification.findFirstOrThrow({ where: { projectId: created.body.id } });
    expect(spec.floorHeightM).toBe(3.5);
    expect(spec.doorWidthCm).toBe(90);
  });

  it('keeps a line with zero candidates instead of dropping it', async () => {
    const created = await http()
      .post(`${P}/projects`)
      .set(auth(customer))
      .send(projectPayload({ capacityKg: 1000 })) // requiredHp 15 — no such machine
      .expect(201);
    const lines = await prisma.billOfMaterialItem.findMany({ where: { projectId: created.body.id } });
    expect(lines).toHaveLength(1);
    expect(lines[0].itemId).toBeNull();
    expect(lines[0].candidateItemIds).toEqual([]);
  });

  it('marks the line customerPinned when the customer swaps the item', async () => {
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const line = await prisma.billOfMaterialItem.findFirstOrThrow({ where: { projectId: created.body.id } });
    await http()
      .put(`${P}/projects/${created.body.id}/bom-items/${line.id}`)
      .set(auth(customer))
      .send({ itemId: italian7.id })
      .expect(200);
    const after = await prisma.billOfMaterialItem.findUniqueOrThrow({ where: { id: line.id } });
    expect(after.itemId).toBe(italian7.id);
    expect(after.customerPinned).toBe(true);
  });

  it('a quantity-only edit echoing the current item token does not pin the line', async () => {
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const detail = await http().get(`${P}/projects/${created.body.id}`).set(auth(customer)).expect(200);
    const line = detail.body.bomItems[0];
    expect(line.itemId).toBeTruthy(); // the opaque token the storefront echoes back
    await http()
      .put(`${P}/projects/${created.body.id}/bom-items/${line.id}`)
      .set(auth(customer))
      .send({ itemId: line.itemId, quantity: 2 })
      .expect(200);
    const after = await prisma.billOfMaterialItem.findUniqueOrThrow({ where: { id: line.id } });
    expect(after.quantity).toBe(2);
    expect(after.customerPinned).toBe(false);

    // A real swap to a different item still pins.
    await http()
      .put(`${P}/projects/${created.body.id}/bom-items/${line.id}`)
      .set(auth(customer))
      .send({ itemId: italian7.id, quantity: 2 })
      .expect(200);
    const swapped = await prisma.billOfMaterialItem.findUniqueOrThrow({ where: { id: line.id } });
    expect(swapped.itemId).toBe(italian7.id);
    expect(swapped.customerPinned).toBe(true);
  });

  describe('offers', () => {
    // Confirming the BOM generates offers internally; the admin-only route
    // returns them as a bare array (same path as bom-privacy.e2e-spec.ts).
    const confirmAndOffers = async (projectId: string) => {
      await http().post(`${P}/projects/${projectId}/confirm-bom`).set(auth(customer)).expect(201);
      const res = await http().get(`${P}/projects/${projectId}/offers`).set(auth(admin)).expect(200);
      return res.body as any[];
    };

    it('a supplier stocking only the alternative wins a SINGLE offer with that item', async () => {
      await prisma.supplierListing.deleteMany({});
      const t2 = await traderProfileId(trader2);
      await createListing(prisma, { itemId: turkish10.id, supplierId: t2, stock: 5, supplierPrice: 90000 });
      const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
      const offers = await confirmAndOffers(created.body.id);
      expect(offers).toHaveLength(1);
      expect(offers[0].type).toBe('SINGLE');
      expect(offers[0].items[0].itemId).toBe(turkish10.id);
    });

    it('accepting writes the awarded alternative back to the BOM line; the supplier never sees BOM internals', async () => {
      await prisma.supplierListing.deleteMany({});
      // Nobody stocks anything at generation → the line keeps italian10.
      const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
      const projectId = created.body.id;
      const line = await prisma.billOfMaterialItem.findFirstOrThrow({ where: { projectId } });
      expect(line.itemId).toBe(italian10.id);

      // Only the alternative is stocked by offer time.
      await createListing(prisma, { itemId: turkish10.id, supplierId: await traderProfileId(trader2), stock: 5, supplierPrice: 90000 });
      const offers = await confirmAndOffers(projectId);
      expect(offers[0].items[0].itemId).toBe(turkish10.id);

      await http()
        .post(`${P}/admin/projects/${projectId}/quote`)
        .set(auth(admin))
        .send({ offerId: offers[0].id, customerPrice: Number(offers[0].supplierTotalPrice) * 1.3, deliveryDays: 10 })
        .expect(201);
      await http().post(`${P}/projects/${projectId}/accept-offer`).set(auth(customer))
        .send({ quoteId: await publishedQuoteId(prisma, projectId) }).expect(201);

      const after = await prisma.billOfMaterialItem.findUniqueOrThrow({ where: { id: line.id } });
      expect(after.itemId).toBe(turkish10.id);

      const traderView = await http()
        .get(`${P}/traders/projects/my-projects/${projectId}`)
        .set(auth(trader2))
        .expect(200);
      expect(traderView.body.acceptedOffer.items[0].bomItem.itemId).toBe(turkish10.id);
      const json = JSON.stringify(traderView.body);
      expect(json).not.toContain('candidateItemIds');
      expect(json).not.toContain('customerPinned');
    });

    it('per supplier, the earlier candidate wins over a cheaper later one', async () => {
      await prisma.supplierListing.deleteMany({});
      const t1 = await traderProfileId(trader1);
      await createListing(prisma, { itemId: italian10.id, supplierId: t1, stock: 5, supplierPrice: 140000 });
      await createListing(prisma, { itemId: turkish10.id, supplierId: t1, stock: 5, supplierPrice: 85000 });
      const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
      const offers = await confirmAndOffers(created.body.id);
      expect(offers[0].items[0].itemId).toBe(italian10.id);
    });

    it('a customer-pinned item is the only one offered', async () => {
      await prisma.supplierListing.deleteMany({});
      const t1 = await traderProfileId(trader1);
      await createListing(prisma, { itemId: italian10.id, supplierId: t1, stock: 5 });
      const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
      const line = await prisma.billOfMaterialItem.findFirstOrThrow({ where: { projectId: created.body.id } });
      await prisma.billOfMaterialItem.update({ where: { id: line.id }, data: { itemId: italian7.id, customerPinned: true } });
      const offers = await confirmAndOffers(created.body.id);
      expect(offers).toHaveLength(0); // nobody stocks italian7; italian10 must NOT be substituted
    });

    it('a deactivated candidate is never offered', async () => {
      await prisma.supplierListing.deleteMany({});
      const t1 = await traderProfileId(trader1);
      await createListing(prisma, { itemId: italian10.id, supplierId: t1, stock: 5 });
      await createListing(prisma, { itemId: turkish10.id, supplierId: t1, stock: 5 });
      const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
      await prisma.item.update({ where: { id: italian10.id }, data: { isActive: false } });
      try {
        const offers = await confirmAndOffers(created.body.id);
        expect(offers[0].items[0].itemId).toBe(turkish10.id);
      } finally {
        await prisma.item.update({ where: { id: italian10.id }, data: { isActive: true } });
      }
    });
  });

  describe('coverage', () => {
    // Coverage reads a 30 s catalogue cache (R14), so every product these
    // tests expect must exist before the first coverage call fills it.
    let exclusionCatId: string;
    beforeAll(async () => {
      const own = await createCategory(prisma, { slug: 'exclusions-cov' });
      await createItem(prisma, { categoryId: own.id, name: 'Uncovered exclusion item' });
      exclusionCatId = own.id;
    });

    it('reports coverage for the highest-priority active pattern by default', async () => {
      const doors = await createCategory(prisma, { slug: 'doors-cov' });
      await createItem(prisma, { categoryId: doors.id, name: 'Uncovered door' });
      const res = await http().get(`${P}/bom-patterns/coverage`).set(auth(admin)).expect(200);
      expect(res.body.patternId).toBe(patternId);
      const doorGroup = res.body.uncovered.find((g: any) => g.categoryId === doors.id);
      expect(doorGroup.items[0].name).toBe('Uncovered door');
    });

    it('exclusions persist and remove the group from uncovered', async () => {
      const cat = exclusionCatId;
      const before = await http().get(`${P}/bom-patterns/coverage`).set(auth(admin)).expect(200);
      expect(before.body.uncovered.find((g: any) => g.categoryId === cat)).toBeDefined();
      const res = await http()
        .put(`${P}/bom-patterns/${patternId}/exclusions`)
        .set(auth(admin))
        .send({ categoryIds: [cat], itemIds: [] })
        .expect(200);
      expect(res.body.uncovered.find((g: any) => g.categoryId === cat)).toBeUndefined();
      expect(res.body.exclusions.categoryIds).toEqual([cat]);
    });

    it('previews an alternative', async () => {
      const res = await http()
        .post(`${P}/bom-patterns/preview-alternative`)
        .set(auth(admin))
        .send({ alternative: { categoryId: geared.id, specs: [{ key: 'المنشأ', op: 'eq', value: 'إيطالي' }] } })
        .expect(201);
      expect(res.body.matchCount).toBe(2);
    });

    it('is admin-only', async () => {
      await http().get(`${P}/bom-patterns/coverage`).set(auth(customer)).expect(403);
    });
  });

  it('admin project detail exposes candidates and status per line', async () => {
    await prisma.supplierListing.deleteMany({});
    await createListing(prisma, { itemId: turkish10.id, supplierId: await traderProfileId(trader1), stock: 5 });
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const res = await http().get(`${P}/admin/projects/${created.body.id}`).set(auth(admin)).expect(200);
    // GET /admin/projects/:id returns bomItems at the top level.
    const line = res.body.bomItems[0];
    expect(line.resolution.status).toBe('AVAILABLE');
    expect(line.resolution.itemId).toBe(turkish10.id);
    expect(line.resolution.candidates.map((c: any) => c.id)).toEqual([italian10.id, turkish10.id]);
  });

  it('PATCH with the full item set round-trips every field', async () => {
    const toPayload = (i: any) => ({
      label: i.label, bomCategory: i.bomCategory, productRole: i.productRole,
      quantityFormula: i.quantityFormula, unit: i.unit, requiredAttributes: i.requiredAttributes,
      itemSelectionRules: i.itemSelectionRules, attributesFormula: i.attributesFormula,
      categoryId: i.categoryId, sortOrder: i.sortOrder, alternatives: i.alternatives,
    });
    // Add a second line that exercises every non-null field (category, formula,
    // numeric legacy rule) so the round trip covers more than the null paths.
    const seed = (await http().get(`${P}/bom-patterns/${patternId}`).set(auth(admin)).expect(200)).body;
    await http().patch(`${P}/bom-patterns/${patternId}`).set(auth(admin)).send({
      name: seed.name,
      items: [
        ...seed.items.map(toPayload),
        {
          label: 'الأبواب', bomCategory: 'DOOR', productRole: 'landing-door', quantityFormula: 'stops',
          unit: 'PCS', requiredAttributes: { grade: 'A' },
          itemSelectionRules: [{ when: { capacityKg: 630 }, useItemId: italian10.id }],
          attributesFormula: { hp: '=requiredHp' }, categoryId: geared.id, sortOrder: 1,
        },
      ],
    }).expect(200);

    const before = (await http().get(`${P}/bom-patterns/${patternId}`).set(auth(admin)).expect(200)).body;
    expect(before.items).toHaveLength(2);
    expect(before.items[1]).toMatchObject({ categoryId: geared.id, sortOrder: 1, attributesFormula: { hp: '=requiredHp' } });
    expect(before.items[1].itemSelectionRules[0].when.capacityKg).toBe(630);

    const items = before.items.map(toPayload);
    await http().patch(`${P}/bom-patterns/${patternId}`).set(auth(admin)).send({ name: before.name, items }).expect(200);
    const after = (await http().get(`${P}/bom-patterns/${patternId}`).set(auth(admin)).expect(200)).body;
    const strip = (x: any) => x.items.map(({ id, patternId, createdAt, updatedAt, ...rest }: any) => rest);
    expect(strip(after)).toEqual(strip(before));
  });
  it('PATCH accepts SAFETY / ELECTRICAL / CABIN_FIXTURES lines (seeded pattern categories)', async () => {
    const res = await http().post(`${P}/bom-patterns`).set(auth(admin)).send({
      name: 'Seeded-like pattern',
      isActive: false,
      items: [],
    }).expect(201);
    const line = (bomCategory: string, productRole: string) => ({
      label: productRole, bomCategory, productRole, quantityFormula: '1', unit: 'SET',
      alternatives: [{ label: 'any', categoryId: machines.id, specs: [] }],
    });
    await http().patch(`${P}/bom-patterns/${res.body.id}`).set(auth(admin)).send({
      name: 'Seeded-like pattern',
      items: [line('SAFETY', 'governor'), line('ELECTRICAL', 'inverter'), line('CABIN_FIXTURES', 'cop')],
    }).expect(200);
    const after = (await http().get(`${P}/bom-patterns/${res.body.id}`).set(auth(admin)).expect(200)).body;
    expect(after.items.map((i: any) => i.bomCategory).sort()).toEqual(['CABIN_FIXTURES', 'ELECTRICAL', 'SAFETY']);
  });
});

/** The quotation currently published for a project (what the customer sees), or a nil id. */
async function publishedQuoteId(prisma: any, projectId: string): Promise<string> {
  const q = await prisma.projectQuote.findFirst({
    where: { projectId, status: 'PUBLISHED' },
    orderBy: { publishedAt: 'desc' },
    select: { id: true },
  });
  return q?.id ?? '00000000-0000-0000-0000-000000000000';
}
