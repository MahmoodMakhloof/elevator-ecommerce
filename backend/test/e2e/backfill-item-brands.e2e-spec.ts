import { INestApplication } from '@nestjs/common';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createSubCategory, createItem } from '../helpers/fixtures';
import { applyBackfill, planBackfill } from '../../prisma/backfill-item-brands';

/**
 * The write path of the backfill, against a real database. The planning rules are
 * unit-tested; what this proves is that the grouped updateMany actually lands, that
 * it touches only the items it planned, and that a re-run is a no-op.
 */
describe('backfill-item-brands write path (e2e)', () => {
  let app: INestApplication;
  let subCategoryId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    const parent = await createCategory(prisma, { name: 'Parts', slug: 'parts' });
    subCategoryId = (await createSubCategory(prisma, parent.id)).id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('links every matching item and leaves the rest alone', async () => {
    const prisma = getPrisma(app);
    const egec = await prisma.brand.create({ data: { name: 'EGEC', slug: 'egec' } });
    const falcon = await prisma.brand.create({ data: { name: 'Falcon', slug: 'falcon' } });

    const a = await createItem(prisma, { categoryId: subCategoryId, brand: 'EGEC' });
    const b = await createItem(prisma, { categoryId: subCategoryId, brand: 'EGEC' });
    // Lowercase, as one production row actually is.
    const c = await createItem(prisma, { categoryId: subCategoryId, brand: 'falcon' });
    const noBrand = await createItem(prisma, { categoryId: subCategoryId, brand: null });

    const items = await prisma.item.findMany({ select: { id: true, brand: true, brandId: true } });
    const brands = await prisma.brand.findMany({ select: { id: true, name: true } });
    const plan = planBackfill(items, brands);

    expect(plan.unmatched).toEqual([]);
    await applyBackfill(prisma as any, plan);

    const after = Object.fromEntries(
      (await prisma.item.findMany({ select: { id: true, brandId: true } })).map((i) => [
        i.id,
        i.brandId,
      ]),
    );
    expect(after[a.id]).toBe(egec.id);
    expect(after[b.id]).toBe(egec.id);
    expect(after[c.id]).toBe(falcon.id);
    expect(after[noBrand.id]).toBeNull();
  });

  it('is a no-op on a second run', async () => {
    const prisma = getPrisma(app);
    const items = await prisma.item.findMany({ select: { id: true, brand: true, brandId: true } });
    const brands = await prisma.brand.findMany({ select: { id: true, name: true } });

    const plan = planBackfill(items, brands);

    expect(plan.links).toEqual([]);
    expect(plan.alreadyLinked).toBe(3);
  });
});
