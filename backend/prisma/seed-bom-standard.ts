/**
 * Seeds the default BOM pattern "Montra Standard — Traction": the 27 lines one
 * traction elevator needs (cabins are out of the BOM), each with ordered,
 * criteria-based alternatives that end in a broad category-only fallback —
 * except on RATED lines (ruling R13, see RATED_ROLES): machine, inverter, main
 * ropes and control panel end in "any origin/brand, rating ≥ required". Offers
 * sort by price, so a category-only fallback there would let a supplier who
 * stocks only an undersized part win; an unusual spec with no adequately rated
 * product shows as UNAVAILABLE for admin follow-up instead.
 *
 * Match checks (ruling R15): an alternative that matches no active product
 * only WARNS (it may be stocked later); the run fails only when a whole line
 * matches nothing (every alternative zero) — pass requireMatches: false to
 * skip that check.
 *
 * Idempotent: the pattern is matched by name (findFirst, there is no unique
 * index on name) and its lines are replaced on every run. Concurrent runs are
 * unsupported: two at once could each create the pattern. Categories and brands are looked up by slug; a missing slug fails loudly
 * and nothing is written. Spec literals (keys, values, units) were checked against
 * the catalogue applied to prod on 2026-10-03 — see bom-standard-offline-check.ts.
 *
 *   npx ts-node prisma/seed-bom-standard.ts [--dry-run]
 *   node dist/prisma/seed-bom-standard.js [--dry-run]      (prod, after deploy)
 */
import { BOMCategory, BOMUnit, Prisma, PrismaClient } from '@prisma/client';
import { itemsForAlternative, parseAlternatives } from '../src/projects/bom/alternatives';
import { ELIGIBLE_LISTING_WHERE } from '../src/projects/bom/availability';
import { BomAlternative, CatalogItem } from '../src/projects/bom/bom-types';
import { toNumber } from '../src/common/money.util';

export type AltDef = Omit<BomAlternative, 'categoryId' | 'brandIds'> & {
  categorySlug: string;
  brandSlugs?: string[];
};

export type LineDef = {
  label: string;
  productRole: string;
  bomCategory: BOMCategory;
  quantityFormula: string;
  unit: BOMUnit;
  alternatives: AltDef[];
};

export interface SeedReport {
  patternId: string | null;
  lines: Array<{ label: string; alternatives: Array<{ label: string; matches: number }> }>;
  errors: string[];
  warnings: string[];
}

export const PATTERN_NAME = 'Montra Standard — Traction';
export const PATTERN_DESCRIPTION = 'قالب مونترا القياسي لمصعد جر (لكل مصعد)';

/** Category-only last resort: keeps a narrow spec from ever leaving a line empty. */
const anyIn = (categorySlug: string, label = 'أي صنف في القسم'): AltDef => ({ label, categorySlug });

const ROPES = '(capacityKg > 630 ? 5 : 4)';

/**
 * Lines whose parts carry a rating the project depends on (ruling R13). Their
 * alternatives never fall back to category-only: each `when` branch ends in a
 * rating-preserving alternative (any origin/brand, rating ≥ required).
 */
export const RATED_ROLES = ['traction_machine', 'inverter', 'control_panel', 'main_rope'] as const;

export const LINES: LineDef[] = [
  {
    label: 'أبواب الأدوار', productRole: 'landing_door', bomCategory: 'DOOR', unit: 'PCS',
    quantityFormula: 'stops',
    alternatives: [
      { label: 'أوتوماتيك — نفس العرض والمنشأ المفضل', when: "doorType == 'AUTOMATIC'", categorySlug: 'automatic-doors',
        specs: [{ key: 'النوع', op: 'eq', value: 'باب دور (خارجي)' }, { key: 'العرض', op: 'eq', value: '=doorWidthCm', unit: 'سم' },
          { key: 'المنشأ', op: 'eq', value: '=originAr(doorOriginPreference)' }] },
      { label: 'أوتوماتيك — نفس العرض', when: "doorType == 'AUTOMATIC'", categorySlug: 'automatic-doors',
        specs: [{ key: 'النوع', op: 'eq', value: 'باب دور (خارجي)' }, { key: 'العرض', op: 'eq', value: '=doorWidthCm', unit: 'سم' }] },
      { label: 'أوتوماتيك — باب دور أي عرض', when: "doorType == 'AUTOMATIC'", categorySlug: 'automatic-doors',
        specs: [{ key: 'النوع', op: 'eq', value: 'باب دور (خارجي)' }] },
      { label: 'أوتوماتيك — أي صنف', when: "doorType == 'AUTOMATIC'", categorySlug: 'automatic-doors' },
      { label: 'نصف أوتوماتيك — نفس العرض والمنشأ المفضل', when: "doorType == 'SEMI_AUTOMATIC'", categorySlug: 'semi-automatic-doors',
        specs: [{ key: 'العرض', op: 'eq', value: '=doorWidthCm', unit: 'سم' }, { key: 'المنشأ', op: 'eq', value: '=originAr(doorOriginPreference)' }] },
      { label: 'نصف أوتوماتيك — نفس العرض', when: "doorType == 'SEMI_AUTOMATIC'", categorySlug: 'semi-automatic-doors',
        specs: [{ key: 'العرض', op: 'eq', value: '=doorWidthCm', unit: 'سم' }] },
      { label: 'نصف أوتوماتيك — أي عرض', when: "doorType == 'SEMI_AUTOMATIC'", categorySlug: 'semi-automatic-doors' },
    ],
  },
  {
    label: 'باب الكابينة', productRole: 'car_door', bomCategory: 'DOOR', unit: 'SET',
    quantityFormula: "doorType == 'AUTOMATIC' ? 1 : 0",
    alternatives: [
      { label: 'نفس العرض والمنشأ المفضل', categorySlug: 'automatic-doors',
        specs: [{ key: 'النوع', op: 'eq', value: 'باب كابينة (داخلي)' }, { key: 'العرض', op: 'eq', value: '=doorWidthCm', unit: 'سم' },
          { key: 'المنشأ', op: 'eq', value: '=originAr(doorOriginPreference)' }] },
      { label: 'نفس العرض', categorySlug: 'automatic-doors',
        specs: [{ key: 'النوع', op: 'eq', value: 'باب كابينة (داخلي)' }, { key: 'العرض', op: 'eq', value: '=doorWidthCm', unit: 'سم' }] },
      { label: 'أي عرض', categorySlug: 'automatic-doors', specs: [{ key: 'النوع', op: 'eq', value: 'باب كابينة (داخلي)' }] },
      anyIn('automatic-doors'),
    ],
  },
  {
    label: 'كوالين الأبواب', productRole: 'door_lock', bomCategory: 'DOOR', unit: 'PCS',
    quantityFormula: "doorType == 'SEMI_AUTOMATIC' ? stops : 0",
    alternatives: [
      // Loose parts (bridge, fork) carry no origin; complete locks/cams do.
      { label: 'كالون/كامة كاملة (تركي أو مصري)', categorySlug: 'door-locks',
        specs: [{ key: 'المنشأ', op: 'in', value: ['تركي', 'مصري'] }] },
      anyIn('door-locks'),
    ],
  },
  {
    label: 'الماكينة', productRole: 'traction_machine', bomCategory: 'MACHINE', unit: 'SET',
    quantityFormula: '1',
    alternatives: [
      { label: 'جير — المنشأ المفضل', when: "machineType == 'GEARED'", categorySlug: 'geared-machines',
        specs: [{ key: 'المنشأ', op: 'eq', value: '=originAr(machineOriginPreference)' }, { key: 'القدرة', op: 'gte', value: '=requiredHp', unit: 'حصان' }] },
      { label: 'جير — إيطالي', when: "machineType == 'GEARED'", categorySlug: 'geared-machines',
        specs: [{ key: 'المنشأ', op: 'eq', value: 'إيطالي' }, { key: 'القدرة', op: 'gte', value: '=requiredHp', unit: 'حصان' }] },
      // Montanari (and some Sicor) rows carry no المنشأ; Alberto Sassi is left out
      // because half its rows are Spanish-made.
      { label: 'جير — ماركة إيطالية', when: "machineType == 'GEARED'", categorySlug: 'geared-machines',
        brandSlugs: ['montanari', 'sicor', 'gem', 'primo'],
        specs: [{ key: 'القدرة', op: 'gte', value: '=requiredHp', unit: 'حصان' }] },
      { label: 'جير — تركي', when: "machineType == 'GEARED'", categorySlug: 'geared-machines',
        specs: [{ key: 'المنشأ', op: 'eq', value: 'تركي' }, { key: 'القدرة', op: 'gte', value: '=requiredHp', unit: 'حصان' }] },
      { label: 'جير — أي منشأ', when: "machineType == 'GEARED'", categorySlug: 'geared-machines',
        specs: [{ key: 'القدرة', op: 'gte', value: '=requiredHp', unit: 'حصان' }] },
      { label: 'جيرلس — نفس الحمولة أو أكبر', when: "machineType == 'GEARLESS'", categorySlug: 'gearless-machines',
        specs: [{ key: 'الحمولة', op: 'gte', value: '=capacityKg', unit: 'كجم' }] },
    ],
  },
  {
    label: 'الإنفرتر', productRole: 'inverter', bomCategory: 'CONTROLLER', unit: 'PCS',
    quantityFormula: '1',
    alternatives: [
      { label: 'قدرة كافية للماكينة', categorySlug: 'inverters-and-drives',
        specs: [{ key: 'القدرة', op: 'gte', value: '=requiredKw', unit: 'كيلو وات' }] },
    ],
  },
  {
    label: 'لوحة الكنترول', productRole: 'control_panel', bomCategory: 'CONTROLLER', unit: 'SET',
    quantityFormula: '1',
    alternatives: [
      { label: 'ميكروبروسيسور بعدد وقفات كافٍ', when: "controlType == 'MICROPROCESSOR'", categorySlug: 'control-panels',
        specs: [{ key: 'النوع', op: 'eq', value: 'كنترول ميكروبروسيسور' }, { key: 'عدد الوقفات', op: 'gte', value: '=stops' }] },
      // No "any microprocessor panel" step: it would accept the 8-stop panel
      // for a 12-stop shaft (R13). Panels without عدد الوقفات stay reachable
      // only by an admin pick.
      // Gearless panels are rated by the machine power they drive.
      { label: 'جيرلس بقدرة كافية للماكينة', when: "machineType == 'GEARLESS'", categorySlug: 'control-panels',
        specs: [{ key: 'النوع', op: 'eq', value: 'كنترول جيرلس' }, { key: 'قدرة الماكينة', op: 'gte', value: '=requiredKw', unit: 'كيلو وات' }] },
      { label: 'لوحة بعدد وقفات كافٍ', categorySlug: 'control-panels',
        specs: [{ key: 'عدد الوقفات', op: 'gte', value: '=stops' }] },
    ],
  },
  {
    label: 'دلائل الكابينة', productRole: 'car_guide_rail', bomCategory: 'RAIL', unit: 'PCS',
    quantityFormula: 'ceil(shaftM / 5) * 2',
    alternatives: [
      { label: 'دليل 16 مم', categorySlug: 'guide-rails',
        specs: [{ key: 'النوع', op: 'eq', value: 'دليل مصعد' }, { key: 'المقاس', op: 'eq', value: '16 مم' }] },
      { label: 'دليل 9 مم', categorySlug: 'guide-rails',
        specs: [{ key: 'النوع', op: 'eq', value: 'دليل مصعد' }, { key: 'المقاس', op: 'eq', value: '9 مم' }] },
      anyIn('guide-rails'),
    ],
  },
  {
    label: 'دلائل التقل', productRole: 'counterweight_guide_rail', bomCategory: 'RAIL', unit: 'PCS',
    quantityFormula: 'ceil(shaftM / 5) * 2',
    alternatives: [
      { label: 'دليل 9 مم', categorySlug: 'guide-rails',
        specs: [{ key: 'النوع', op: 'eq', value: 'دليل مصعد' }, { key: 'المقاس', op: 'eq', value: '9 مم' }] },
      { label: 'دليل 5 مم', categorySlug: 'guide-rails',
        specs: [{ key: 'النوع', op: 'eq', value: 'دليل مصعد' }, { key: 'المقاس', op: 'eq', value: '5 مم' }] },
      anyIn('guide-rails'),
    ],
  },
  {
    label: 'سبورتينات الدلائل', productRole: 'rail_bracket', bomCategory: 'RAIL', unit: 'PCS',
    quantityFormula: 'ceil(shaftM / 2) * 4',
    alternatives: [
      { label: 'سبورتينة دليل', categorySlug: 'rail-brackets-and-fishplates', specs: [{ key: 'النوع', op: 'eq', value: 'سبورتينة دليل' }] },
      anyIn('rail-brackets-and-fishplates'),
    ],
  },
  {
    label: 'فلانشات الوصل', productRole: 'rail_fishplate', bomCategory: 'RAIL', unit: 'PCS',
    quantityFormula: 'max(0, ceil(shaftM / 5) - 1) * 4',
    alternatives: [
      { label: 'فلانشة دليل', categorySlug: 'rail-brackets-and-fishplates', specs: [{ key: 'النوع', op: 'eq', value: 'فلانشة دليل' }] },
      anyIn('rail-brackets-and-fishplates'),
    ],
  },
  {
    label: 'كراسي الحركة', productRole: 'guide_shoe', bomCategory: 'RAIL', unit: 'PCS',
    quantityFormula: '8',
    alternatives: [
      { label: 'كرسي حركة (كابينة أو تقل)', categorySlug: 'guide-shoes-and-liners',
        specs: [{ key: 'النوع', op: 'in', value: ['كرسي كابينة', 'كرسي تقل', 'كرسي حركة'] }] },
      anyIn('guide-shoes-and-liners'),
    ],
  },
  {
    label: 'الحبال الصلب', productRole: 'main_rope', bomCategory: 'CABLE', unit: 'M',
    quantityFormula: `${ROPES} * ceil(travelM * 2 + 12)`,
    alternatives: [
      { label: 'حبال ماكينات الجيرلس', when: "machineType == 'GEARLESS'", categorySlug: 'steel-wire-ropes',
        specs: [{ key: 'الاستخدام', op: 'eq', value: 'ماكينات جيرلس' }] },
      { label: 'قطر 10 أو 11 مم', categorySlug: 'steel-wire-ropes', specs: [{ key: 'القطر', op: 'in', value: ['10 مم', '11 مم'] }] },
      { label: 'قطر 8 مم أو أكبر', categorySlug: 'steel-wire-ropes', specs: [{ key: 'القطر', op: 'gte', value: 8, unit: 'مم' }] },
    ],
  },
  {
    label: 'شدادات وكلبسات الحبال', productRole: 'rope_attachment', bomCategory: 'ACCESSORY', unit: 'PCS',
    quantityFormula: `${ROPES} * 2`,
    alternatives: [
      { label: 'شداد حبال', categorySlug: 'rope-attachments', specs: [{ key: 'النوع', op: 'in', value: ['شداد تيش', 'شداد حبال'] }] },
      anyIn('rope-attachments'),
    ],
  },
  {
    label: 'منظم السرعة والبراشوت', productRole: 'governor', bomCategory: 'SAFETY', unit: 'SET',
    quantityFormula: '1',
    alternatives: [
      { label: 'منظم سرعة علوي وسفلي', categorySlug: 'governors-and-safety-gear',
        specs: [{ key: 'النوع', op: 'in', value: ['منظم سرعة براشوت', 'جهاز منظم سرعة براشوت'] }, { key: 'الجزء', op: 'eq', value: 'علوي وسفلي' }] },
      { label: 'منظم سرعة براشوت', categorySlug: 'governors-and-safety-gear',
        specs: [{ key: 'النوع', op: 'in', value: ['منظم سرعة براشوت', 'جهاز منظم سرعة براشوت'] }] },
      anyIn('governors-and-safety-gear'),
    ],
  },
  {
    label: 'حبل منظم السرعة', productRole: 'governor_rope', bomCategory: 'CABLE', unit: 'M',
    quantityFormula: 'ceil(shaftM * 2 + 4)',
    alternatives: [
      { label: 'حبل براشوت', categorySlug: 'steel-wire-ropes', specs: [{ key: 'النوع', op: 'eq', value: 'حبل براشوت' }] },
      { label: 'قطر 6 أو 6.5 مم', categorySlug: 'steel-wire-ropes', specs: [{ key: 'القطر', op: 'in', value: ['6 مم', '6.5 مم'] }] },
      anyIn('steel-wire-ropes'),
    ],
  },
  {
    label: 'الكابل المرن', productRole: 'travelling_cable', bomCategory: 'CABLE', unit: 'M',
    quantityFormula: 'ceil(travelM + 10)',
    alternatives: [
      { label: 'كابل مرن', categorySlug: 'travelling-cables', specs: [{ key: 'النوع', op: 'eq', value: 'كابل مرن' }] },
      anyIn('travelling-cables'),
    ],
  },
  {
    label: 'أسلاك البئر', productRole: 'shaft_wiring', bomCategory: 'CABLE', unit: 'PCS',
    quantityFormula: 'ceil(shaftM / 50) + 1',
    alternatives: [
      { label: 'لفة سلك متعدد الأطراف', categorySlug: 'wires-and-rolls', specs: [{ key: 'النوع', op: 'eq', value: 'لفة سلك متعدد الأطراف' }] },
      { label: 'لفة سلك', categorySlug: 'wires-and-rolls', specs: [{ key: 'النوع', op: 'eq', value: 'لفة سلك' }] },
      anyIn('wires-and-rolls'),
    ],
  },
  {
    label: 'ترنكات وروزتات', productRole: 'trunking', bomCategory: 'ELECTRICAL', unit: 'PCS',
    quantityFormula: 'ceil(shaftM / 2)',
    alternatives: [
      { label: 'عود ترنك', categorySlug: 'terminals-and-trunking', specs: [{ key: 'النوع', op: 'eq', value: 'ترنك' }] },
      anyIn('terminals-and-trunking'),
    ],
  },
  {
    label: 'نهايات المشوار', productRole: 'limit_switch', bomCategory: 'SAFETY', unit: 'PCS',
    quantityFormula: '4',
    alternatives: [
      { label: 'نهاية مشوار', categorySlug: 'limit-switches', specs: [{ key: 'النوع', op: 'in', value: ['نهاية مشوار', 'نهايات مشوار'] }] },
      anyIn('limit-switches'),
    ],
  },
  {
    label: 'المفاتيح المغناطيسية', productRole: 'magnetic_switch', bomCategory: 'SAFETY', unit: 'PCS',
    quantityFormula: 'stops + 2',
    alternatives: [
      { label: 'مفتاح مغناطيس NO/NC', categorySlug: 'magnetic-switches',
        specs: [{ key: 'نوع التلامس', op: 'in', value: ['NO', 'NC', 'NO مفتوح', 'NC مقفول', 'مفتوح NO', 'مقفول NC'] }] },
      anyIn('magnetic-switches'),
    ],
  },
  {
    label: 'ستارة ضوئية / فوتوسيل', productRole: 'light_curtain', bomCategory: 'SAFETY', unit: 'PCS',
    quantityFormula: "doorType == 'AUTOMATIC' ? 1 : 0",
    alternatives: [
      { label: 'فوتوسيل ستارة', categorySlug: 'photocells-and-light-curtains', specs: [{ key: 'النوع', op: 'eq', value: 'فوتوسيل ستارة' }] },
      anyIn('photocells-and-light-curtains'),
    ],
  },
  {
    label: 'جهاز إنقاذ الطوارئ', productRole: 'emergency_rescue', bomCategory: 'SAFETY', unit: 'PCS',
    quantityFormula: '1',
    alternatives: [
      { label: 'جهاز/كنترول طوارئ', categorySlug: 'emergency-rescue-devices',
        specs: [{ key: 'النوع', op: 'in', value: ['جهاز إنقاذ طوارئ', 'كنترول طوارئ'] }] },
      anyIn('emergency-rescue-devices'),
    ],
  },
  {
    label: 'بوتونيرة الكابينة', productRole: 'car_operating_panel', bomCategory: 'CABIN_FIXTURES', unit: 'PCS',
    quantityFormula: '1',
    alternatives: [
      { label: 'بوتونيرة كابينة', categorySlug: 'car-operating-panels', specs: [{ key: 'النوع', op: 'eq', value: 'بوتونيرة كابينة' }] },
      anyIn('car-operating-panels'),
    ],
  },
  {
    label: 'طلبات الأدوار', productRole: 'landing_call_station', bomCategory: 'CABIN_FIXTURES', unit: 'PCS',
    quantityFormula: 'stops',
    alternatives: [
      { label: 'طلب / علبة طلبات دور', categorySlug: 'hall-call-stations',
        specs: [{ key: 'النوع', op: 'in', value: ['طلب لطش', 'علبة طلبات لاتش', 'طلب دور', 'علبة طلبات'] }] },
      anyIn('hall-call-stations'),
      anyIn('push-buttons-and-indicators', 'زراير ومبينات'),
    ],
  },
  {
    label: 'قطع التقل', productRole: 'counterweight_filler', bomCategory: 'ACCESSORY', unit: 'SET',
    quantityFormula: '1',
    alternatives: [
      { label: 'زهر تقل', categorySlug: 'counterweight-parts', specs: [{ key: 'النوع', op: 'eq', value: 'زهر تقل' }] },
      anyIn('counterweight-parts'),
    ],
  },
  {
    label: 'مسامير وأنكور', productRole: 'anchor_bolt', bomCategory: 'ACCESSORY', unit: 'PCS',
    quantityFormula: 'ceil(shaftM / 2) * 8',
    alternatives: [
      { label: 'مسمار تمدد (هيلتي)', categorySlug: 'bolts-beams-and-fixings', specs: [{ key: 'النوع', op: 'eq', value: 'مسمار تمدد' }] },
      { label: 'مسامير', categorySlug: 'bolts-beams-and-fixings', specs: [{ key: 'النوع', op: 'eq', value: 'مسامير' }] },
      anyIn('bolts-beams-and-fixings'),
    ],
  },
  {
    label: 'زيوت وشحوم', productRole: 'gear_oil', bomCategory: 'ACCESSORY', unit: 'PCS',
    quantityFormula: "machineType == 'GEARED' ? 1 : 0",
    alternatives: [
      { label: 'زيت تروس', categorySlug: 'oils-and-lubricants', specs: [{ key: 'النوع', op: 'eq', value: 'زيت تروس' }] },
      anyIn('oils-and-lubricants'),
    ],
  },
];

/** Categories the coverage report ignores by default (not part of a traction BOM). */
export const DEFAULT_EXCLUSION_SLUGS = [
  'contactors', 'circuit-breakers', 'relays', 'overload-relays', 'phase-protection', 'transformers-and-bridges', 'batteries-and-chargers',
  'control-cards', 'sheaves-and-pulleys', 'hydraulic-units', 'door-parts', 'passenger-cabins', 'decorative-cabins',
  'panoramic-cabins', 'freight-cabins', 'cabin-flooring', 'cabin-accessories', 'access-control', 'folding-doors',
  'home-lifts',
];

type Resolver = { categoryIdBySlug: Map<string, string>; brandIdBySlug: Map<string, string> };

/** Slug-based line definitions → typed alternatives. Pushes errors, never throws. */
export function resolveLines(
  lines: LineDef[],
  { categoryIdBySlug, brandIdBySlug }: Resolver,
  errors: string[],
): BomAlternative[][] {
  for (const line of lines) {
    for (const alt of line.alternatives) {
      if (!categoryIdBySlug.has(alt.categorySlug)) {
        errors.push(`unknown category slug: ${alt.categorySlug} (line ${line.label})`);
      }
      for (const b of alt.brandSlugs ?? []) {
        if (!brandIdBySlug.has(b)) errors.push(`unknown brand slug: ${b} (line ${line.label})`);
      }
    }
  }
  if (errors.length) return [];
  return lines.map((line) => {
    const raw = line.alternatives.map(({ categorySlug, brandSlugs, ...rest }) => ({
      ...rest,
      categoryId: categoryIdBySlug.get(categorySlug)!,
      ...(brandSlugs?.length ? { brandIds: brandSlugs.map((b) => brandIdBySlug.get(b)!) } : {}),
    }));
    try {
      return parseAlternatives(raw);
    } catch (err) {
      errors.push(`line ${line.label}: ${(err as Error).message}`);
      return [];
    }
  });
}

/** Coverage-mode match counts ("=" values are wildcards). */
export function matchReport(
  lines: LineDef[],
  resolved: BomAlternative[][],
  catalog: CatalogItem[],
): SeedReport['lines'] {
  return lines.map((line, i) => ({
    label: line.label,
    alternatives: resolved[i].map((alt, j) => ({
      label: alt.label ?? line.alternatives[j].categorySlug,
      matches: itemsForAlternative(alt, null, catalog).length,
    })),
  }));
}

/** Legacy BomPatternItem.categoryId: the one category all alternatives share, else null. */
export function legacyCategoryId(alts: BomAlternative[]): string | null {
  const ids = new Set(alts.map((a) => a.categoryId));
  return ids.size === 1 ? [...ids][0] : null;
}

/** Same query as BomResolverService.loadCatalog (the seeder runs outside Nest). */
async function loadCatalog(prisma: PrismaClient): Promise<CatalogItem[]> {
  const items = await prisma.item.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      categoryId: true,
      brandId: true,
      specifications: true,
      category: { select: { parentId: true } },
      supplierListings: { where: ELIGIBLE_LISTING_WHERE, select: { supplierPrice: true } },
    },
  });
  return items.map((it) => ({
    id: it.id,
    name: it.name,
    categoryId: it.categoryId,
    categoryParentId: it.category?.parentId ?? null,
    brandId: it.brandId ?? null,
    specifications: (it.specifications as Record<string, unknown> | null) ?? null,
    minSupplierPrice: it.supplierListings.length
      ? Math.min(...it.supplierListings.map((l) => toNumber(l.supplierPrice)))
      : null,
  }));
}

export async function seedBomStandard(
  prisma: PrismaClient,
  opts: { dryRun: boolean; requireMatches?: boolean; lines?: LineDef[] },
): Promise<SeedReport> {
  const { dryRun, requireMatches = true, lines = LINES } = opts;
  const report: SeedReport = { patternId: null, lines: [], errors: [], warnings: [] };

  const [categories, brands] = await Promise.all([
    prisma.category.findMany({ select: { id: true, slug: true } }),
    prisma.brand.findMany({ select: { id: true, slug: true } }),
  ]);
  const categoryIdBySlug = new Map(categories.map((c) => [c.slug, c.id]));
  const brandIdBySlug = new Map(brands.map((b) => [b.slug, b.id]));

  const resolved = resolveLines(lines, { categoryIdBySlug, brandIdBySlug }, report.errors);
  if (report.errors.length) return report;

  const catalog = await loadCatalog(prisma);
  report.lines = matchReport(lines, resolved, catalog);
  for (const line of report.lines) {
    for (const alt of line.alternatives) {
      if (alt.matches === 0) report.warnings.push(`line ${line.label} → "${alt.label}" matches no active product`);
    }
    if (requireMatches && line.alternatives.every((a) => a.matches === 0)) {
      report.errors.push(`line ${line.label} matches no active product`);
    }
  }
  console.table(
    report.lines.flatMap((l) => l.alternatives.map((a) => ({ line: l.label, alternative: a.label, matches: a.matches }))),
  );
  report.warnings.forEach((w) => console.warn(`warning: ${w}`));
  if (report.errors.length) return report;

  const exclusionIds: string[] = [];
  for (const slug of DEFAULT_EXCLUSION_SLUGS) {
    const id = categoryIdBySlug.get(slug);
    if (id) exclusionIds.push(id);
    else report.warnings.push(`coverage exclusion skipped, unknown category slug: ${slug}`);
  }

  if (dryRun) return report;

  report.patternId = await prisma.$transaction(async (tx) => {
    const data = {
      name: PATTERN_NAME,
      description: PATTERN_DESCRIPTION,
      priority: 100,
      isActive: true,
      coverageExclusions: { categoryIds: exclusionIds, itemIds: [] },
    };
    const existing = await tx.bomPattern.findFirst({ where: { name: PATTERN_NAME }, select: { id: true } });
    const pattern = existing
      ? await tx.bomPattern.update({ where: { id: existing.id }, data })
      : await tx.bomPattern.create({ data });
    await tx.bomPatternItem.deleteMany({ where: { patternId: pattern.id } });
    await tx.bomPatternItem.createMany({
      data: lines.map((line, i) => ({
        patternId: pattern.id,
        label: line.label,
        productRole: line.productRole,
        bomCategory: line.bomCategory,
        quantityFormula: line.quantityFormula,
        unit: line.unit,
        requiredAttributes: {},
        alternatives: resolved[i] as unknown as Prisma.InputJsonValue,
        categoryId: legacyCategoryId(resolved[i]),
        sortOrder: i,
      })),
    });
    return pattern.id;
  });
  return report;
}

if (require.main === module) {
  const prisma = new PrismaClient();
  const dryRun = process.argv.includes('--dry-run');
  seedBomStandard(prisma, { dryRun })
    .then((r) => {
      if (r.errors.length) {
        console.error(r.errors.join('\n'));
        process.exitCode = 1;
      } else {
        console.log(dryRun ? 'Dry run OK — nothing written.' : `Pattern ${r.patternId} written.`);
      }
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
