/**
 * Montra Cabin Studio (Task 4) — appearance specs, render slots, new finish
 * options and reference designs on top of the standard cabin catalog.
 *
 * Consumes `seed-cabin-standard-catalog.ts` + `seed-cabin-catalog-content.ts`:
 * this script assumes the eight standard groups (WALL_MATERIAL, CEILING_DESIGN,
 * FLOOR_MARBLE, DOOR_STYLE, CONTROL_PANEL, HANDRAIL, MIRROR, LIGHTING) and their
 * options already exist and FAILS LOUD (throws) if one is missing — run those
 * two seeders first.
 *
 * What it does, in order:
 *   1. Sets `CabinOptionGroup.renderSlot` on each of the eight groups so the
 *      studio's 3D preview knows which slot a group's picks render onto.
 *   2. Merges a `specs.appearance`-shaped object into every existing standard
 *      option's `specs` (colorHex/finish/metalness/roughness/…). MERGED, never
 *      replaced — an admin's own keys survive.
 *   3. Adds a handful of new finish options the reference designs below need
 *      (upsert by code), each carrying its own appearance from the start, and
 *      prices them for every manufacturer who already prices something else in
 *      the same group — at that manufacturer's median rate for the group — so
 *      picking a new option never 422s a quote for lack of a price. Never
 *      overwrites a price a manufacturer already entered (create-only, same
 *      rule as seed-cabin-catalog-content.ts).
 *   4. Creates ~12 reference `CabinModel` rows (by code, create-only) spanning
 *      the four elevator types and seven styles, and gives three pre-existing
 *      models (ECONOMY_PAINTED, CLASSIC_STAINLESS, LUXURY_GOLD_MIRROR) a
 *      styleCode when they have none. Every design's dimensions and door
 *      placement are asserted against `designProblem()` up front — a design
 *      that fails the type's own engineering limits throws before any write.
 *
 * Re-run safe, and it never undoes admin curation: every reference design (and
 * every pick it names) is validated BEFORE the first write, so a bad design
 * throws with nothing written. A reference model that already exists is only
 * gap-filled (styleCode / ratedLoadKg when null) — its isActive, isFeatured,
 * names, descriptions, dimensions, doors, elevatorType and option links are
 * the admin's. Existing finish options keep their name; appearance keys are
 * re-merged into specs (an admin's other keys survive). Prices are
 * create-only.
 *
 * Deliberately NOT run automatically on deploy, same as seed-cabin-catalog-content.ts:
 * `npm run prisma:seed:cabin-studio` (or `node dist/prisma/seed-cabin-studio.js`
 * once built), after the standard-catalog + catalog-content seeders.
 */
import { PrismaClient, CabinRenderSlot, Prisma } from '@prisma/client';
import { ELEVATOR_TYPES, designProblem, type ElevatorType, type DoorOpening } from '../src/cabin/elevator-types';

// ── Render slots ──────────────────────────────────────────────────────────

const SLOT_BY_GROUP: Record<string, CabinRenderSlot> = {
  WALL_MATERIAL: 'WALL',
  CEILING_DESIGN: 'CEILING',
  FLOOR_MARBLE: 'FLOOR',
  DOOR_STYLE: 'DOOR',
  CONTROL_PANEL: 'COP',
  HANDRAIL: 'HANDRAIL',
  MIRROR: 'MIRROR',
  LIGHTING: 'LIGHTING',
};

const GROUP_CODES = Object.keys(SLOT_BY_GROUP);

interface Appearance {
  colorHex: string;
  finish: string;
  metalness: number;
  roughness: number;
  textureUrl?: string;
  pattern?: string;
}

/** specs.appearance for every option `seed-cabin-catalog-content.ts` already
 * created, keyed by option code. Every one of its 31 codes must appear here —
 * the verification step below checks that no active option is left without a
 * colorHex. */
const APPEARANCE: Record<string, Appearance> = {
  // WALL_MATERIAL
  PAINTED_STEEL: { colorHex: '#c4c8cb', finish: 'PAINT', metalness: 0.05, roughness: 0.5 },
  WOOD_VENEER_HPL: { colorHex: '#8a5a36', finish: 'WOOD', metalness: 0, roughness: 0.6, textureUrl: '/materials/cabin/walnut.webp' },
  STAINLESS_304_BRUSHED: { colorHex: '#c9ced3', finish: 'METAL', metalness: 0.85, roughness: 0.34, textureUrl: '/materials/cabin/steel.webp', pattern: 'hairline' },
  STAINLESS_MIRROR: { colorHex: '#d8dcdf', finish: 'METAL', metalness: 0.95, roughness: 0.08, textureUrl: '/materials/cabin/steel.webp', pattern: 'mirror' },
  GOLD_MIRROR_PVD: { colorHex: '#d4af37', finish: 'METAL', metalness: 0.9, roughness: 0.15, pattern: 'mirror' },
  ROSE_GOLD_HAIRLINE_PVD: { colorHex: '#b76e79', finish: 'METAL', metalness: 0.85, roughness: 0.3, pattern: 'hairline' },
  // CEILING_DESIGN
  PAINTED_WITH_SPOTS: { colorHex: '#f2f2ef', finish: 'PAINT', metalness: 0.05, roughness: 0.4 },
  STAINLESS_LED_FRAME: { colorHex: '#cfd3d6', finish: 'METAL', metalness: 0.8, roughness: 0.3, textureUrl: '/materials/cabin/steel.webp' },
  WOODEN_SLAT: { colorHex: '#9c6b3f', finish: 'WOOD', metalness: 0, roughness: 0.55, textureUrl: '/materials/cabin/walnut.webp', pattern: 'slat' },
  BACKLIT_ACRYLIC: { colorHex: '#fbfbf6', finish: 'LAMINATE', metalness: 0, roughness: 0.2 },
  // FLOOR_MARBLE
  PVC_VINYL: { colorHex: '#8f9296', finish: 'LAMINATE', metalness: 0, roughness: 0.45 },
  GRANITE: { colorHex: '#6f7379', finish: 'STONE', metalness: 0, roughness: 0.3, textureUrl: '/materials/cabin/granite.webp' },
  BOTTICINO_MARBLE: { colorHex: '#d9cdb8', finish: 'STONE', metalness: 0, roughness: 0.28, textureUrl: '/materials/cabin/marble.webp' },
  CARRARA_MARBLE: { colorHex: '#eceae6', finish: 'STONE', metalness: 0, roughness: 0.25, textureUrl: '/materials/cabin/marble.webp' },
  // DOOR_STYLE
  CENTRE_OPENING_PAINTED: { colorHex: '#e7e7e2', finish: 'PAINT', metalness: 0.05, roughness: 0.45 },
  CENTRE_OPENING_STAINLESS: { colorHex: '#c9ced3', finish: 'METAL', metalness: 0.8, roughness: 0.32, textureUrl: '/materials/cabin/steel.webp' },
  TELESCOPIC_SIDE: { colorHex: '#c3c7cb', finish: 'METAL', metalness: 0.8, roughness: 0.3, textureUrl: '/materials/cabin/steel.webp' },
  GLASS_AUTOMATIC: { colorHex: '#cfe7ea', finish: 'GLASS', metalness: 0.1, roughness: 0.05 },
  // CONTROL_PANEL
  STAINLESS_BUTTONS_DOT_MATRIX: { colorHex: '#c9ced3', finish: 'METAL', metalness: 0.75, roughness: 0.35 },
  STAINLESS_BUTTONS_LCD: { colorHex: '#c9ced3', finish: 'METAL', metalness: 0.75, roughness: 0.32 },
  GLASS_TOUCH_LCD: { colorHex: '#15171a', finish: 'GLASS', metalness: 0.2, roughness: 0.1 },
  FULL_HEIGHT_COLUMN: { colorHex: '#b7bcc0', finish: 'METAL', metalness: 0.8, roughness: 0.28 },
  // HANDRAIL
  ROUND_STAINLESS: { colorHex: '#c9ced3', finish: 'METAL', metalness: 0.85, roughness: 0.3 },
  FLAT_STAINLESS: { colorHex: '#c9ced3', finish: 'METAL', metalness: 0.82, roughness: 0.32 },
  WOODEN: { colorHex: '#7a5a3a', finish: 'WOOD', metalness: 0, roughness: 0.55 },
  // MIRROR
  HALF_BACK_WALL: { colorHex: '#dfe6e8', finish: 'METAL', metalness: 0.95, roughness: 0.05, pattern: 'mirror' },
  SIDE_WALL: { colorHex: '#dfe6e8', finish: 'METAL', metalness: 0.95, roughness: 0.05, pattern: 'mirror' },
  FULL_BACK_WALL: { colorHex: '#dfe6e8', finish: 'METAL', metalness: 0.95, roughness: 0.05, pattern: 'mirror' },
  // LIGHTING (non-visual on the walls; colorHex is the light's own tint)
  LED_SPOTS: { colorHex: '#fff6e0', finish: 'PAINT', metalness: 0, roughness: 0.2 },
  LED_STRIP_PERIMETER: { colorHex: '#fff6e0', finish: 'PAINT', metalness: 0, roughness: 0.2 },
  SPOTS_AND_STRIP: { colorHex: '#fff6e0', finish: 'PAINT', metalness: 0, roughness: 0.2 },
};

interface NewOptionSeed {
  group: string;
  code: string;
  name: string;
  nameAr: string;
  appearance: Appearance;
}

/** New finish options the reference designs below need. Priced per-manufacturer
 * at median-of-group so an existing manufacturer can quote them immediately. */
const NEW_OPTIONS: NewOptionSeed[] = [
  { group: 'WALL_MATERIAL', code: 'LAMINATE_WHITE_GLOSS', name: 'White gloss laminate', nameAr: 'لامينيت أبيض لامع', appearance: { colorHex: '#f3f3f1', finish: 'LAMINATE', metalness: 0, roughness: 0.18 } },
  { group: 'WALL_MATERIAL', code: 'STAINLESS_HAIRLINE_BLACK', name: 'Black hairline stainless (PVD)', nameAr: 'ستانلس أسود مخطط (PVD)', appearance: { colorHex: '#2a2c30', finish: 'METAL', metalness: 0.85, roughness: 0.32, textureUrl: '/materials/cabin/steel.webp' } },
  { group: 'WALL_MATERIAL', code: 'WOOD_OAK_LIGHT', name: 'Light oak veneer', nameAr: 'قشرة بلوط فاتح', appearance: { colorHex: '#c8a27a', finish: 'WOOD', metalness: 0, roughness: 0.6, textureUrl: '/materials/cabin/walnut.webp' } },
  { group: 'WALL_MATERIAL', code: 'PAINTED_HOSPITAL_WHITE', name: 'Antibacterial white paint', nameAr: 'دهان أبيض مضاد للبكتيريا', appearance: { colorHex: '#eef1f0', finish: 'PAINT', metalness: 0.05, roughness: 0.45 } },
  { group: 'WALL_MATERIAL', code: 'STAINLESS_CHECKER_HEAVY', name: 'Heavy-duty patterned stainless', nameAr: 'ستانلس منقوش شديد التحمل', appearance: { colorHex: '#aeb3b8', finish: 'METAL', metalness: 0.75, roughness: 0.45, textureUrl: '/materials/cabin/steel.webp', pattern: 'checker' } },
  { group: 'FLOOR_MARBLE', code: 'RUBBER_STUD_GREY', name: 'Studded rubber (grey)', nameAr: 'مطاط منقّط رمادي', appearance: { colorHex: '#55595e', finish: 'FABRIC', metalness: 0, roughness: 0.9, pattern: 'studs' } },
  { group: 'FLOOR_MARBLE', code: 'VINYL_HOSPITAL', name: 'Hospital-grade vinyl', nameAr: 'فينيل طبي', appearance: { colorHex: '#9fb5b0', finish: 'LAMINATE', metalness: 0, roughness: 0.5 } },
  { group: 'FLOOR_MARBLE', code: 'CHECKER_PLATE_ALU', name: 'Aluminium checker plate', nameAr: 'ألومنيوم مضلع', appearance: { colorHex: '#b9bcbf', finish: 'METAL', metalness: 0.7, roughness: 0.4, pattern: 'checker' } },
  { group: 'CEILING_DESIGN', code: 'FLAT_PANEL_LED', name: 'Flat LED panel', nameAr: 'لوح LED مسطح', appearance: { colorHex: '#f4f6f8', finish: 'PAINT', metalness: 0.1, roughness: 0.3 } },
];

// ── Reference designs ────────────────────────────────────────────────────

interface ModelSeed {
  code: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  elevatorType: ElevatorType;
  styleCode: string;
  isFeatured: boolean;
  /** Size preset code from elevator-types.ts sizePresets. */
  preset: string;
  /** "GROUP_CODE:OPTION_CODE" — resolved to option ids at seed time. */
  picks: string[];
  /** Overrides the type's default door opening (e.g. freight VERTICAL_BIPARTING). */
  doorOpening?: DoorOpening;
  sortOrder: number;
}

const MODELS: ModelSeed[] = [
  {
    code: 'PAX_MODERN_GRAPHITE',
    name: 'Modern Graphite',
    nameAr: 'عصري جرافيت',
    description: 'Black hairline stainless with a stainless LED-frame ceiling — a clean, modern lobby cabin.',
    descriptionAr: 'ستانلس أسود مخطط مع سقف استانلس بإطار LED — كابينة عصرية للمداخل.',
    elevatorType: 'PASSENGER', styleCode: 'MODERN', isFeatured: true, preset: 'P630', sortOrder: 10,
    picks: [
      'WALL_MATERIAL:STAINLESS_HAIRLINE_BLACK',
      'CEILING_DESIGN:STAINLESS_LED_FRAME',
      'FLOOR_MARBLE:GRANITE',
      'DOOR_STYLE:CENTRE_OPENING_STAINLESS',
      'CONTROL_PANEL:STAINLESS_BUTTONS_LCD',
      'MIRROR:HALF_BACK_WALL',
    ],
  },
  {
    code: 'PAX_CLASSIC_WALNUT',
    name: 'Classic Walnut',
    nameAr: 'كلاسيك جوز',
    description: 'Wood veneer walls, wooden slat ceiling and Botticino marble for a timeless lobby.',
    descriptionAr: 'حوائط قشرة خشب وسقف شرائح خشبية ورخام بوتيتشينو — كابينة كلاسيكية.',
    elevatorType: 'PASSENGER', styleCode: 'CLASSIC', isFeatured: true, preset: 'P800', sortOrder: 11,
    picks: [
      'WALL_MATERIAL:WOOD_VENEER_HPL',
      'CEILING_DESIGN:WOODEN_SLAT',
      'FLOOR_MARBLE:BOTTICINO_MARBLE',
      'DOOR_STYLE:CENTRE_OPENING_STAINLESS',
      'CONTROL_PANEL:STAINLESS_BUTTONS_DOT_MATRIX',
      'HANDRAIL:WOODEN',
    ],
  },
  {
    code: 'PAX_LUXURY_GOLD',
    name: 'Luxury Gold',
    nameAr: 'لوكس ذهبي',
    description: 'Gold mirror PVD, backlit acrylic ceiling and Carrara marble behind a glass automatic door.',
    descriptionAr: 'ذهبي مراية PVD وسقف أكريليك مضيء ورخام كرارة خلف باب زجاج أوتوماتيك.',
    elevatorType: 'PASSENGER', styleCode: 'LUXURY', isFeatured: true, preset: 'P1000', sortOrder: 12,
    picks: [
      'WALL_MATERIAL:GOLD_MIRROR_PVD',
      'CEILING_DESIGN:BACKLIT_ACRYLIC',
      'FLOOR_MARBLE:CARRARA_MARBLE',
      'DOOR_STYLE:GLASS_AUTOMATIC',
      'CONTROL_PANEL:FULL_HEIGHT_COLUMN',
      'MIRROR:FULL_BACK_WALL',
      'HANDRAIL:FLAT_STAINLESS',
    ],
  },
  {
    code: 'PAX_MINIMAL_WHITE',
    name: 'Minimal White',
    nameAr: 'بسيط أبيض',
    description: 'White gloss laminate walls with a plain painted ceiling — the no-frills option.',
    descriptionAr: 'حوائط لامينيت أبيض لامع وسقف مدهون بسيط — بدون إضافات.',
    elevatorType: 'PASSENGER', styleCode: 'MINIMAL', isFeatured: false, preset: 'P630', sortOrder: 13,
    picks: [
      'WALL_MATERIAL:LAMINATE_WHITE_GLOSS',
      'CEILING_DESIGN:PAINTED_WITH_SPOTS',
      'FLOOR_MARBLE:PVC_VINYL',
      'DOOR_STYLE:CENTRE_OPENING_PAINTED',
      'CONTROL_PANEL:STAINLESS_BUTTONS_DOT_MATRIX',
    ],
  },
  {
    code: 'PAX_NATURE_OAK',
    name: 'Nature Oak',
    nameAr: 'طبيعي بلوط',
    description: 'Light oak veneer with a wooden slat ceiling and a granite floor.',
    descriptionAr: 'قشرة بلوط فاتح وسقف شرائح خشبية وأرضية جرانيت.',
    elevatorType: 'PASSENGER', styleCode: 'NATURE', isFeatured: false, preset: 'P800', sortOrder: 14,
    picks: [
      'WALL_MATERIAL:WOOD_OAK_LIGHT',
      'CEILING_DESIGN:WOODEN_SLAT',
      'FLOOR_MARBLE:GRANITE',
      'DOOR_STYLE:CENTRE_OPENING_STAINLESS',
      'CONTROL_PANEL:STAINLESS_BUTTONS_DOT_MATRIX',
      'HANDRAIL:WOODEN',
    ],
  },
  {
    code: 'BED_CARE_STANDARD',
    name: 'Care Standard',
    nameAr: 'رعاية قياسي',
    description: 'Antibacterial white paint, hospital-grade vinyl and a flat LED ceiling for standard-bed hospital lifts.',
    descriptionAr: 'دهان أبيض مضاد للبكتيريا وفينيل طبي وسقف LED مسطح — لمصاعد الأسرّة القياسية.',
    elevatorType: 'BED', styleCode: 'HEALTHCARE', isFeatured: true, preset: 'B1275', sortOrder: 15,
    picks: [
      'WALL_MATERIAL:PAINTED_HOSPITAL_WHITE',
      'CEILING_DESIGN:FLAT_PANEL_LED',
      'FLOOR_MARBLE:VINYL_HOSPITAL',
      'DOOR_STYLE:CENTRE_OPENING_STAINLESS',
      'CONTROL_PANEL:STAINLESS_BUTTONS_LCD',
      'HANDRAIL:ROUND_STAINLESS',
    ],
  },
  {
    code: 'BED_CARE_ICU',
    name: 'Care ICU',
    nameAr: 'رعاية عناية مركزة',
    description: 'Brushed stainless walls with hospital-grade vinyl for the largest bed cars (ICU / attendants).',
    descriptionAr: 'حوائط استانلس مصنفر وفينيل طبي — لأكبر كابينات نقل الأسرّة (عناية مركزة).',
    elevatorType: 'BED', styleCode: 'HEALTHCARE', isFeatured: false, preset: 'B2000', sortOrder: 16,
    picks: [
      'WALL_MATERIAL:STAINLESS_304_BRUSHED',
      'CEILING_DESIGN:FLAT_PANEL_LED',
      'FLOOR_MARBLE:VINYL_HOSPITAL',
      'DOOR_STYLE:CENTRE_OPENING_STAINLESS',
      'CONTROL_PANEL:STAINLESS_BUTTONS_LCD',
      'HANDRAIL:ROUND_STAINLESS',
    ],
  },
  {
    code: 'FRT_INDUSTRIAL_PALLET',
    name: 'Industrial Pallet',
    nameAr: 'صناعي طبليات',
    description: 'Heavy-duty patterned stainless walls over an aluminium checker-plate floor for pallet freight.',
    descriptionAr: 'حوائط ستانلس منقوش شديد التحمل وأرضية ألومنيوم مضلع — لنقل الطبليات.',
    elevatorType: 'FREIGHT', styleCode: 'INDUSTRIAL', isFeatured: true, preset: 'F2000', sortOrder: 17,
    picks: [
      'WALL_MATERIAL:STAINLESS_CHECKER_HEAVY',
      'CEILING_DESIGN:PAINTED_WITH_SPOTS',
      'FLOOR_MARBLE:CHECKER_PLATE_ALU',
      'DOOR_STYLE:CENTRE_OPENING_STAINLESS',
      'CONTROL_PANEL:STAINLESS_BUTTONS_DOT_MATRIX',
      'LIGHTING:LED_SPOTS',
    ],
  },
  {
    code: 'FRT_INDUSTRIAL_HEAVY',
    name: 'Industrial Heavy',
    nameAr: 'صناعي ثقيل',
    description: 'Same heavy-duty finish as Industrial Pallet, sized up with a vertical-biparting door for the largest goods cars.',
    descriptionAr: 'نفس تشطيب الطبليات الشديد التحمل، بحجم أكبر وباب رأسي ثنائي الفتح لأكبر كابينات البضائع.',
    elevatorType: 'FREIGHT', styleCode: 'INDUSTRIAL', isFeatured: false, preset: 'F3000', sortOrder: 18,
    doorOpening: 'VERTICAL_BIPARTING',
    picks: [
      'WALL_MATERIAL:STAINLESS_CHECKER_HEAVY',
      'CEILING_DESIGN:PAINTED_WITH_SPOTS',
      'FLOOR_MARBLE:CHECKER_PLATE_ALU',
      'DOOR_STYLE:CENTRE_OPENING_STAINLESS',
      'CONTROL_PANEL:STAINLESS_BUTTONS_DOT_MATRIX',
      'LIGHTING:LED_SPOTS',
    ],
  },
  {
    code: 'HOME_MODERN',
    name: 'Home Modern',
    nameAr: 'منزلي عصري',
    description: 'Black hairline stainless and a stainless LED-frame ceiling, scaled for a home lift.',
    descriptionAr: 'ستانلس أسود مخطط وسقف استانلس بإطار LED — بمقاس المصعد المنزلي.',
    elevatorType: 'HOME', styleCode: 'MODERN', isFeatured: true, preset: 'H320', sortOrder: 19,
    picks: [
      'WALL_MATERIAL:STAINLESS_HAIRLINE_BLACK',
      'CEILING_DESIGN:STAINLESS_LED_FRAME',
      'FLOOR_MARBLE:GRANITE',
      'DOOR_STYLE:CENTRE_OPENING_STAINLESS',
      'CONTROL_PANEL:GLASS_TOUCH_LCD',
    ],
  },
  {
    code: 'HOME_LUXURY',
    name: 'Home Luxury',
    nameAr: 'منزلي فاخر',
    description: 'Rose gold hairline PVD and Carrara marble behind a glass automatic door, for the largest home car.',
    descriptionAr: 'روز جولد هيرلاين PVD ورخام كرارة خلف باب زجاج أوتوماتيك — لأكبر مقاس منزلي.',
    elevatorType: 'HOME', styleCode: 'LUXURY', isFeatured: false, preset: 'H400', sortOrder: 20,
    picks: [
      'WALL_MATERIAL:ROSE_GOLD_HAIRLINE_PVD',
      'CEILING_DESIGN:BACKLIT_ACRYLIC',
      'FLOOR_MARBLE:CARRARA_MARBLE',
      'DOOR_STYLE:GLASS_AUTOMATIC',
      'CONTROL_PANEL:FULL_HEIGHT_COLUMN',
      'MIRROR:FULL_BACK_WALL',
    ],
  },
  {
    code: 'HOME_MINIMAL',
    name: 'Home Minimal',
    nameAr: 'منزلي بسيط',
    description: 'White gloss laminate on the smallest home car — the entry-level villa lift.',
    descriptionAr: 'لامينيت أبيض لامع على أصغر مقاس منزلي — مصعد الفيلات الاقتصادي.',
    elevatorType: 'HOME', styleCode: 'MINIMAL', isFeatured: false, preset: 'H250', sortOrder: 21,
    picks: [
      'WALL_MATERIAL:LAMINATE_WHITE_GLOSS',
      'CEILING_DESIGN:PAINTED_WITH_SPOTS',
      'FLOOR_MARBLE:PVC_VINYL',
      'DOOR_STYLE:CENTRE_OPENING_PAINTED',
      'CONTROL_PANEL:STAINLESS_BUTTONS_DOT_MATRIX',
    ],
  },
];

/** Existing standard models (seed-cabin-catalog-content.ts) updated in place
 * with an elevatorType + style so they show up as PASSENGER reference designs
 * too. Dimensions are left untouched — all three already fall inside the
 * PASSENGER profile. */
const STYLE_UPDATES: Array<{ code: string; styleCode: string }> = [
  { code: 'ECONOMY_PAINTED', styleCode: 'MINIMAL' },
  { code: 'CLASSIC_STAINLESS', styleCode: 'MODERN' },
  { code: 'LUXURY_GOLD_MIRROR', styleCode: 'LUXURY' },
];

// ── Helpers ───────────────────────────────────────────────────────────────

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function presetFor(elevatorType: ElevatorType, presetCode: string) {
  const profile = ELEVATOR_TYPES.find((t) => t.code === elevatorType);
  if (!profile) throw new Error(`Unknown elevator type ${elevatorType}`);
  const preset = profile.sizePresets.find((p) => p.code === presetCode);
  if (!preset) {
    throw new Error(`Unknown size preset ${presetCode} for ${elevatorType} — check elevator-types.ts`);
  }
  return { profile, preset };
}

/** One door, centred on FRONT, sized/placed at the type's own defaults. */
function frontDoor(profile: (typeof ELEVATOR_TYPES)[number], widthMm: number, opening?: DoorOpening) {
  const doorWidthMm = profile.defaults.doorWidthMm;
  return [
    {
      wall: 'FRONT',
      offsetMm: Math.round((widthMm - doorWidthMm) / 2),
      widthMm: doorWidthMm,
      heightMm: profile.defaults.doorHeightMm,
      opening: opening ?? profile.defaults.opening,
    },
  ];
}

export interface StudioSeedSummary {
  groupsSlotted: number;
  appearanceMerged: number;
  optionsCreated: number;
  optionsLeftAlone: number;
  pricesCreated: number;
  pricesLeftAlone: number;
  modelsCreated: number;
  /** Existing reference models that had a null styleCode/ratedLoadKg filled. */
  modelsUpdated: number;
  /** Existing reference models left exactly as the admin has them. */
  modelsLeftAlone: number;
  stylesUpdated: number;
}

export const seedCabinStudio = async (
  prisma = new PrismaClient(),
  opts: { disconnect?: boolean } = {},
): Promise<StudioSeedSummary> => {
  const summary: StudioSeedSummary = {
    groupsSlotted: 0,
    appearanceMerged: 0,
    optionsCreated: 0,
    optionsLeftAlone: 0,
    pricesCreated: 0,
    pricesLeftAlone: 0,
    modelsCreated: 0,
    modelsUpdated: 0,
    modelsLeftAlone: 0,
    stylesUpdated: 0,
  };

  try {
    // ── 1. Groups must already exist — fail loud otherwise ────────────────
    const groupRows = await prisma.cabinOptionGroup.findMany({
      where: { code: { in: GROUP_CODES } },
    });
    const groupByCode = new Map(groupRows.map((g) => [g.code, g]));
    for (const code of GROUP_CODES) {
      if (!groupByCode.has(code)) {
        throw new Error(
          `Cabin option group '${code}' not found. Run seed-cabin-standard-catalog.ts ` +
            'and seed-cabin-catalog-content.ts before seed-cabin-studio.ts.',
        );
      }
    }

    // ── 1b. Validate every reference design BEFORE the first write ───────
    // A design that fails its own type's engineering limits, or names a pick
    // that is neither an existing option nor one this run adds, throws here
    // with nothing written.
    const newOptionKeys = new Set(NEW_OPTIONS.map((o) => `${o.group}:${o.code}`));
    const existingOptionKeys = new Set(
      (
        await prisma.cabinOption.findMany({
          where: { groupId: { in: groupRows.map((g) => g.id) } },
          select: { code: true, groupId: true },
        })
      ).map((o) => `${groupRows.find((g) => g.id === o.groupId)!.code}:${o.code}`),
    );
    const plannedModels = MODELS.map((model) => {
      const { profile, preset } = presetFor(model.elevatorType, model.preset);
      const doorPlacements = frontDoor(profile, preset.widthMm, model.doorOpening);
      const problem = designProblem({
        elevatorType: model.elevatorType,
        widthMm: preset.widthMm,
        depthMm: preset.depthMm,
        heightMm: preset.heightMm,
        doorPlacements,
      });
      if (problem) throw new Error(`Reference design ${model.code} fails its own elevator type: ${problem}`);
      for (const key of model.picks) {
        if (!existingOptionKeys.has(key) && !newOptionKeys.has(key)) {
          throw new Error(`Reference design ${model.code}: unknown/unseeded option ${key}`);
        }
      }
      return { model, preset, doorPlacements };
    });

    const styleTargets = [];
    for (const update of STYLE_UPDATES) {
      const existing = await prisma.cabinModel.findUnique({ where: { code: update.code } });
      if (!existing) {
        throw new Error(
          `Reference design update ${update.code}: model not found — run seed-cabin-catalog-content.ts first.`,
        );
      }
      if (existing.styleCode !== null) continue; // already styled (by us or an admin) — leave it
      const problem = designProblem({
        elevatorType: existing.elevatorType,
        widthMm: existing.widthMm,
        depthMm: existing.depthMm,
        heightMm: existing.heightMm,
        doorPlacements: (existing.defaultDoorPlacements as any[]) ?? [],
      });
      if (problem) {
        throw new Error(`Existing model ${update.code} does not fit its ${existing.elevatorType} profile: ${problem}`);
      }
      styleTargets.push({ id: existing.id, styleCode: update.styleCode });
    }

    // ── 2. Render slots ────────────────────────────────────────────────────
    for (const [code, slot] of Object.entries(SLOT_BY_GROUP)) {
      const group = groupByCode.get(code)!;
      if (group.renderSlot !== slot) {
        await prisma.cabinOptionGroup.update({ where: { id: group.id }, data: { renderSlot: slot } });
      }
      summary.groupsSlotted++;
    }

    // ── 3. Merge appearance specs onto every existing standard option ─────
    for (const code of GROUP_CODES) {
      const group = groupByCode.get(code)!;
      const options = await prisma.cabinOption.findMany({ where: { groupId: group.id } });
      for (const option of options) {
        const appearance = APPEARANCE[option.code];
        if (!appearance) continue; // e.g. a leftover/legacy option outside this catalog
        const merged = {
          ...((option.specs as Record<string, unknown>) ?? {}),
          ...appearance,
        };
        await prisma.cabinOption.update({
          where: { id: option.id },
          data: { specs: merged as Prisma.InputJsonValue },
        });
        summary.appearanceMerged++;
      }
    }

    // ── 4. New finish options + their appearance ───────────────────────────
    const newCodesByGroupId = new Map<string, Set<string>>();
    for (const spec of NEW_OPTIONS) {
      const groupId = groupByCode.get(spec.group)!.id;
      const set = newCodesByGroupId.get(groupId) ?? new Set<string>();
      set.add(spec.code);
      newCodesByGroupId.set(groupId, set);
    }

    for (const [index, spec] of NEW_OPTIONS.entries()) {
      const group = groupByCode.get(spec.group)!;
      const existing = await prisma.cabinOption.findUnique({
        where: { groupId_code: { groupId: group.id, code: spec.code } },
      });
      const merged = { ...((existing?.specs as Record<string, unknown>) ?? {}), ...spec.appearance };

      const maxSortOrder = existing
        ? existing.sortOrder
        : (await prisma.cabinOption.aggregate({
            where: { groupId: group.id },
            _max: { sortOrder: true },
          }))._max.sortOrder ?? 0;

      const option = await prisma.cabinOption.upsert({
        where: { groupId_code: { groupId: group.id, code: spec.code } },
        create: {
          groupId: group.id,
          code: spec.code,
          name: spec.name,
          nameAr: spec.nameAr,
          specs: merged as Prisma.InputJsonValue,
          sortOrder: maxSortOrder + 1 + index,
          isActive: true,
        },
        // An existing option's name is the admin's; only appearance is re-merged.
        update: { specs: merged as Prisma.InputJsonValue },
      });
      if (existing) summary.optionsLeftAlone++;
      else summary.optionsCreated++;

      // ── Price it for every manufacturer who already prices this group ──
      const manufacturers = await prisma.traderProfile.findMany({
        where: { isCabinManufacturer: true },
        select: { id: true },
      });
      const excludeCodes = [...(newCodesByGroupId.get(group.id) ?? [])];

      for (const manufacturer of manufacturers) {
        const alreadyPriced = await prisma.cabinManufacturerOptionPrice.findUnique({
          where: { manufacturerId_optionId: { manufacturerId: manufacturer.id, optionId: option.id } },
        });
        if (alreadyPriced) {
          summary.pricesLeftAlone++;
          continue;
        }

        // Median over this manufacturer's rates on the group's ORIGINAL standard
        // options only (never the other new options being seeded this run) —
        // keeps the number deterministic across re-runs.
        const rows = await prisma.cabinManufacturerOptionPrice.findMany({
          where: {
            manufacturerId: manufacturer.id,
            option: { groupId: group.id, code: { notIn: excludeCodes } },
          },
          select: { price: true },
        });
        if (!rows.length) continue; // this manufacturer doesn't price this group at all

        const rate = median(rows.map((r) => Number(r.price)));
        await prisma.cabinManufacturerOptionPrice.create({
          // indicative 2026 EGP — same basis as seed-cabin-catalog-content
          data: { manufacturerId: manufacturer.id, optionId: option.id, price: rate, isOffered: true },
        });
        summary.pricesCreated++;
      }
    }

    // ── 5. Resolve every "GROUP:OPTION" pick to an id ──────────────────────
    const allOptions = await prisma.cabinOption.findMany({
      where: { groupId: { in: [...groupByCode.values()].map((g) => g.id) } },
      include: { group: true },
    });
    const optionIdByKey = new Map<string, string>();
    for (const o of allOptions) optionIdByKey.set(`${o.group.code}:${o.code}`, o.id);

    // ── 6. Reference designs ───────────────────────────────────────────────
    for (const { model, preset, doorPlacements } of plannedModels) {
      const existing = await prisma.cabinModel.findUnique({ where: { code: model.code } });

      if (existing) {
        // Never undo admin curation: only fill what is still null.
        const fill: Prisma.CabinModelUpdateInput = {};
        if (existing.styleCode === null) fill.styleCode = model.styleCode;
        if (existing.ratedLoadKg === null) fill.ratedLoadKg = preset.ratedLoadKg;
        if (Object.keys(fill).length) {
          await prisma.cabinModel.update({ where: { id: existing.id }, data: fill });
          summary.modelsUpdated++;
        } else {
          summary.modelsLeftAlone++;
        }
        continue;
      }

      const picks = model.picks.map((key) => {
        const id = optionIdByKey.get(key);
        if (!id) throw new Error(`Reference design ${model.code}: unknown/unseeded option ${key}`);
        return id;
      });

      await prisma.cabinModel.create({
        data: {
          code: model.code,
          name: model.name,
          nameAr: model.nameAr,
          description: model.description,
          descriptionAr: model.descriptionAr,
          widthMm: preset.widthMm,
          depthMm: preset.depthMm,
          heightMm: preset.heightMm,
          defaultDoorPlacements: doorPlacements as unknown as Prisma.InputJsonValue,
          capacityKg: preset.ratedLoadKg,
          personCount: Math.floor(preset.ratedLoadKg / 75),
          sortOrder: model.sortOrder,
          isActive: true,
          elevatorType: model.elevatorType,
          styleCode: model.styleCode,
          isFeatured: model.isFeatured,
          ratedLoadKg: preset.ratedLoadKg,
          modelOptions: { create: picks.map((optionId) => ({ optionId })) },
        },
      });
      summary.modelsCreated++;
    }

    // ── 7. Existing standard models: style them once (validated above) ─────
    for (const target of styleTargets) {
      await prisma.cabinModel.update({ where: { id: target.id }, data: { styleCode: target.styleCode } });
      summary.stylesUpdated++;
    }

    return summary;
  } finally {
    if (opts.disconnect !== false) await prisma.$disconnect();
  }
};

if (require.main === module) {
  void seedCabinStudio()
    .then((s) => {
      console.log(
        `Cabin studio: ${s.groupsSlotted} group(s) slotted, ${s.appearanceMerged} appearance merge(s), ` +
          `${s.optionsCreated} new option(s) (${s.optionsLeftAlone} already existed).`,
      );
      console.log(
        `Pricing: ${s.pricesCreated} new-option rate(s) created, ${s.pricesLeftAlone} left untouched.`,
      );
      console.log(
        `Reference designs: ${s.modelsCreated} created, ${s.modelsUpdated} gap-filled, ` +
          `${s.modelsLeftAlone} left as curated, ` +
          `${s.stylesUpdated} existing model(s) restyled.`,
      );
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
