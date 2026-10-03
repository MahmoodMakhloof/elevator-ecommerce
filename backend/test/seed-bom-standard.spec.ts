import { PrismaClient } from '@prisma/client';
import { buildFormulaContext } from '../src/projects/bom/bom-context';
import { evaluateSafeExpression } from '../src/common/safe-expression';
import { LINES, LineDef, legacyCategoryId, resolveLines, seedBomStandard } from '../prisma/seed-bom-standard';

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

  it('legacy categoryId is the shared category, or null when alternatives span several', () => {
    expect(legacyCategoryId([{ categoryId: 'a' }, { categoryId: 'a', specs: [] }])).toBe('a');
    expect(legacyCategoryId([{ categoryId: 'a' }, { categoryId: 'b' }])).toBeNull();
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

// The write path (idempotent upsert, requireMatches, dry run) is covered against
// the real database in test/e2e/seed-bom-standard.e2e-spec.ts.
