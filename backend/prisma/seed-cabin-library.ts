/**
 * Montra Cabin Studio — the materials & references library.
 *
 * Runs after `seed-cabin-studio.ts`. It:
 *   1. Gives the existing standard finishes a generated (procedural) material,
 *      a category and tags, and drops the old shared stock photos
 *      (`/materials/cabin/*.webp`) from them — an admin-uploaded photo is never
 *      touched.
 *   2. Adds the library: ~28 floors, ~19 wall finishes, 24 perforated ceilings,
 *      extra door-frame and handrail finishes. Each is a generated material
 *      with a real-world tile size; names are generic market names, never a
 *      supplier's catalogue codes.
 *   3. Prices every new option for each factory that already prices its group,
 *      at that factory's median for the group (create-only, like the other
 *      seeders), so choosing one never blocks a quote.
 *   4. Adds ~20 more reference designs across the four lift types and seven
 *      styles.
 *
 * Same guarantees as the studio seeder: everything is validated before the
 * first write; re-running never undoes an admin's edits (existing options keep
 * their names and uploaded photos, existing references are left as curated);
 * prices are create-only.
 *
 * `npm run prisma:seed:cabin-library` or `node dist/prisma/seed-cabin-library.js`.
 */
import { PrismaClient, Prisma } from '@prisma/client';
import { designProblem, type ElevatorType, type DoorOpening } from '../src/cabin/elevator-types';
import { median, presetFor, frontDoor } from './seed-cabin-studio';

type Category = 'STONE' | 'WOOD' | 'METAL' | 'SOLID' | 'GLASS' | 'FABRIC' | 'PATTERN';
type Tint = 'steel' | 'gold' | 'rose' | 'black' | 'bronze';

interface Look {
  colorHex: string;
  finish: string;
  category: Category;
  metalness: number;
  roughness: number;
  procedural?: { family: string; params: Record<string, unknown>; seed: number };
  ceilingPattern?: { id: string; lit: boolean };
  tileMm?: number;
  tags: string[];
}

interface OptionSeed {
  group: string;
  code: string;
  name: string;
  nameAr: string;
  look: Look;
}

// ── Look builders ────────────────────────────────────────────────────────

let seedCounter = 100;
const nextSeed = () => ++seedCounter;

const marble = (base: string, vein: string, o: { density?: number; scale?: number; sharp?: number; tint?: string; tags?: string[] } = {}): Look => ({
  colorHex: base,
  finish: 'STONE',
  category: 'STONE',
  metalness: 0,
  roughness: 0.25,
  procedural: {
    family: 'MARBLE',
    params: {
      baseColor: base,
      veinColor: vein,
      veinDensity: o.density ?? 0.5,
      veinScale: o.scale ?? 1,
      veinSharpness: o.sharp ?? 0.6,
      tint: o.tint ?? base,
    },
    seed: nextSeed(),
  },
  tileMm: 1200,
  tags: ['veined', ...(o.tags ?? [])],
});

const granite = (base: string, speckles: string[], o: { density?: number; size?: number; sparkle?: number; tags?: string[] } = {}): Look => ({
  colorHex: base,
  finish: 'STONE',
  category: 'STONE',
  metalness: 0,
  roughness: 0.3,
  procedural: {
    family: 'GRANITE',
    params: { baseColor: base, speckleColors: speckles, speckleDensity: o.density ?? 0.5, speckleSize: o.size ?? 0.2, sparkle: o.sparkle ?? 0 },
    seed: nextSeed(),
  },
  tileMm: 600,
  tags: ['speckled', ...(o.tags ?? [])],
});

const travertine = (base: string, band: string, o: { scale?: number; pores?: number; tags?: string[] } = {}): Look => ({
  colorHex: base,
  finish: 'STONE',
  category: 'STONE',
  metalness: 0,
  roughness: 0.4,
  procedural: { family: 'TRAVERTINE', params: { baseColor: base, bandColor: band, bandScale: o.scale ?? 1, poreDensity: o.pores ?? 0.5 }, seed: nextSeed() },
  tileMm: 900,
  tags: ['warm', ...(o.tags ?? [])],
});

const solid = (hex: string, category: Category, sheen: 'matte' | 'satin' | 'gloss', o: { finish?: string; tags?: string[] } = {}): Look => ({
  colorHex: hex,
  finish: o.finish ?? (category === 'STONE' ? 'STONE' : 'LAMINATE'),
  category,
  metalness: 0,
  roughness: sheen === 'gloss' ? 0.15 : sheen === 'satin' ? 0.4 : 0.75,
  procedural: { family: 'SOLID', params: { color: hex, sheen, noise: 0.35 }, seed: nextSeed() },
  tileMm: 1000,
  tags: o.tags ?? [],
});

const wood = (base: string, grain: string, o: { freq?: number; warp?: number; plank?: number; tags?: string[] } = {}): Look => ({
  colorHex: base,
  finish: 'WOOD',
  category: 'WOOD',
  metalness: 0,
  roughness: 0.55,
  procedural: {
    family: 'WOOD',
    params: { baseColor: base, grainColor: grain, grainFrequency: o.freq ?? 1, ringWarp: o.warp ?? 0.55, plankWidth: o.plank ?? 0 },
    seed: nextSeed(),
  },
  tileMm: 1100,
  tags: ['warm', ...(o.tags ?? [])],
});

const TINT_HEX: Record<Tint, string> = { steel: '#c9ced3', gold: '#d4af37', rose: '#b76e79', black: '#2f3033', bronze: '#a47d56' };

const hairline = (tint: Tint, o: { mirror?: boolean; direction?: 'h' | 'v'; tags?: string[] } = {}): Look => ({
  colorHex: TINT_HEX[tint],
  finish: 'METAL',
  category: 'METAL',
  metalness: 1,
  roughness: o.mirror ? 0.05 : 0.3,
  procedural: { family: 'BRUSHED_METAL', params: { tint, direction: o.direction ?? 'v', strength: 0.6, mirror: !!o.mirror }, seed: nextSeed() },
  tileMm: 1000,
  tags: [o.mirror ? 'mirror' : 'hairline', ...(o.tags ?? [])],
});

const patternMetal = (tint: Tint, pattern: 'checker' | 'diamond' | 'linen' | 'leather', tags: string[] = []): Look => ({
  colorHex: TINT_HEX[tint],
  finish: 'METAL',
  category: 'PATTERN',
  metalness: 1,
  roughness: 0.4,
  procedural: { family: 'PATTERN_METAL', params: { tint, pattern }, seed: nextSeed() },
  tileMm: pattern === 'diamond' ? 600 : 800,
  tags: [pattern, ...tags],
});

const soft = (family: 'FABRIC' | 'LEATHER', hex: string, tags: string[] = []): Look => ({
  colorHex: hex,
  finish: 'FABRIC',
  category: 'FABRIC',
  metalness: 0,
  roughness: family === 'LEATHER' ? 0.55 : 0.85,
  procedural: { family, params: { color: hex, scale: 1 }, seed: nextSeed() },
  tileMm: family === 'LEATHER' ? 500 : 400,
  tags,
});

const glass = (tint: string, frosted: boolean): Look => ({
  colorHex: tint,
  finish: 'GLASS',
  category: 'GLASS',
  metalness: 0,
  roughness: frosted ? 0.35 : 0.05,
  procedural: { family: 'GLASS', params: { tint, opacity: frosted ? 0.85 : 0.4, frosted }, seed: nextSeed() },
  tileMm: 1000,
  tags: [frosted ? 'frosted' : 'clear'],
});

const perforated = (patternId: string, panel: Tint): Look => ({
  ...hairline(panel),
  category: 'PATTERN',
  ceilingPattern: { id: patternId, lit: true },
  tags: ['perforated', 'backlit'],
});

// ── 1. Existing standard finishes, upgraded to generated materials ──────────

/** Keyed by option code; merged onto specs. Stock photos are dropped (see header). */
const UPGRADES: Record<string, Look> = {
  // walls
  PAINTED_STEEL: solid('#c4c8cb', 'SOLID', 'satin', { finish: 'PAINT' }),
  WOOD_VENEER_HPL: wood('#7a4f32', '#3d2517', { tags: ['dark'] }),
  STAINLESS_304_BRUSHED: hairline('steel'),
  STAINLESS_MIRROR: hairline('steel', { mirror: true }),
  GOLD_MIRROR_PVD: hairline('gold', { mirror: true, tags: ['luxury'] }),
  ROSE_GOLD_HAIRLINE_PVD: hairline('rose', { tags: ['luxury'] }),
  LAMINATE_WHITE_GLOSS: solid('#f3f3f1', 'SOLID', 'gloss', { tags: ['light'] }),
  STAINLESS_HAIRLINE_BLACK: hairline('black', { tags: ['dark'] }),
  WOOD_OAK_LIGHT: wood('#c9a676', '#8f6a42', { freq: 1.6, warp: 0.45, tags: ['light'] }),
  PAINTED_HOSPITAL_WHITE: solid('#eef1f0', 'SOLID', 'satin', { finish: 'PAINT', tags: ['light', 'hygienic'] }),
  STAINLESS_CHECKER_HEAVY: patternMetal('steel', 'checker', ['heavy-duty']),
  // floors
  PVC_VINYL: solid('#8f9296', 'SOLID', 'matte', { tags: ['practical'] }),
  GRANITE: granite('#6f7379', ['#2a2a2c', '#dcd8d2', '#9a8f86'], { density: 0.55 }),
  BOTTICINO_MARBLE: marble('#e4d6bd', '#b59d7a', { density: 0.35, sharp: 0.45, tags: ['warm'] }),
  CARRARA_MARBLE: marble('#eeede9', '#7b7f86', { density: 0.55, sharp: 0.55, tags: ['light'] }),
  RUBBER_STUD_GREY: solid('#55595e', 'SOLID', 'matte', { finish: 'FABRIC', tags: ['heavy-duty'] }),
  VINYL_HOSPITAL: solid('#9fb5b0', 'SOLID', 'satin', { tags: ['hygienic'] }),
  CHECKER_PLATE_ALU: patternMetal('steel', 'diamond', ['heavy-duty']),
  // ceilings & doors & handrails
  STAINLESS_LED_FRAME: hairline('steel'),
  WOODEN_SLAT: wood('#9c6b3f', '#5a3a20', { freq: 1.3 }),
  CENTRE_OPENING_STAINLESS: hairline('steel'),
  TELESCOPIC_SIDE: hairline('steel'),
  ROUND_STAINLESS: hairline('steel', { mirror: true }),
  FLAT_STAINLESS: hairline('steel'),
  WOODEN: wood('#7a5a3a', '#3f2a18'),
};

// ── 2. New library options ────────────────────────────────────────────────

const floor = (code: string, name: string, nameAr: string, look: Look): OptionSeed => ({ group: 'FLOOR_MARBLE', code, name, nameAr, look });
const wall = (code: string, name: string, nameAr: string, look: Look): OptionSeed => ({ group: 'WALL_MATERIAL', code, name, nameAr, look });

const FLOORS: OptionSeed[] = [
  floor('FLR_CALACATTA', 'Calacatta-style white marble', 'رخام كالاكاتا أبيض', marble('#f4f1ea', '#8a7358', { density: 0.35, scale: 0.7, sharp: 0.8, tags: ['light', 'luxury'] })),
  floor('FLR_EMPERADOR_LIGHT', 'Emperador light', 'إمبرادور فاتح', marble('#8b6a4e', '#e2cfae', { density: 0.7, scale: 1.3, sharp: 0.7, tags: ['warm'] })),
  floor('FLR_EMPERADOR_DARK', 'Emperador dark', 'إمبرادور غامق', marble('#5b3d2a', '#d9c3a0', { density: 0.75, scale: 1.4, sharp: 0.7, tags: ['dark', 'warm'] })),
  floor('FLR_BLACK_GALAXY', 'Black Galaxy granite', 'أسود جلاكسي', granite('#121212', ['#b8935a', '#6e6250', '#d9cfb8'], { density: 0.12, size: 0.08, sparkle: 0.8, tags: ['dark', 'luxury'] })),
  floor('FLR_GALAXY_ENGINEERED', 'Engineered galaxy quartz', 'جلاكسي صناعي', granite('#1a1a1c', ['#f2f2f2', '#9a9aa0'], { density: 0.1, size: 0.06, sparkle: 1, tags: ['dark'] })),
  floor('FLR_CREMA_MARFIL', 'Crema Marfil', 'كريم مارفيل', marble('#e9dcc3', '#c9b28e', { density: 0.3, sharp: 0.4, tags: ['warm', 'light'] })),
  floor('FLR_BEIGE_ENGINEERED', 'Engineered beige stone', 'بيج صناعي', marble('#e3d4b8', '#cdbb98', { density: 0.2, sharp: 0.3, tags: ['warm'] })),
  floor('FLR_SYLVIA', 'Sylvia marble', 'رخام سيلفيا', marble('#e6d3a8', '#b98f5a', { density: 0.45, scale: 1.2, sharp: 0.5, tags: ['warm'] })),
  floor('FLR_GALALA', 'Galala marble', 'رخام جلالة', travertine('#e8dcc2', '#d6c29e', { scale: 0.8, pores: 0.25 })),
  floor('FLR_TRAVERTINE', 'Travertine', 'ترافرتينو', travertine('#d8c4a0', '#b89c72', { scale: 1.1, pores: 0.6 })),
  floor('FLR_GREY_VEINED', 'Grey veined marble', 'رمادي معرّق', marble('#8e9196', '#e7e7e7', { density: 0.55, sharp: 0.65, tags: ['cool'] })),
  floor('FLR_WHITE_VEINED', 'White veined marble', 'أبيض معرّق', marble('#f1f1ef', '#9aa0a6', { density: 0.45, sharp: 0.55, tags: ['light'] })),
  floor('FLR_BLACK_GOLD', 'Black & gold marble', 'أسود جولد', marble('#141414', '#c8a45c', { density: 0.4, sharp: 0.85, tint: '#262524', tags: ['dark', 'luxury'] })),
  floor('FLR_BLACK_STONE', 'Black stone', 'بلاك ستون', marble('#1c1d1f', '#f2f2f2', { density: 0.3, sharp: 0.9, tags: ['dark'] })),
  floor('FLR_PURE_WHITE', 'Pure white stone', 'أبيض سادة', solid('#ecebe7', 'STONE', 'satin', { tags: ['light'] })),
  floor('FLR_CRYSTAL_WHITE', 'Crystal white', 'أبيض كريستال', granite('#e8e8e6', ['#c9c9c7', '#ffffff'], { density: 0.35, size: 0.12, sparkle: 0.4, tags: ['light'] })),
  floor('FLR_ROSA', 'Rosa marble', 'رخام روزا', marble('#efe3dd', '#c9a79a', { density: 0.4, sharp: 0.5, tags: ['warm', 'light'] })),
  floor('FLR_MUGLA_WHITE', 'Mugla white', 'موغلا أبيض', marble('#e9e9e6', '#c8c8c8', { density: 0.3, sharp: 0.35, tags: ['light'] })),
  floor('FLR_SUWAIQ', 'Omani grey-beige', 'سويق عماني', travertine('#cfc6b6', '#b3a896', { scale: 1.3, pores: 0.3 })),
  floor('FLR_TUNDRA_GREY', 'Tundra grey', 'تندرا جريه', marble('#7f7c78', '#d7d4cf', { density: 0.6, scale: 1.2, sharp: 0.5, tags: ['cool'] })),
  floor('FLR_WOODEN_GREY', 'Wooden grey marble', 'وودن جريه', marble('#8c8378', '#6a6158', { density: 0.9, scale: 2.2, sharp: 0.3, tags: ['cool'] })),
  floor('FLR_DAINO', 'Daino marble', 'رخام دانيو', marble('#d8c7ad', '#a88e6c', { density: 0.5, scale: 1.1, sharp: 0.45, tags: ['warm'] })),
  floor('FLR_TERRAZZO_WHITE', 'White terrazzo', 'تيرازو أبيض', granite('#e7e3da', ['#8e8a84', '#2d2d2d', '#c2a07a'], { density: 0.55, size: 0.85, tags: ['light'] })),
  floor('FLR_TERRAZZO_GREY', 'Grey terrazzo', 'تيرازو رمادي', granite('#9d9c98', ['#f1efe9', '#3a3a3a', '#6e6a64'], { density: 0.5, size: 0.7, tags: ['cool'] })),
  floor('FLR_PORCELAIN_GREY', 'Grey porcelain', 'بورسلين رمادي', solid('#9a9a98', 'STONE', 'matte', { tags: ['cool', 'practical'] })),
  floor('FLR_PORCELAIN_BEIGE', 'Beige porcelain', 'بورسلين بيج', solid('#cdbfa6', 'STONE', 'matte', { tags: ['warm', 'practical'] })),
  floor('FLR_BLACK_GRANITE', 'Absolute black granite', 'جرانيت أسود', granite('#1e1e1e', ['#3a3a3a', '#0c0c0c'], { density: 0.4, size: 0.1, sparkle: 0.2, tags: ['dark'] })),
  floor('FLR_ASWAN_RED', 'Aswan red granite', 'جرانيت أحمر أسواني', granite('#a15d4f', ['#2a2020', '#e3c9b8', '#6d3b33'], { density: 0.6, size: 0.35, tags: ['warm'] })),
];

const WALLS: OptionSeed[] = [
  wall('WAL_HAIRLINE_GOLD', 'Gold hairline stainless (PVD)', 'ستانلس ذهبي هيرلاين (PVD)', hairline('gold', { tags: ['luxury'] })),
  wall('WAL_HAIRLINE_BRONZE', 'Bronze hairline stainless (PVD)', 'ستانلس برونز هيرلاين (PVD)', hairline('bronze', { tags: ['warm'] })),
  wall('WAL_MIRROR_ROSE', 'Rose-gold mirror (PVD)', 'مراية روز جولد (PVD)', hairline('rose', { mirror: true, tags: ['luxury'] })),
  wall('WAL_MIRROR_BLACK', 'Black mirror (PVD)', 'مراية سوداء (PVD)', hairline('black', { mirror: true, tags: ['dark', 'luxury'] })),
  wall('WAL_LINEN_STEEL', 'Linen-textured stainless', 'ستانلس ملمس كتان', patternMetal('steel', 'linen')),
  wall('WAL_LEATHER_GOLD', 'Leather-embossed gold stainless', 'ستانلس ذهبي بملمس جلد', patternMetal('gold', 'leather', ['luxury'])),
  wall('WAL_WOOD_TEAK', 'Teak veneer', 'قشرة خشب تيك', wood('#a26b3c', '#5c3a1c', { freq: 1.2, warp: 0.5 })),
  wall('WAL_WOOD_EBONY', 'Ebony veneer', 'قشرة خشب أبنوس', wood('#3a2a22', '#15100c', { freq: 1.4, warp: 0.4, tags: ['dark'] })),
  wall('WAL_WOOD_ASH', 'Ash veneer', 'قشرة خشب آش', wood('#d9c8a8', '#a38d69', { freq: 1.8, warp: 0.35, tags: ['light'] })),
  wall('WAL_WOOD_WALNUT_PLANKS', 'Walnut vertical panels', 'بانوهات جوز رأسية', wood('#6e4a32', '#382216', { plank: 0.2 })),
  wall('WAL_HPL_CREAM', 'Cream HPL', 'HPL كريمي', solid('#ece3d0', 'SOLID', 'satin', { tags: ['warm', 'light'] })),
  wall('WAL_HPL_GREY', 'Grey HPL', 'HPL رمادي', solid('#a3a5a6', 'SOLID', 'satin', { tags: ['cool'] })),
  wall('WAL_HPL_CHARCOAL', 'Charcoal HPL', 'HPL فحمي', solid('#3b3d40', 'SOLID', 'matte', { tags: ['dark'] })),
  wall('WAL_LEATHER_BROWN', 'Brown leather panels', 'بانوهات جلد بني', soft('LEATHER', '#5a3a2a', ['warm', 'luxury'])),
  wall('WAL_FABRIC_GREY', 'Grey fabric panels', 'بانوهات قماش رمادي', soft('FABRIC', '#6d6a73', ['cool'])),
  wall('WAL_MARBLE_CARRARA', 'Carrara marble walls', 'حوائط رخام كرارة', marble('#eeede9', '#7b7f86', { density: 0.5, sharp: 0.55, tags: ['light', 'luxury'] })),
  wall('WAL_MARBLE_CALACATTA', 'Book-matched Calacatta-style walls', 'حوائط رخام كالاكاتا', marble('#f4f1ea', '#8a7358', { density: 0.35, scale: 0.7, sharp: 0.8, tags: ['light', 'luxury'] })),
  wall('WAL_GLASS_FROSTED', 'Frosted glass', 'زجاج مصنفر', glass('#e4eeee', true)),
  wall('WAL_GLASS_CLEAR', 'Clear glass (panoramic)', 'زجاج شفاف (بانورامي)', glass('#cfe3e2', false)),
];

const PATTERNS: Array<[string, string, string, Tint]> = [
  ['GRID_SQUARES', 'Square grid', 'شبكة مربعات', 'steel'],
  ['GRID_MIXED', 'Mixed squares', 'مربعات متنوعة', 'steel'],
  ['SLOTS_H', 'Horizontal slots', 'فتحات أفقية', 'steel'],
  ['SLOTS_SPLIT', 'Split slots', 'فتحات مقسومة', 'black'],
  ['FRAMES', 'Nested frames', 'إطارات متداخلة', 'steel'],
  ['CHEVRONS', 'Chevrons', 'شيفرون', 'black'],
  ['DIAMONDS', 'Diamond lattice', 'شبكة معيّنات', 'steel'],
  ['DOTS', 'Round perforations', 'ثقوب دائرية', 'steel'],
  ['DOTS_RADIAL', 'Radial dots', 'نقاط متدرجة', 'steel'],
  ['RINGS', 'Concentric rings', 'حلقات متحدة المركز', 'gold'],
  ['ROSETTE_6', 'Six-petal rosette', 'وردة سداسية', 'gold'],
  ['ROSETTE_8', 'Eight-petal rosette', 'وردة ثمانية', 'gold'],
  ['STAR_8', 'Eight-point star', 'نجمة ثمانية', 'gold'],
  ['ISLAMIC_GRID', 'Islamic star grid', 'نجوم إسلامية', 'gold'],
  ['HEXAGONS', 'Honeycomb', 'خلية نحل', 'steel'],
  ['RADIAL_SLOTS', 'Radial slots', 'فتحات شعاعية', 'steel'],
  ['SUNBURST', 'Sunburst', 'أشعة الشمس', 'gold'],
  ['CROSSES', 'Crosses', 'صلبان هندسية', 'steel'],
  ['WAVES', 'Waves', 'أمواج', 'steel'],
  ['LEAVES', 'Leaves', 'أوراق', 'rose'],
  ['BRICKS', 'Brick slots', 'فتحات طوبية', 'black'],
  ['NESTED_DIAMONDS', 'Nested diamonds', 'معيّنات متداخلة', 'steel'],
  ['QUATREFOIL', 'Quatrefoil', 'زهرة رباعية', 'rose'],
  ['SEED_OF_LIFE', 'Seed of life', 'زهرة الحياة', 'gold'],
];

const CEILINGS: OptionSeed[] = PATTERNS.map(([id, name, nameAr, tint]) => ({
  group: 'CEILING_DESIGN',
  code: `CEIL_PERF_${id}`,
  name: `Perforated ceiling — ${name}`,
  nameAr: `سقف مفرّغ — ${nameAr}`,
  look: perforated(id, tint),
}));

const EXTRAS: OptionSeed[] = [
  { group: 'DOOR_STYLE', code: 'FRAME_GOLD_HAIRLINE', name: 'Gold hairline frame', nameAr: 'حلق ذهبي هيرلاين', look: hairline('gold', { tags: ['luxury'] }) },
  { group: 'DOOR_STYLE', code: 'FRAME_BLACK_HAIRLINE', name: 'Black hairline frame', nameAr: 'حلق أسود هيرلاين', look: hairline('black', { tags: ['dark'] }) },
  { group: 'HANDRAIL', code: 'ROUND_GOLD', name: 'Round gold handrail', nameAr: 'درابزين دائري ذهبي', look: hairline('gold', { mirror: true, tags: ['luxury'] }) },
  { group: 'HANDRAIL', code: 'ROUND_BLACK', name: 'Round black handrail', nameAr: 'درابزين دائري أسود', look: hairline('black', { tags: ['dark'] }) },
];

const NEW_OPTIONS: OptionSeed[] = [...FLOORS, ...WALLS, ...CEILINGS, ...EXTRAS];

// ── 4. More reference designs ────────────────────────────────────────────

interface RefSeed {
  code: string;
  name: string;
  nameAr: string;
  elevatorType: ElevatorType;
  styleCode: string;
  isFeatured: boolean;
  preset: string;
  picks: string[];
  doorOpening?: DoorOpening;
  sortOrder: number;
}

const ref = (
  code: string,
  name: string,
  nameAr: string,
  elevatorType: ElevatorType,
  styleCode: string,
  preset: string,
  picks: string[],
  o: { featured?: boolean; opening?: DoorOpening; sort: number },
): RefSeed => ({ code, name, nameAr, elevatorType, styleCode, isFeatured: !!o.featured, preset, picks, doorOpening: o.opening, sortOrder: o.sort });

const COP = 'CONTROL_PANEL:STAINLESS_BUTTONS_LCD';

const REFERENCES: RefSeed[] = [
  ref('PAX_ISLAMIC_GOLD', 'Islamic Gold', 'ذهبي إسلامي', 'PASSENGER', 'LUXURY', 'P1000', ['WALL_MATERIAL:WAL_HAIRLINE_GOLD', 'CEILING_DESIGN:CEIL_PERF_STAR_8', 'FLOOR_MARBLE:FLR_BLACK_GOLD', 'DOOR_STYLE:FRAME_GOLD_HAIRLINE', COP, 'HANDRAIL:ROUND_GOLD', 'MIRROR:HALF_BACK_WALL'], { featured: true, sort: 30 }),
  ref('PAX_CALACATTA_ROSE', 'Calacatta Rose', 'كالاكاتا روز', 'PASSENGER', 'LUXURY', 'P800', ['WALL_MATERIAL:WAL_MARBLE_CALACATTA', 'CEILING_DESIGN:CEIL_PERF_ROSETTE_8', 'FLOOR_MARBLE:FLR_CALACATTA', 'DOOR_STYLE:FRAME_GOLD_HAIRLINE', COP, 'HANDRAIL:ROUND_GOLD'], { sort: 31 }),
  ref('PAX_EBONY_NIGHT', 'Ebony Night', 'أبنوس ليلي', 'PASSENGER', 'MODERN', 'P800', ['WALL_MATERIAL:WAL_WOOD_EBONY', 'CEILING_DESIGN:CEIL_PERF_SLOTS_SPLIT', 'FLOOR_MARBLE:FLR_BLACK_STONE', 'DOOR_STYLE:FRAME_BLACK_HAIRLINE', COP, 'HANDRAIL:ROUND_BLACK'], { featured: true, sort: 32 }),
  ref('PAX_BRONZE_LOBBY', 'Bronze Lobby', 'لوبي برونز', 'PASSENGER', 'MODERN', 'P1000', ['WALL_MATERIAL:WAL_HAIRLINE_BRONZE', 'CEILING_DESIGN:CEIL_PERF_FRAMES', 'FLOOR_MARBLE:FLR_EMPERADOR_DARK', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP, 'HANDRAIL:FLAT_STAINLESS'], { sort: 33 }),
  ref('PAX_TEAK_CLASSIC', 'Teak Classic', 'تيك كلاسيك', 'PASSENGER', 'CLASSIC', 'P630', ['WALL_MATERIAL:WAL_WOOD_TEAK', 'CEILING_DESIGN:CEIL_PERF_ISLAMIC_GRID', 'FLOOR_MARBLE:FLR_CREMA_MARFIL', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', 'CONTROL_PANEL:STAINLESS_BUTTONS_DOT_MATRIX', 'HANDRAIL:WOODEN'], { featured: true, sort: 34 }),
  ref('PAX_SYLVIA_WARM', 'Sylvia Warm', 'سيلفيا دافئ', 'PASSENGER', 'CLASSIC', 'P800', ['WALL_MATERIAL:WAL_HPL_CREAM', 'CEILING_DESIGN:CEIL_PERF_ROSETTE_6', 'FLOOR_MARBLE:FLR_SYLVIA', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP, 'HANDRAIL:WOODEN'], { sort: 35 }),
  ref('PAX_ASH_NORDIC', 'Ash Nordic', 'آش نوردي', 'PASSENGER', 'NATURE', 'P630', ['WALL_MATERIAL:WAL_WOOD_ASH', 'CEILING_DESIGN:CEIL_PERF_LEAVES', 'FLOOR_MARBLE:FLR_TERRAZZO_WHITE', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP], { featured: true, sort: 36 }),
  ref('PAX_TRAVERTINE_GARDEN', 'Travertine Garden', 'حديقة ترافرتينو', 'PASSENGER', 'NATURE', 'P1000', ['WALL_MATERIAL:WAL_WOOD_WALNUT_PLANKS', 'CEILING_DESIGN:CEIL_PERF_WAVES', 'FLOOR_MARBLE:FLR_TRAVERTINE', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP, 'HANDRAIL:WOODEN'], { sort: 37 }),
  ref('PAX_GREY_MINIMAL', 'Grey Minimal', 'رمادي بسيط', 'PASSENGER', 'MINIMAL', 'P630', ['WALL_MATERIAL:WAL_HPL_GREY', 'CEILING_DESIGN:CEIL_PERF_SLOTS_H', 'FLOOR_MARBLE:FLR_PORCELAIN_GREY', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP], { sort: 38 }),
  ref('PAX_LINEN_WHITE', 'Linen White', 'كتان أبيض', 'PASSENGER', 'MINIMAL', 'P800', ['WALL_MATERIAL:WAL_LINEN_STEEL', 'CEILING_DESIGN:CEIL_PERF_DOTS', 'FLOOR_MARBLE:FLR_PURE_WHITE', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP], { sort: 39 }),
  ref('PAX_LEATHER_CLUB', 'Leather Club', 'نادي جلد', 'PASSENGER', 'LUXURY', 'P1275', ['WALL_MATERIAL:WAL_LEATHER_BROWN', 'CEILING_DESIGN:CEIL_PERF_SEED_OF_LIFE', 'FLOOR_MARBLE:FLR_EMPERADOR_LIGHT', 'DOOR_STYLE:FRAME_GOLD_HAIRLINE', COP, 'HANDRAIL:ROUND_GOLD', 'MIRROR:HALF_BACK_WALL'], { sort: 40 }),
  ref('PAX_GALAXY_MIRROR', 'Galaxy Mirror', 'مراية جلاكسي', 'PASSENGER', 'MODERN', 'P1275', ['WALL_MATERIAL:WAL_MIRROR_BLACK', 'CEILING_DESIGN:CEIL_PERF_HEXAGONS', 'FLOOR_MARBLE:FLR_BLACK_GALAXY', 'DOOR_STYLE:FRAME_BLACK_HAIRLINE', COP, 'HANDRAIL:ROUND_BLACK'], { sort: 41 }),
  ref('BED_CARE_CALM', 'Care Calm', 'رعاية هادئة', 'BED', 'HEALTHCARE', 'B1600', ['WALL_MATERIAL:PAINTED_HOSPITAL_WHITE', 'CEILING_DESIGN:CEIL_PERF_DOTS', 'FLOOR_MARBLE:VINYL_HOSPITAL', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP, 'HANDRAIL:FLAT_STAINLESS'], { featured: true, sort: 50 }),
  ref('BED_CARE_STEEL', 'Care Steel', 'رعاية ستانلس', 'BED', 'HEALTHCARE', 'B1275', ['WALL_MATERIAL:WAL_LINEN_STEEL', 'CEILING_DESIGN:CEIL_PERF_GRID_SQUARES', 'FLOOR_MARBLE:FLR_PORCELAIN_GREY', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP, 'HANDRAIL:ROUND_STAINLESS'], { sort: 51 }),
  ref('FRT_DIAMOND_PLATE', 'Diamond Plate', 'ألواح معدنية', 'FREIGHT', 'INDUSTRIAL', 'F1600', ['WALL_MATERIAL:STAINLESS_CHECKER_HEAVY', 'CEILING_DESIGN:CEIL_PERF_BRICKS', 'FLOOR_MARBLE:CHECKER_PLATE_ALU', 'DOOR_STYLE:FRAME_BLACK_HAIRLINE', COP], { sort: 60 }),
  ref('FRT_CHARCOAL_WORKS', 'Charcoal Works', 'ورشة فحمي', 'FREIGHT', 'INDUSTRIAL', 'F2000', ['WALL_MATERIAL:WAL_HPL_CHARCOAL', 'CEILING_DESIGN:CEIL_PERF_SLOTS_H', 'FLOOR_MARBLE:RUBBER_STUD_GREY', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP], { sort: 61 }),
  ref('HOME_ROSE_JEWEL', 'Rose Jewel', 'جوهرة روز', 'HOME', 'LUXURY', 'H320', ['WALL_MATERIAL:WAL_MIRROR_ROSE', 'CEILING_DESIGN:CEIL_PERF_QUATREFOIL', 'FLOOR_MARBLE:FLR_ROSA', 'DOOR_STYLE:FRAME_GOLD_HAIRLINE', COP, 'HANDRAIL:ROUND_GOLD'], { featured: true, sort: 70 }),
  ref('HOME_OAK_NEST', 'Oak Nest', 'عش البلوط', 'HOME', 'NATURE', 'H250', ['WALL_MATERIAL:WOOD_OAK_LIGHT', 'CEILING_DESIGN:CEIL_PERF_LEAVES', 'FLOOR_MARBLE:FLR_GALALA', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP, 'HANDRAIL:WOODEN'], { sort: 71 }),
  ref('HOME_GLASS_VIEW', 'Glass View', 'إطلالة زجاجية', 'HOME', 'MODERN', 'H400', ['WALL_MATERIAL:WAL_GLASS_FROSTED', 'CEILING_DESIGN:CEIL_PERF_RINGS', 'FLOOR_MARBLE:FLR_GREY_VEINED', 'DOOR_STYLE:FRAME_BLACK_HAIRLINE', COP, 'HANDRAIL:ROUND_BLACK'], { sort: 72 }),
  ref('HOME_FABRIC_SOFT', 'Soft Fabric', 'قماش ناعم', 'HOME', 'MINIMAL', 'H320', ['WALL_MATERIAL:WAL_FABRIC_GREY', 'CEILING_DESIGN:CEIL_PERF_GRID_MIXED', 'FLOOR_MARBLE:FLR_MUGLA_WHITE', 'DOOR_STYLE:CENTRE_OPENING_STAINLESS', COP], { sort: 73 }),
];

// ── Run ──────────────────────────────────────────────────────────────────

const LIBRARY_GROUPS = ['WALL_MATERIAL', 'CEILING_DESIGN', 'FLOOR_MARBLE', 'DOOR_STYLE', 'CONTROL_PANEL', 'HANDRAIL', 'MIRROR'];
const STOCK_PHOTO = /^\/materials\/cabin\/[a-z]+\.webp$/;
/** The same stock photos as absolute swatch images (any origin). */
const STOCK_IMAGE = /^(https?:\/\/[^/]+)?\/materials\/cabin\/[a-z]+\.webp$/;

export interface LibrarySeedSummary {
  upgraded: number;
  optionsCreated: number;
  optionsRestyled: number;
  pricesCreated: number;
  pricesLeftAlone: number;
  referencesCreated: number;
  referencesLeftAlone: number;
}

/**
 * Merge a look into existing specs; drops a shared stock photo, never an upload.
 * Once an option has a look (a `category`, set only by this seeder or an
 * admin) only missing keys are filled, so a re-run never undoes an edit.
 */
function mergeLook(specs: unknown, look: Look): Prisma.InputJsonValue {
  const current = { ...((specs as Record<string, unknown> | null) ?? {}) };
  if (typeof current.textureUrl === 'string' && STOCK_PHOTO.test(current.textureUrl)) delete current.textureUrl;
  const merged = current.category !== undefined ? { ...look, ...current } : { ...current, ...look };
  return merged as unknown as Prisma.InputJsonValue;
}

export const seedCabinLibrary = async (
  prisma = new PrismaClient(),
  opts: { disconnect?: boolean } = {},
): Promise<LibrarySeedSummary> => {
  const summary: LibrarySeedSummary = {
    upgraded: 0,
    optionsCreated: 0,
    optionsRestyled: 0,
    pricesCreated: 0,
    pricesLeftAlone: 0,
    referencesCreated: 0,
    referencesLeftAlone: 0,
  };
  try {
    // ── Validate everything before the first write ──────────────────────────
    const groups = await prisma.cabinOptionGroup.findMany({ where: { code: { in: LIBRARY_GROUPS } } });
    const groupByCode = new Map(groups.map((g) => [g.code, g]));
    for (const code of LIBRARY_GROUPS) {
      if (!groupByCode.has(code)) {
        throw new Error(`Cabin option group '${code}' not found. Run the catalog-content and studio seeders first.`);
      }
    }
    const codes = new Set<string>();
    for (const o of NEW_OPTIONS) {
      const key = `${o.group}:${o.code}`;
      if (codes.has(key)) throw new Error(`Duplicate library option ${key}`);
      codes.add(key);
    }
    const existing = await prisma.cabinOption.findMany({
      where: { groupId: { in: groups.map((g) => g.id) } },
      select: { code: true, groupId: true },
    });
    const existingKeys = new Set(existing.map((o) => `${groups.find((g) => g.id === o.groupId)!.code}:${o.code}`));
    const planned = REFERENCES.map((r) => {
      const { profile, preset } = presetFor(r.elevatorType, r.preset);
      const doorPlacements = frontDoor(profile, preset.widthMm, r.doorOpening);
      const problem = designProblem({
        elevatorType: r.elevatorType,
        widthMm: preset.widthMm,
        depthMm: preset.depthMm,
        heightMm: preset.heightMm,
        doorPlacements,
      });
      if (problem) throw new Error(`Reference design ${r.code} fails its own elevator type: ${problem}`);
      for (const key of r.picks) {
        if (!existingKeys.has(key) && !codes.has(key)) throw new Error(`Reference design ${r.code}: unknown option ${key}`);
      }
      return { r, preset, doorPlacements };
    });

    // ── 1. Upgrade the standard finishes ─────────────────────────────────────
    const standard = await prisma.cabinOption.findMany({ where: { code: { in: Object.keys(UPGRADES) } } });
    for (const option of standard) {
      // The shared stock swatch photo (seed-cabin-material-images) would hide the
      // generated material; an image an admin uploaded is kept.
      const stockImage = typeof option.image === 'string' && STOCK_IMAGE.test(option.image);
      await prisma.cabinOption.update({
        where: { id: option.id },
        data: { specs: mergeLook(option.specs, UPGRADES[option.code]), ...(stockImage && { image: null }) },
      });
      summary.upgraded++;
    }

    // ── 2+3. New options, priced per factory ─────────────────────────────────
    const newCodesByGroup = new Map<string, string[]>();
    for (const o of NEW_OPTIONS) {
      const id = groupByCode.get(o.group)!.id;
      newCodesByGroup.set(id, [...(newCodesByGroup.get(id) ?? []), o.code]);
    }
    const manufacturers = await prisma.traderProfile.findMany({ where: { isCabinManufacturer: true }, select: { id: true } });
    for (const [index, seed] of NEW_OPTIONS.entries()) {
      const group = groupByCode.get(seed.group)!;
      const found = await prisma.cabinOption.findUnique({ where: { groupId_code: { groupId: group.id, code: seed.code } } });
      let optionId: string;
      if (found) {
        // The admin owns the name and any uploaded photo; only the look is re-merged.
        await prisma.cabinOption.update({ where: { id: found.id }, data: { specs: mergeLook(found.specs, seed.look) } });
        optionId = found.id;
        summary.optionsRestyled++;
      } else {
        const max = (await prisma.cabinOption.aggregate({ where: { groupId: group.id }, _max: { sortOrder: true } }))._max.sortOrder ?? 0;
        const created = await prisma.cabinOption.create({
          data: {
            groupId: group.id,
            code: seed.code,
            name: seed.name,
            nameAr: seed.nameAr,
            specs: seed.look as unknown as Prisma.InputJsonValue,
            sortOrder: max + 1 + index,
            isActive: true,
          },
        });
        optionId = created.id;
        summary.optionsCreated++;
      }
      const exclude = newCodesByGroup.get(group.id) ?? [];
      for (const m of manufacturers) {
        const priced = await prisma.cabinManufacturerOptionPrice.findUnique({
          where: { manufacturerId_optionId: { manufacturerId: m.id, optionId } },
        });
        if (priced) {
          summary.pricesLeftAlone++;
          continue;
        }
        const rows = await prisma.cabinManufacturerOptionPrice.findMany({
          where: { manufacturerId: m.id, option: { groupId: group.id, code: { notIn: exclude } } },
          select: { price: true },
        });
        if (!rows.length) continue;
        await prisma.cabinManufacturerOptionPrice.create({
          // indicative 2026 EGP — same basis as seed-cabin-catalog-content
          data: { manufacturerId: m.id, optionId, price: median(rows.map((x) => Number(x.price))), isOffered: true },
        });
        summary.pricesCreated++;
      }
    }

    // ── 4. References (create-only) ──────────────────────────────────────────
    const all = await prisma.cabinOption.findMany({ where: { groupId: { in: groups.map((g) => g.id) } }, include: { group: true } });
    const idByKey = new Map(all.map((o) => [`${o.group.code}:${o.code}`, o.id]));
    for (const { r, preset, doorPlacements } of planned) {
      if (await prisma.cabinModel.findUnique({ where: { code: r.code } })) {
        summary.referencesLeftAlone++;
        continue;
      }
      await prisma.cabinModel.create({
        data: {
          code: r.code,
          name: r.name,
          nameAr: r.nameAr,
          widthMm: preset.widthMm,
          depthMm: preset.depthMm,
          heightMm: preset.heightMm,
          defaultDoorPlacements: doorPlacements as unknown as Prisma.InputJsonValue,
          capacityKg: preset.ratedLoadKg,
          personCount: Math.floor(preset.ratedLoadKg / 75),
          sortOrder: r.sortOrder,
          isActive: true,
          elevatorType: r.elevatorType,
          styleCode: r.styleCode,
          isFeatured: r.isFeatured,
          ratedLoadKg: preset.ratedLoadKg,
          modelOptions: { create: r.picks.map((key) => ({ optionId: idByKey.get(key)! })) },
        },
      });
      summary.referencesCreated++;
    }
    return summary;
  } finally {
    if (opts.disconnect !== false) await prisma.$disconnect();
  }
};

/** Exposed for tests. */
export const LIBRARY = { NEW_OPTIONS, UPGRADES, REFERENCES };

if (require.main === module) {
  void seedCabinLibrary()
    .then((s) => {
      console.log(`Cabin library: ${s.upgraded} standard finish(es) upgraded, ${s.optionsCreated} option(s) added (${s.optionsRestyled} already existed).`);
      console.log(`Pricing: ${s.pricesCreated} rate(s) created, ${s.pricesLeftAlone} left untouched.`);
      console.log(`Reference designs: ${s.referencesCreated} created, ${s.referencesLeftAlone} left as curated.`);
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
