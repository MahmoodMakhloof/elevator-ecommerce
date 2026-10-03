import { PrismaClient } from '@prisma/client';
import { buildFormulaContext } from '../src/projects/bom/bom-context';
import { evaluateSafeExpression } from '../src/common/safe-expression';
import { LINES, LineDef, PATTERN_NAME, resolveLines, seedBomStandard } from '../prisma/seed-bom-standard';

const MISSING: LineDef[] = [
  {
    label: 'خط تجريبي', productRole: 'test', bomCategory: 'ACCESSORY', unit: 'PCS', quantityFormula: '1',
    alternatives: [{ categorySlug: 'definitely-missing-slug' }],
  },
];

const allCategorySlugs = () => [...new Set(LINES.flatMap((l) => l.alternatives.map((a) => a.categorySlug)))];
const allBrandSlugs = () => [...new Set(LINES.flatMap((l) => l.alternatives.flatMap((a) => a.brandSlugs ?? [])))];

describe('seed-bom-standard (no database)', () => {
  it('every line has a quantity formula that evaluates for a typical spec', () => {
    const ctx = buildFormulaContext(
      { buildingsCount: 1, floorsPerBuilding: 8, elevatorsCount: 1 },
      { capacityKg: 630, speedMps: 1, stops: 8, doorType: 'AUTOMATIC', machineType: 'GEARED', controlType: 'PLC' },
    );
    for (const line of LINES) {
      const q = Number(evaluateSafeExpression(line.quantityFormula, ctx));
      expect(Number.isFinite(q)).toBe(true);
    }
  });

  it('defines the 27 per-elevator lines, each ending in a category-only fallback', () => {
    expect(LINES).toHaveLength(27);
    for (const line of LINES) {
      const last = line.alternatives[line.alternatives.length - 1];
      expect(last.specs ?? []).toEqual([]);
      expect(last.brandSlugs ?? []).toEqual([]);
    }
  });

  it('resolves every slug to valid alternatives when the categories and brands exist', () => {
    const ident = (xs: string[]) => new Map(xs.map((x) => [x, `id-${x}`]));
    const errors: string[] = [];
    const resolved = resolveLines(
      LINES,
      { categoryIdBySlug: ident(allCategorySlugs()), brandIdBySlug: ident(allBrandSlugs()) },
      errors,
    );
    expect(errors).toEqual([]);
    expect(resolved.map((r) => r.length)).toEqual(LINES.map((l) => l.alternatives.length));
  });

  it('fails loudly on a missing category slug before reading the catalogue or writing', async () => {
    const prisma = {
      category: { findMany: jest.fn().mockResolvedValue([]) },
      brand: { findMany: jest.fn().mockResolvedValue([]) },
      item: { findMany: jest.fn() },
      $transaction: jest.fn(),
    } as unknown as PrismaClient;
    const report = await seedBomStandard(prisma, { dryRun: false, requireMatches: false, lines: MISSING });
    expect(report.errors.join('\n')).toMatch(/category slug: definitely-missing-slug/);
    expect((prisma as any).item.findMany).not.toHaveBeenCalled();
    expect((prisma as any).$transaction).not.toHaveBeenCalled();
  });
});

// Real-database half: runs only against the throwaway e2e MySQL (same guard as
// test/global-setup.ts). Run with:
//   npm run test:db:up && npx jest --config ./test/jest-e2e.json --testRegex 'seed-bom-standard.spec.ts$'
const dbUrl = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL ?? '';
const describeDb = dbUrl.includes('3307') && dbUrl.includes('montra_test') ? describe : describe.skip;

describeDb('seed-bom-standard (e2e database)', () => {
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  afterAll(() => prisma.$disconnect());

  it('fails loudly when a referenced category slug is missing', async () => {
    await prisma.bomPattern.deleteMany({ where: { name: PATTERN_NAME } });
    const report = await seedBomStandard(prisma, { dryRun: true, requireMatches: false, lines: MISSING });
    expect(report.errors.join('\n')).toMatch(/category slug/);
    expect(await prisma.bomPattern.count({ where: { name: PATTERN_NAME } })).toBe(0);
  });

  it('creates the pattern once and is idempotent when categories exist', async () => {
    for (const slug of allCategorySlugs()) {
      await prisma.category.upsert({ where: { slug }, update: {}, create: { slug, name: slug, isActive: true } });
    }
    for (const slug of allBrandSlugs()) {
      await prisma.brand.upsert({ where: { slug }, update: {}, create: { slug, name: `bom-seed-test ${slug}` } });
    }
    const r1 = await seedBomStandard(prisma, { dryRun: false, requireMatches: false });
    const r2 = await seedBomStandard(prisma, { dryRun: false, requireMatches: false });
    expect(r1.errors).toEqual([]);
    expect(r2.patternId).toBe(r1.patternId);
    expect(await prisma.bomPattern.count({ where: { name: PATTERN_NAME } })).toBe(1);
    const items = await prisma.bomPatternItem.findMany({ where: { patternId: r1.patternId! }, orderBy: { sortOrder: 'asc' } });
    expect(items).toHaveLength(LINES.length);
    expect(items.map((i) => i.label)).toEqual(LINES.map((l) => l.label));
    const pattern = await prisma.bomPattern.findUnique({ where: { id: r1.patternId! } });
    expect(pattern).toMatchObject({ priority: 100, isActive: true });
  });
});
