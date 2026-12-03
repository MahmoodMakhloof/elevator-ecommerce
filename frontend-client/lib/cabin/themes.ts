/**
 * «ستايلات جاهزة» — one-click style themes, and «فاجئني» (surprise me).
 *
 * A theme never names an option id. It describes each ROLE it fills (the main
 * wall finish, an accent wall, a lower band, the floor, the ceiling, the door
 * frame, the handrail…) as a *want*: material categories, tags, a code pattern,
 * a tone, a metal tint. `resolveTheme` scores every option of the live catalog
 * against each want and takes the best match, so a theme works on whatever the
 * catalog holds today; a role nothing matches is skipped (left as it is).
 *
 * Pure: no React, no store. The store applies the result as one undo step
 * (see lib/store/designTransactions.ts).
 */
import { appearanceOf, type MaterialCategory } from "./appearance";
import { WALLS, type CopPlacement, type DoorPlacement, type WallId } from "./geometry";
import type { CopDetails, LayoutDesign, LightingSpec, WallTreatment } from "./layout";
import { mulberry32 } from "./materials-gen/prng";
import { groupForSlot } from "./slots";
import type { CabinCatalog, CabinOption, CabinOptionGroup } from "./types";

export type Tint = "gold" | "rose" | "bronze" | "black" | "steel";
export type Tone = "light" | "mid" | "dark";

/** What a role is looking for. Every field is optional; more matches score higher. */
export interface Want {
  cat?: MaterialCategory[];
  tags?: string[];
  /** Tested against the option's code and English name. */
  code?: RegExp;
  tone?: Tone[];
  /** true = warm colours, false = cool/neutral. */
  warm?: boolean;
  /** A hard requirement: only options of these metal tints fit. */
  metal?: Tint[];
  /** Never these (code/name). */
  avoid?: RegExp;
  avoidCat?: MaterialCategory[];
}

export type ThemeRole =
  | "wall"
  | "accentWall"
  | "lowerBand"
  | "floor"
  | "ceiling"
  | "door"
  | "doorFinish"
  | "skirting"
  | "handrail"
  | "mirror"
  | "cop"
  | "lightingOption"
  | "lighting"
  | "copDetails";

export interface ThemeDef {
  id: string;
  name: { ar: string; en: string };
  blurb: { ar: string; en: string };
  wall: Want;
  /** The back wall (or the first wall without a door) in its own finish. */
  accentWall?: Want;
  /** Two-tone walls: the lower band's finish and where it stops. */
  split?: { lower: Want; heightMm: number; walls: "all" | "sides" };
  floor: Want;
  ceiling: Want;
  /** The door group's option (frame / leaf style). */
  door?: Want;
  /** Inside face of the car door (a wall-finish option). */
  doorFinish?: Want;
  /** Kick plate finish (a wall-finish option). */
  skirting?: Want;
  /** null = no handrail. */
  handrail: Want | null;
  /** Whether the theme hangs a mirror (picked from the mirror group). */
  mirror: boolean;
  cop?: Want;
  lightingOption?: Want;
  lighting: LightingSpec;
  copDetails: CopDetails;
  /** The swatch colours a card shows before the catalog loads. */
  palette: string[];
}

/* ------------------------------------------------------------- profiling */

export interface OptionProfile {
  option: CabinOption;
  cat: MaterialCategory | null;
  tags: Set<string>;
  hex: string;
  /** Relative luminance 0..1. */
  lum: number;
  /** >0 warm, <0 cool. */
  warmth: number;
  tone: Tone;
  metal: Tint | null;
  text: string;
}

const FINISH_TO_CAT: Record<string, MaterialCategory> = {
  METAL: "METAL",
  WOOD: "WOOD",
  STONE: "STONE",
  GLASS: "GLASS",
  PAINT: "SOLID",
  LAMINATE: "SOLID",
  FABRIC: "FABRIC",
};

function rgb(hex: string): [number, number, number] | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance of a #rrggbb colour (0..1); 0.5 for anything else. */
export function luminance(hex: string): number {
  const c = rgb(hex);
  if (!c) return 0.5;
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}

function warmthOf(hex: string): number {
  const c = rgb(hex);
  if (!c) return 0;
  return (c[0] - c[2]) / 255;
}

function metalOf(text: string, cat: MaterialCategory | null, hex: string): Tint | null {
  if (/ROSE/.test(text)) return "rose";
  if (/GOLD|BRASS|ذهب/.test(text)) return "gold";
  if (/BRONZE|COPPER/.test(text)) return "bronze";
  if (cat === "METAL" || cat === "PATTERN" || /STAINLESS|STEEL|CHROME|ALU|HAIRLINE/.test(text)) {
    if (/BLACK|GRAPHITE|ANTHRACITE/.test(text) || luminance(hex) < 0.06) return "black";
    return "steel";
  }
  return null;
}

/** How the theme engine reads one option. */
export function profileOption(option: CabinOption): OptionProfile {
  const a = appearanceOf(option);
  const text = `${option.code} ${option.name}`.toUpperCase();
  const cat: MaterialCategory | null =
    a.category ?? FINISH_TO_CAT[a.finish] ?? (/MARBLE|GRANITE|STONE/.test(text) ? "STONE" : /WOOD|OAK|WALNUT/.test(text) ? "WOOD" : null);
  const tags = new Set((a.tags ?? []).map((t) => t.toLowerCase()));
  // Legacy options carry no colour data worth reading for marble/wood photos: guess from the name.
  let hex = a.color;
  if (!a.category && !option.specs?.colorHex) {
    if (/CARRARA|WHITE|CALACATTA/.test(text)) hex = "#eeede9";
    else if (/WALNUT|EBONY|DARK/.test(text)) hex = "#5b3a21";
    else if (/WOOD|OAK|VENEER/.test(text)) hex = "#9b6a3f";
    else if (/GRANITE/.test(text)) hex = "#6f7379";
    else if (/BOTTICINO|BEIGE|CREMA/.test(text)) hex = "#e4d2af";
    else if (/BLACK/.test(text)) hex = "#2b2f36";
    else if (/STAINLESS|STEEL/.test(text)) hex = "#c9ced3";
  }
  const lum = luminance(hex);
  if (lum > 0.6) tags.add("light");
  if (lum < 0.08) tags.add("dark");
  const tone: Tone = lum > 0.55 ? "light" : lum < 0.12 ? "dark" : "mid";
  return { option, cat, tags, hex, lum, warmth: warmthOf(hex), tone, metal: metalOf(text, cat, hex), text };
}

/** How well an option fits a want. Below MIN_SCORE it does not fit at all. */
export function scoreOption(p: OptionProfile, want: Want): number {
  if (want.avoid && want.avoid.test(p.text)) return -100;
  if (want.avoidCat && p.cat && want.avoidCat.includes(p.cat)) return -100;
  let score = 0;
  if (want.cat) score += p.cat && want.cat.includes(p.cat) ? 3 : -2;
  if (want.code && want.code.test(p.text)) score += 4;
  if (want.tags) for (const tag of want.tags) if (p.tags.has(tag)) score += 2;
  if (want.tone) score += want.tone.includes(p.tone) ? 2 : -1.5;
  if (want.warm !== undefined) {
    const warm = p.warmth > 0.08 || p.tags.has("warm");
    score += warm === want.warm ? 1.5 : -1;
  }
  // A metal tint is never substituted: a "gold" role with no gold option is skipped.
  if (want.metal) {
    if (!p.metal || !want.metal.includes(p.metal)) return -100;
    score += 3;
  }
  return score;
}

export const MIN_SCORE = 3;

/** Picks among the candidates that fit; the default is the best (ties: catalog order). */
export type Picker = (ranked: Array<{ option: CabinOption; score: number }>) => CabinOption;
const best: Picker = (ranked) => ranked[0].option;

/** The option of `group` that best fits `want`, or null when nothing fits. */
export function matchOption(
  group: CabinOptionGroup | undefined,
  want: Want,
  opts: { exclude?: Set<string>; pick?: Picker } = {},
): CabinOption | null {
  if (!group) return null;
  const ranked = group.options
    .filter((o) => !opts.exclude?.has(o.id))
    .map((option) => ({ option, score: scoreOption(profileOption(option), want) }))
    .filter((r) => r.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.option.sortOrder - b.option.sortOrder);
  if (!ranked.length) return null;
  return (opts.pick ?? best)(ranked);
}

/* ---------------------------------------------------------------- themes */

const LUX = /GOLD|PVD|LUXURY/;
export const THEMES: ThemeDef[] = [
  {
    id: "hotel",
    name: { ar: "فندقي فاخر", en: "Grand hotel" },
    blurb: { ar: "خشب غامق وذهبي ورخام — دافئ وفخم", en: "Dark wood, gold and marble — warm and grand" },
    wall: { cat: ["WOOD", "FABRIC"], tags: ["warm", "dark", "luxury"], tone: ["dark", "mid"], warm: true },
    accentWall: { cat: ["METAL", "PATTERN"], metal: ["gold"], tags: ["luxury"] },
    floor: { cat: ["STONE"], tags: ["luxury", "warm"], code: /MARBLE|EMPERADOR|BOTTICINO/, tone: ["mid", "dark", "light"] },
    ceiling: { code: /PERF|BACKLIT|LED/, metal: ["gold", "bronze"], tags: ["backlit"] },
    door: { metal: ["gold", "bronze"], code: LUX },
    doorFinish: { cat: ["METAL"], metal: ["gold", "bronze"] },
    skirting: { cat: ["METAL"], metal: ["gold", "bronze"] },
    handrail: { metal: ["gold", "bronze"], code: /GOLD|ROUND/ },
    mirror: true,
    cop: { code: /TFT|GLASS|TOUCH|LCD/ },
    lightingOption: { code: /STRIP|SPOTS_AND/ },
    lighting: { temperature: "WARM", brightness: 75, cove: true },
    copDetails: { buttons: "ROUND", display: "TFT", braille: false },
    palette: ["#5b3a21", "#d4af37", "#e4d6bd"],
  },
  {
    id: "modernWhite",
    name: { ar: "مودرن أبيض", en: "Modern white" },
    blurb: { ar: "أبيض لامع وستانلس سفلي — نظيف ومضيء", en: "Gloss white over brushed steel — bright and clean" },
    wall: { cat: ["SOLID"], tags: ["light"], code: /WHITE|GLOSS/, tone: ["light"], avoid: /HOSPITAL/ },
    split: { lower: { cat: ["METAL"], metal: ["steel"], code: /BRUSHED|HAIRLINE|304/, avoid: /MIRROR|CHECKER/ }, heightMm: 1000, walls: "all" },
    floor: { cat: ["STONE"], tone: ["light", "mid"], warm: false, code: /WHITE|CARRARA|GREY|CRYSTAL/ },
    ceiling: { code: /FLAT|PANEL|LED/, tone: ["light"], avoid: /WOOD/ },
    door: { metal: ["steel"], code: /STAINLESS/ },
    skirting: { cat: ["METAL"], metal: ["steel"], avoid: /MIRROR|CHECKER/ },
    handrail: { metal: ["steel"], code: /FLAT|ROUND/ },
    mirror: true,
    cop: { code: /LCD|GLASS/ },
    lightingOption: { code: /SPOTS|PANEL/ },
    lighting: { temperature: "COOL", brightness: 85, cove: false },
    copDetails: { buttons: "SQUARE", display: "LCD", braille: false },
    palette: ["#f3f3f1", "#c9ced3", "#eeede9"],
  },
  {
    id: "classicWood",
    name: { ar: "كلاسيك خشب", en: "Classic wood" },
    blurb: { ar: "خشب فاتح فوق جوز غامق ورخام بيج", en: "Light veneer over walnut wainscot, beige marble" },
    wall: { cat: ["WOOD"], tone: ["mid", "light"], warm: true, code: /OAK|TEAK|ASH|VENEER/ },
    split: { lower: { cat: ["WOOD"], tone: ["dark", "mid"], code: /WALNUT|EBONY|DARK/ }, heightMm: 900, walls: "all" },
    floor: { cat: ["STONE"], tags: ["warm"], code: /BOTTICINO|CREMA|DAINO|SYLVIA|BEIGE/, warm: true },
    ceiling: { code: /WOOD|SLAT/, cat: ["WOOD"] },
    door: { metal: ["bronze", "gold", "steel"], code: /STAINLESS|FRAME/ },
    skirting: { cat: ["WOOD"], tone: ["dark"] },
    handrail: { code: /WOOD/, cat: ["WOOD"] },
    mirror: true,
    cop: { code: /DOT|LCD/ },
    lighting: { temperature: "WARM", brightness: 70, cove: false },
    copDetails: { buttons: "ROUND", display: "DOT_MATRIX", braille: false },
    palette: ["#c9a676", "#6e4a32", "#e4d6bd"],
  },
  {
    id: "industrial",
    name: { ar: "صناعي أسود", en: "Industrial black" },
    blurb: { ar: "ستانلس أسود وجرانيت غامق وإضاءة قوية", en: "Black steel, dark granite, strong light" },
    wall: { cat: ["METAL", "SOLID"], metal: ["black"], tags: ["dark"], tone: ["dark"], avoid: /MIRROR/ },
    accentWall: { cat: ["PATTERN", "METAL", "SOLID"], code: /LINEN|CHARCOAL|GREY|CHECKER/, warm: false, avoid: /GOLD|ROSE/ },
    floor: { cat: ["STONE"], tone: ["dark", "mid"], code: /BLACK|GRANITE|TERRAZZO_GREY|PORCELAIN_GREY/, warm: false },
    ceiling: { metal: ["black", "steel"], code: /PERF|SLOT|BRICK|CHEVRON|FRAME/ },
    door: { metal: ["black", "steel"], code: /BLACK|STAINLESS/ },
    skirting: { cat: ["METAL"], metal: ["black", "steel"], avoid: /MIRROR/ },
    handrail: { metal: ["black", "steel"], code: /BLACK|FLAT/ },
    mirror: false,
    cop: { code: /TFT|GLASS|LCD/ },
    lighting: { temperature: "NEUTRAL", brightness: 90, cove: false },
    copDetails: { buttons: "SQUARE", display: "TFT", braille: false },
    palette: ["#2f3033", "#1e1e1e", "#9a9a98"],
  },
  {
    id: "hospital",
    name: { ar: "مستشفى نظيف", en: "Clean clinic" },
    blurb: { ar: "أبيض مضاد للبكتيريا وستانلس سفلي يتحمل الصدمات", en: "Antibacterial white over bump-proof steel" },
    wall: { cat: ["SOLID"], tags: ["hygienic", "light"], code: /HOSPITAL|WHITE/, tone: ["light"] },
    split: { lower: { cat: ["METAL"], metal: ["steel"], code: /BRUSHED|304|HAIRLINE/, avoid: /MIRROR|GOLD/ }, heightMm: 1000, walls: "all" },
    floor: { tags: ["hygienic"], code: /HOSPITAL|VINYL/ },
    ceiling: { code: /FLAT|PANEL|LED/, tone: ["light"], avoid: /WOOD|PERF/ },
    door: { metal: ["steel"], code: /STAINLESS/ },
    skirting: { cat: ["METAL"], metal: ["steel"], avoid: /MIRROR/ },
    handrail: { metal: ["steel"], code: /ROUND|FLAT/ },
    mirror: false,
    cop: { code: /LCD|DOT/ },
    lighting: { temperature: "COOL", brightness: 100, cove: false },
    copDetails: { buttons: "ROUND", display: "LCD", braille: true },
    palette: ["#eef1f0", "#c9ced3", "#9fb5b0"],
  },
  {
    id: "villa",
    name: { ar: "فيلا دافئة", en: "Warm villa" },
    blurb: { ar: "كريمي وخشب جوز ورخام فاتح وإضاءة مخفية", en: "Cream, walnut panels, soft stone, cove light" },
    wall: { cat: ["SOLID", "WOOD"], tags: ["warm", "light"], code: /CREAM|ASH|OAK/, tone: ["light"], warm: true },
    accentWall: { cat: ["WOOD", "FABRIC"], code: /WALNUT|LEATHER|TEAK/, warm: true, tone: ["mid", "dark"] },
    floor: { cat: ["STONE"], tags: ["warm"], code: /TRAVERTINE|CREMA|GALALA|BOTTICINO|BEIGE/, warm: true },
    ceiling: { code: /WOOD|SLAT|PERF/, metal: ["rose", "gold", "bronze"], warm: true },
    door: { metal: ["bronze", "gold", "steel"] },
    skirting: { cat: ["METAL"], metal: ["bronze", "gold"] },
    handrail: { metal: ["bronze", "gold"], code: /GOLD|WOOD/ },
    mirror: true,
    cop: { code: /TFT|LCD/ },
    lightingOption: { code: /STRIP|SPOTS_AND/ },
    lighting: { temperature: "WARM", brightness: 65, cove: true },
    copDetails: { buttons: "ROUND", display: "TFT", braille: false },
    palette: ["#ece3d0", "#6e4a32", "#d8c4a0"],
  },
  {
    id: "office",
    name: { ar: "إداري أنيق", en: "Executive office" },
    blurb: { ar: "رمادي هادئ وجدار من خشب الأبنوس ورخام رمادي", en: "Quiet grey, an ebony feature wall, grey marble" },
    wall: { cat: ["SOLID", "METAL", "FABRIC"], code: /GREY|LINEN|HAIRLINE|304/, warm: false, tone: ["mid", "light"], avoid: /MIRROR|GOLD|ROSE|CHECKER|BLACK/ },
    accentWall: { cat: ["WOOD"], tone: ["dark"], code: /EBONY|WALNUT/ },
    floor: { cat: ["STONE"], warm: false, code: /GREY|TUNDRA|GRANITE|TERRAZZO/, tone: ["mid"] },
    ceiling: { metal: ["steel"], code: /PERF|GRID|FRAME|LED/ },
    door: { metal: ["steel", "black"], code: /STAINLESS|TELESCOPIC/ },
    skirting: { cat: ["METAL"], metal: ["steel", "black"], avoid: /MIRROR/ },
    handrail: { metal: ["steel"], code: /FLAT/ },
    mirror: true,
    cop: { code: /TFT|GLASS|LCD/ },
    lighting: { temperature: "NEUTRAL", brightness: 85, cove: false },
    copDetails: { buttons: "SQUARE", display: "TFT", braille: false },
    palette: ["#a3a5a6", "#3a2a22", "#8e9196"],
  },
  {
    id: "economy",
    name: { ar: "اقتصادي عملي", en: "Smart economy" },
    blurb: { ar: "صاج مدهون وأرضية فينيل — عملي ومتين", en: "Painted steel and vinyl — tough and sensible" },
    wall: { code: /PAINTED|LAMINATE/, cat: ["SOLID"], tags: ["practical"], avoid: /HOSPITAL|GLOSS/ },
    floor: { code: /PVC|VINYL|PORCELAIN|RUBBER/, tags: ["practical"], avoid: /HOSPITAL/ },
    ceiling: { code: /FLAT|LED_FRAME|STAINLESS/, avoid: /PERF|WOOD/ },
    door: { code: /PAINTED|STAINLESS/, avoid: /GOLD|GLASS/ },
    handrail: { metal: ["steel"], code: /FLAT|ROUND/ },
    mirror: false,
    cop: { code: /DOT/ },
    lighting: { temperature: "NEUTRAL", brightness: 80, cove: false },
    copDetails: { buttons: "ROUND", display: "DOT_MATRIX", braille: false },
    palette: ["#c4c8cb", "#8f9296", "#cfd3d6"],
  },
  {
    id: "royalGold",
    name: { ar: "ذهبي ملكي", en: "Royal gold" },
    blurb: { ar: "ذهبي هيرلاين ومرآة ذهبية ورخام أسود جولد", en: "Gold hairline, gold mirror, black-and-gold marble" },
    wall: { cat: ["METAL", "PATTERN"], metal: ["gold"], code: /HAIRLINE|LEATHER/, avoid: /MIRROR/ },
    accentWall: { cat: ["METAL"], metal: ["gold", "rose"], code: /MIRROR/ },
    floor: { cat: ["STONE"], tags: ["luxury", "dark"], code: /BLACK_GOLD|GALAXY|BLACK/, tone: ["dark"] },
    ceiling: { metal: ["gold"], code: /ISLAMIC|STAR|ROSETTE|SUNBURST|PERF/ },
    door: { metal: ["gold"], code: LUX },
    doorFinish: { cat: ["METAL"], metal: ["gold"] },
    skirting: { cat: ["METAL"], metal: ["gold"] },
    handrail: { metal: ["gold"], code: /GOLD/ },
    mirror: true,
    cop: { code: /TFT|GLASS|TOUCH/ },
    lightingOption: { code: /STRIP|SPOTS_AND/ },
    lighting: { temperature: "WARM", brightness: 85, cove: true },
    copDetails: { buttons: "ROUND", display: "TFT", braille: false },
    palette: ["#d4af37", "#141414", "#c8a45c"],
  },
  {
    id: "marbleCove",
    name: { ar: "رخام وإضاءة مخفية", en: "Marble & cove light" },
    blurb: { ar: "جدران رخام فاتح وأرضية غامقة وإضاءة مخفية حول السقف", en: "Light marble walls, a dark floor, hidden cove light" },
    wall: { cat: ["STONE"], code: /MARBLE|CALACATTA|CARRARA/, tone: ["light"] },
    floor: { cat: ["STONE"], tone: ["dark", "mid"], code: /EMPERADOR_DARK|BLACK|GALAXY|GRANITE/, avoid: /WHITE|CARRARA/ },
    ceiling: { code: /FLAT|PANEL|BACKLIT|LED/, tone: ["light"], avoid: /WOOD/ },
    door: { metal: ["steel", "gold"], code: /STAINLESS/ },
    skirting: { cat: ["METAL"], metal: ["steel"], code: /MIRROR|BRUSHED/ },
    handrail: { metal: ["steel"], code: /ROUND/ },
    mirror: true,
    cop: { code: /GLASS|TFT|LCD/ },
    lightingOption: { code: /STRIP|PERIMETER/ },
    lighting: { temperature: "NEUTRAL", brightness: 70, cove: true },
    copDetails: { buttons: "SQUARE", display: "TFT", braille: false },
    palette: ["#f4f1ea", "#5b3d2a", "#dfe6e8"],
  },
];

export const themeById = (id: string) => THEMES.find((t) => t.id === id);

/* ------------------------------------------------------------- resolving */

export interface ThemeContext {
  catalog: CabinCatalog;
  selections: Record<string, string[]>;
  doors: DoorPlacement[];
  cop: CopPlacement | null;
}

export interface ThemeResult {
  /** The full selection map after the theme (untouched groups kept). */
  selections: Record<string, string[]>;
  /** The design-control fields to set (walls replaced wholesale). */
  design: LayoutDesign;
  /** What each role got (option id, or a marker for lighting / COP details). */
  picks: Partial<Record<ThemeRole, string | null>>;
  applied: ThemeRole[];
  /** Roles the catalog had nothing for; left as they were. */
  skipped: ThemeRole[];
}

/** The wall an accent goes on: the back wall, else the first wall with no door and no panel. */
export function accentWallFor(doors: DoorPlacement[], cop: CopPlacement | null): WallId | null {
  const blocked = new Set(doors.map((d) => d.wall));
  for (const wall of ["BACK", "LEFT", "RIGHT"] as WallId[]) if (!blocked.has(wall) && cop?.wall !== wall) return wall;
  for (const wall of ["BACK", "LEFT", "RIGHT"] as WallId[]) if (!blocked.has(wall)) return wall;
  return null;
}

/** Resolves a theme against the live catalog. Pure. */
export function resolveTheme(theme: ThemeDef, ctx: ThemeContext, pick?: Picker): ThemeResult {
  const { catalog } = ctx;
  const selections: Record<string, string[]> = { ...ctx.selections };
  const picks: ThemeResult["picks"] = {};
  const applied: ThemeRole[] = [];
  const skipped: ThemeRole[] = [];
  const opts = (exclude?: Set<string>) => ({ exclude, pick });

  /** Sets a SINGLE slot group to the best match (or clears an optional one for `null`). */
  const slotPick = (role: ThemeRole, slot: Parameters<typeof groupForSlot>[1], want: Want | null | undefined) => {
    const group = groupForSlot(catalog, slot);
    if (!group || want === undefined) return null;
    if (want === null) {
      if (!group.isRequired) {
        selections[group.id] = [];
        picks[role] = null;
        applied.push(role);
      }
      return null;
    }
    const option = matchOption(group, want, opts());
    if (!option) {
      skipped.push(role);
      return null;
    }
    selections[group.id] = [option.id];
    picks[role] = option.id;
    applied.push(role);
    return option;
  };

  const wallGroup = groupForSlot(catalog, "WALL");
  const main = slotPick("wall", "WALL", theme.wall);
  const used = new Set(main ? [main.id] : []);
  const walls: Partial<Record<WallId, WallTreatment>> = {};

  // Accent wall.
  if (theme.accentWall) {
    const wall = accentWallFor(ctx.doors, ctx.cop);
    const option = wall ? matchOption(wallGroup, theme.accentWall, opts(used)) : null;
    if (wall && option) {
      walls[wall] = { optionId: option.id, split: null, glass: false };
      picks.accentWall = option.id;
      applied.push("accentWall");
    } else skipped.push("accentWall");
  }

  // Two-tone walls.
  if (theme.split) {
    const lower = matchOption(wallGroup, theme.split.lower, opts(used));
    if (lower) {
      const targets = theme.split.walls === "all" ? WALLS : (["LEFT", "RIGHT"] as WallId[]);
      for (const wall of targets) {
        const t = walls[wall] ?? { optionId: null, split: null, glass: false };
        walls[wall] = { ...t, split: { heightMm: theme.split.heightMm, lowerOptionId: lower.id } };
      }
      picks.lowerBand = lower.id;
      applied.push("lowerBand");
    } else skipped.push("lowerBand");
  }

  slotPick("floor", "FLOOR", theme.floor);
  slotPick("ceiling", "CEILING", theme.ceiling);
  slotPick("door", "DOOR", theme.door);
  slotPick("handrail", "HANDRAIL", theme.handrail);
  slotPick("cop", "COP", theme.cop);
  slotPick("lightingOption", "LIGHTING", theme.lightingOption);

  // Mirror: any option of the mirror group (the first, or a "half back wall" one).
  const mirrorGroup = groupForSlot(catalog, "MIRROR");
  if (mirrorGroup) {
    if (theme.mirror) {
      const option = matchOption(mirrorGroup, { code: /HALF/ }, opts()) ?? mirrorGroup.options[0];
      if (option) {
        selections[mirrorGroup.id] = [option.id];
        picks.mirror = option.id;
        applied.push("mirror");
      } else skipped.push("mirror");
    } else if (!mirrorGroup.isRequired) {
      selections[mirrorGroup.id] = [];
      picks.mirror = null;
      applied.push("mirror");
    }
  }

  const finishFor = (role: "doorFinish" | "skirting", want?: Want) => {
    if (!want) return null;
    const option = matchOption(wallGroup, want, opts());
    if (option) {
      picks[role] = option.id;
      applied.push(role);
      return option.id;
    }
    skipped.push(role);
    return null;
  };

  const design: LayoutDesign = {
    walls,
    lighting: { ...theme.lighting },
    cop: { ...theme.copDetails },
    doorFinishOptionId: finishFor("doorFinish", theme.doorFinish),
    skirtingOptionId: finishFor("skirting", theme.skirting),
  };
  picks.lighting = theme.lighting.temperature;
  picks.copDetails = theme.copDetails.display;
  applied.push("lighting", "copDetails");
  return { selections, design, picks, applied, skipped };
}

/* ------------------------------------------------------------- surprise */

const WARM_METALS: Tint[] = ["gold", "bronze", "rose"];
const COOL_METALS: Tint[] = ["steel", "black"];

/**
 * «فاجئني»: a random but coordinated theme from a seed. Harmony rules:
 *  - two dominant materials (the walls and the floor), never the same tone,
 *  - one accent metal used everywhere an accent goes (handrail, door frame,
 *    ceiling trim, kick plate, an optional lower band),
 *  - warm materials get warm metals and warm light; cool ones cool.
 */
export function surpriseTheme(seed: number): ThemeDef {
  const rnd = mulberry32(seed);
  const pickOf = <T,>(list: T[]) => list[Math.floor(rnd() * list.length) % list.length];
  const warm = rnd() < 0.55;
  const wallFamily = pickOf<{ cat: MaterialCategory[]; tone: Tone[] }>(
    warm
      ? [
          { cat: ["WOOD"], tone: ["mid", "dark"] },
          { cat: ["WOOD"], tone: ["light"] },
          { cat: ["SOLID"], tone: ["light"] },
          { cat: ["FABRIC"], tone: ["mid", "dark"] },
          { cat: ["STONE"], tone: ["light"] },
        ]
      : [
          { cat: ["SOLID"], tone: ["light"] },
          { cat: ["SOLID"], tone: ["mid", "dark"] },
          { cat: ["METAL"], tone: ["mid", "light"] },
          { cat: ["STONE"], tone: ["light"] },
          { cat: ["FABRIC"], tone: ["mid"] },
        ],
  );
  const wallLight = wallFamily.tone.includes("light");
  // The floor contrasts with the walls (also what EN 81-70 asks for).
  const floorTone: Tone[] = wallLight ? ["mid", "dark"] : ["light", "mid"];
  const metal = pickOf(warm ? WARM_METALS : COOL_METALS);
  const metalWant: Want = { cat: ["METAL", "PATTERN"], metal: [metal], avoid: /CHECKER/ };
  const twoTone = wallLight && rnd() < 0.4;
  const temperature = warm ? "WARM" : rnd() < 0.5 ? "COOL" : "NEUTRAL";
  return {
    id: `surprise-${seed}`,
    name: { ar: "فاجئني", en: "Surprise me" },
    blurb: { ar: "تركيبة عشوائية متناسقة", en: "A random coordinated look" },
    wall: { cat: wallFamily.cat, tone: wallFamily.tone, warm, avoid: /MIRROR|GLASS|CHECKER/ },
    ...(twoTone ? { split: { lower: { ...metalWant, avoid: /MIRROR|CHECKER/ }, heightMm: 900 + Math.round(rnd() * 3) * 100, walls: "all" as const } } : {}),
    floor: { cat: ["STONE"], tone: floorTone, warm },
    ceiling: { metal: [metal], code: /PERF|LED|FLAT|PANEL/, ...(warm ? {} : { avoid: /WOOD/ }) },
    door: { metal: [metal] },
    skirting: { ...metalWant, avoid: /MIRROR|CHECKER/ },
    handrail: { metal: [metal] },
    mirror: rnd() < 0.7,
    lighting: { temperature, brightness: 60 + Math.round(rnd() * 8) * 5, cove: rnd() < 0.5 },
    copDetails: { buttons: rnd() < 0.5 ? "ROUND" : "SQUARE", display: pickOf(["DOT_MATRIX", "LCD", "TFT"] as const), braille: false },
    palette: [],
  };
}

/** A seeded picker: any option scoring within 1.5 of the best, chosen by `rnd`. */
export function seededPicker(seed: number): Picker {
  const rnd = mulberry32(seed ^ 0x5bd1e995);
  return (ranked) => {
    const top = ranked.filter((r) => r.score >= ranked[0].score - 1.5);
    return top[Math.floor(rnd() * top.length) % top.length].option;
  };
}

/** Resolves «فاجئني» for a seed: the same seed and catalog always give the same cabin. */
export function resolveSurprise(seed: number, ctx: ThemeContext): ThemeResult & { theme: ThemeDef } {
  const theme = surpriseTheme(seed);
  return { ...resolveTheme(theme, ctx, seededPicker(seed)), theme };
}
