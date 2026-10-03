/**
 * Dev tool: validates the "Montra Standard — Traction" LINES against the catalogue
 * that was applied to prod on 2026-10-03, without touching any database.
 *
 * Catalogue = catalog-data/seo/catalog-seo-2026-10.json (specs, brand, category
 * moves; every listed product is active after that run) joined to the curated
 * raw products/categories (category per product, price). Ids are slugs.
 *
 *   npx ts-node prisma/bom-standard-offline-check.ts [--raw=<dir with products.curated.jsonl>]
 *
 * Prints, per line → alternative, the coverage-mode match count, then a
 * project-mode candidate count for four typical elevator specs.
 */
import * as fs from 'fs';
import * as path from 'path';
import { expandCandidates, itemsForAlternative } from '../src/projects/bom/alternatives';
import { buildFormulaContext, ProjectLike, SpecLike } from '../src/projects/bom/bom-context';
import { CatalogItem } from '../src/projects/bom/bom-types';
import { evaluateSafeExpression } from '../src/common/safe-expression';
import { LINES, LineDef, matchReport, resolveLines } from './seed-bom-standard';

const REPO = path.join(__dirname, '..', '..');

interface RawProduct { slug: string; nameAr: string; categorySlug: string; priceEGP?: number | null }
interface RawCategory { slug: string; parentSlug: string }
interface SeoItem { key: string; originalNameAr: string; nameAr: string; brandSlug: string | null; specs: Record<string, string>; categorySlug?: string }

export function buildOfflineCatalog(rawDir: string, seoFile: string): { catalog: CatalogItem[]; categorySlugs: Set<string>; brandSlugs: Set<string> } {
  const products: RawProduct[] = fs.readFileSync(path.join(rawDir, 'products.curated.jsonl'), 'utf8')
    .split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const categories: RawCategory[] = JSON.parse(fs.readFileSync(path.join(rawDir, 'categories.curated.json'), 'utf8'));
  const seo: { brands: { slug: string }[]; items: SeoItem[] } = JSON.parse(fs.readFileSync(seoFile, 'utf8'));

  const parentOf = new Map(categories.map((c) => [c.slug, c.parentSlug || null]));
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const byName = new Map<string, RawProduct[]>();
  for (const p of products) byName.set(p.nameAr, [...(byName.get(p.nameAr) ?? []), p]);

  const catalog: CatalogItem[] = [];
  for (const it of seo.items) {
    const named = byName.get(it.originalNameAr);
    const raw = bySlug.get(it.key) ?? (named?.length === 1 ? named[0] : undefined);
    if (!raw) {
      console.warn(`unmatched SEO item: ${it.key}`);
      continue;
    }
    const categoryId = it.categorySlug ?? raw.categorySlug;
    catalog.push({
      id: it.key,
      name: it.nameAr,
      categoryId,
      categoryParentId: parentOf.get(categoryId) ?? null,
      brandId: it.brandSlug ?? null,
      specifications: it.specs && Object.keys(it.specs).length ? it.specs : null,
      minSupplierPrice: raw.priceEGP || 1,
    });
  }
  return {
    catalog,
    categorySlugs: new Set(categories.map((c) => c.slug)),
    brandSlugs: new Set(seo.brands.map((b) => b.slug)),
  };
}

export const TYPICAL_SPECS: Array<{ name: string; project: ProjectLike; spec: SpecLike }> = [
  { name: '450kg semi geared 5st', project: { buildingsCount: 1, floorsPerBuilding: 5, elevatorsCount: 1 },
    spec: { capacityKg: 450, speedMps: 1, stops: 5, doorType: 'SEMI_AUTOMATIC', machineType: 'GEARED', controlType: 'MICROPROCESSOR' } },
  { name: '630kg auto geared 8st ITALY', project: { buildingsCount: 1, floorsPerBuilding: 8, elevatorsCount: 1 },
    spec: { capacityKg: 630, speedMps: 1, stops: 8, doorType: 'AUTOMATIC', machineType: 'GEARED', controlType: 'MICROPROCESSOR',
      doorOriginPreference: 'ITALY', machineOriginPreference: 'ITALY' } },
  { name: '800kg auto gearless 10st', project: { buildingsCount: 1, floorsPerBuilding: 10, elevatorsCount: 1 },
    spec: { capacityKg: 800, speedMps: 1, stops: 10, doorType: 'AUTOMATIC', machineType: 'GEARLESS', controlType: 'PLC' } },
  { name: '1000kg auto geared 12st TURKEY', project: { buildingsCount: 1, floorsPerBuilding: 12, elevatorsCount: 1 },
    spec: { capacityKg: 1000, speedMps: 1, stops: 12, doorType: 'AUTOMATIC', machineType: 'GEARED', controlType: 'PLC',
      doorOriginPreference: 'TURKEY', machineOriginPreference: 'TURKEY' } },
];

export function runOfflineCheck(lines: LineDef[], rawDir: string, seoFile: string): string[] {
  const problems: string[] = [];
  const { catalog, categorySlugs, brandSlugs } = buildOfflineCatalog(rawDir, seoFile);
  const ident = (s: Set<string>) => new Map([...s].map((x) => [x, x]));
  const errors: string[] = [];
  const resolved = resolveLines(lines, { categoryIdBySlug: ident(categorySlugs), brandIdBySlug: ident(brandSlugs) }, errors);
  if (errors.length) return errors;
  console.log(`Catalogue: ${catalog.length} active products\n`);

  console.log('== Coverage mode (line → alternative → matches) ==');
  const report = matchReport(lines, resolved, catalog);
  report.forEach((line, i) => {
    console.log(`${i + 1}. ${line.label}`);
    for (const a of line.alternatives) {
      console.log(`     ${String(a.matches).padStart(4)}  ${a.label}`);
      if (a.matches === 0) problems.push(`coverage: ${line.label} → ${a.label} matches nothing`);
    }
    if (line.alternatives.every((a) => a.matches === 0)) problems.push(`coverage: ${line.label} has no matching alternative`);
  });

  console.log('\n== Project mode (candidates per line; first candidate) ==');
  for (const t of TYPICAL_SPECS) {
    const ctx = buildFormulaContext(t.project, t.spec);
    console.log(`\n-- ${t.name} (requiredHp=${ctx.requiredHp}, requiredKw=${ctx.requiredKw}, shaftM=${ctx.shaftM}, travelM=${ctx.travelM})`);
    lines.forEach((line, i) => {
      const qty = Number(evaluateSafeExpression(line.quantityFormula, ctx));
      const ids = expandCandidates(resolved[i], ctx, catalog);
      const first = ids.length ? catalog.find((c) => c.id === ids[0])!.name : '—';
      const winner = resolved[i].findIndex((alt) => {
        if (alt.when && !evaluateSafeExpression(alt.when, ctx)) return false;
        return itemsForAlternative(alt, ctx, catalog).length > 0;
      });
      const via = winner >= 0 ? resolved[i][winner].label ?? '' : '';
      console.log(`  ${line.label.padEnd(24)} qty=${String(qty).padStart(4)} cand=${String(ids.length).padStart(3)}  via "${via}"  → ${first}`);
      if (qty > 0 && ids.length === 0) problems.push(`project ${t.name}: ${line.label} has no candidate`);
    });
  }
  // Narrow machine alternatives must match what their label claims.
  const m = lines.findIndex((l) => l.productRole === 'traction_machine');
  if (m >= 0) {
    console.log('\n== Machine alternatives by brand (project mode) ==');
    for (const t of TYPICAL_SPECS) {
      const ctx = buildFormulaContext(t.project, t.spec);
      console.log(`-- ${t.name}`);
      for (const alt of resolved[m]) {
        if (alt.when && !evaluateSafeExpression(alt.when, ctx)) continue;
        const brands = new Map<string, number>();
        for (const it of itemsForAlternative(alt, ctx, catalog)) brands.set(it.brandId ?? '(none)', (brands.get(it.brandId ?? '(none)') ?? 0) + 1);
        console.log(`   ${(alt.label ?? '').padEnd(30)} ${[...brands].map(([b, n]) => `${b}:${n}`).join(' ') || '—'}`);
      }
    }
  }
  return problems;
}

if (require.main === module) {
  const rawArg = process.argv.find((a) => a.startsWith('--raw='));
  const rawDir = rawArg ? rawArg.slice('--raw='.length) : path.join(REPO, 'catalog-data', 'raw');
  const seoFile = path.join(REPO, 'catalog-data', 'seo', 'catalog-seo-2026-10.json');
  if (!fs.existsSync(path.join(rawDir, 'products.curated.jsonl'))) {
    console.error(`No products.curated.jsonl in ${rawDir} (gitignored; pass --raw=<main checkout>/catalog-data/raw)`);
    process.exit(1);
  }
  const problems = runOfflineCheck(LINES, rawDir, seoFile);
  console.log(problems.length ? `\n${problems.length} problem(s):\n  ${problems.join('\n  ')}` : '\nAll lines OK.');
  process.exitCode = problems.length ? 1 : 0;
}
