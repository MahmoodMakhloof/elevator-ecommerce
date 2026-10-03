import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { truncateAll } from '../helpers/db.helper';
import { LINES, LineDef, PATTERN_NAME, seedBomStandard } from '../../prisma/seed-bom-standard';

/**
 * The write path of the "Montra Standard — Traction" seeder against a real
 * database: fail-loud on unknown slugs, requireMatches, and idempotent upsert.
 */
describe('seed-bom-standard (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  const categorySlugs = [...new Set(LINES.flatMap((l) => l.alternatives.map((a) => a.categorySlug)))];
  const brandSlugs = [...new Set(LINES.flatMap((l) => l.alternatives.flatMap((a) => a.brandSlugs ?? [])))];

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app) as unknown as PrismaClient;
    await truncateAll(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('fails loudly when a referenced category slug is missing and writes nothing', async () => {
    const missing: LineDef[] = [
      { label: 'خط تجريبي', productRole: 'test', bomCategory: 'ACCESSORY', unit: 'PCS', quantityFormula: '1',
        alternatives: [{ categorySlug: 'definitely-missing-slug' }] },
    ];
    const report = await seedBomStandard(prisma, { dryRun: false, requireMatches: false, lines: missing });
    expect(report.errors.join('\n')).toMatch(/category slug: definitely-missing-slug/);
    expect(report.patternId).toBeNull();
    expect(await prisma.bomPattern.count({ where: { name: PATTERN_NAME } })).toBe(0);
  });

  describe('with every referenced category and brand present', () => {
    beforeAll(async () => {
      for (const slug of categorySlugs) {
        await prisma.category.create({ data: { slug, name: slug, isActive: true } });
      }
      for (const slug of brandSlugs) {
        await prisma.brand.create({ data: { slug, name: `bom-seed-test ${slug}` } });
      }
    });

    it('refuses to write when requireMatches is on and the catalogue is empty', async () => {
      const report = await seedBomStandard(prisma, { dryRun: false });
      expect(report.errors.join('\n')).toMatch(/matches no active product/);
      expect(await prisma.bomPattern.count({ where: { name: PATTERN_NAME } })).toBe(0);
    });

    it('creates the pattern once and is idempotent', async () => {
      const r1 = await seedBomStandard(prisma, { dryRun: false, requireMatches: false });
      const r2 = await seedBomStandard(prisma, { dryRun: false, requireMatches: false });
      expect(r1.errors).toEqual([]);
      expect(r2.errors).toEqual([]);
      expect(r1.patternId).toBeTruthy();
      expect(r2.patternId).toBe(r1.patternId);
      expect(await prisma.bomPattern.count({ where: { name: PATTERN_NAME } })).toBe(1);

      const pattern = await prisma.bomPattern.findUnique({ where: { id: r1.patternId! } });
      expect(pattern).toMatchObject({ priority: 100, isActive: true });
      expect((pattern!.coverageExclusions as any).categoryIds).toEqual([]);

      const items = await prisma.bomPatternItem.findMany({
        where: { patternId: r1.patternId! },
        orderBy: { sortOrder: 'asc' },
      });
      expect(items).toHaveLength(LINES.length);
      expect(items.map((i) => i.label)).toEqual(LINES.map((l) => l.label));
      expect(items.every((i) => Array.isArray(i.alternatives) && (i.alternatives as unknown[]).length > 0)).toBe(true);

      // Legacy categoryId: the shared category, or null when alternatives span several.
      const ids = new Map((await prisma.category.findMany()).map((c) => [c.slug, c.id]));
      LINES.forEach((line, i) => {
        const slugs = new Set(line.alternatives.map((a) => a.categorySlug));
        expect(items[i].categoryId).toBe(slugs.size === 1 ? ids.get([...slugs][0]) : null);
      });
    });

    it('a dry run reports matches but writes nothing new', async () => {
      const before = await prisma.bomPatternItem.count();
      const report = await seedBomStandard(prisma, { dryRun: true, requireMatches: false });
      expect(report.errors).toEqual([]);
      expect(report.patternId).toBeNull();
      expect(report.lines).toHaveLength(LINES.length);
      expect(await prisma.bomPatternItem.count()).toBe(before);
    });
  });
});
