import type { CabinOption } from "./types";
import { ceilingPatternById } from "./ceiling-patterns";
import { normalizeProcedural, type ProceduralSpec } from "./materials-gen";

export const MATERIAL_CATEGORIES = ["STONE", "WOOD", "METAL", "SOLID", "GLASS", "FABRIC", "PATTERN"] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

/** How the studio's 2D swatches and 3D materials render one option. */
export interface Appearance {
  color: string;
  metalness: number;
  roughness: number;
  /** An uploaded photo. Wins over {@link procedural}. */
  texture?: string;
  finish: string;
  pattern?: string;
  /** A generated material, used when there is no photo. */
  procedural?: ProceduralSpec;
  /** Real-world size of one texture tile, in millimetres. */
  tileMm?: number;
  category?: MaterialCategory;
  /** A perforated ceiling design (CEILING slot only), optionally backlit. */
  ceilingPattern?: { id: string; lit: boolean };
  tags?: string[];
}

const HEX_RE = /^#[0-9a-f]{6}$/i;
const APPEARANCE_KEYS = [
  "colorHex",
  "finish",
  "metalness",
  "roughness",
  "textureUrl",
  "pattern",
  "procedural",
  "category",
  "ceilingPattern",
  "tileMm",
] as const;
/** Default tile size per generated family, so a material reads at its real scale. */
const DEFAULT_TILE_MM: Record<string, number> = {
  MARBLE: 1200,
  GRANITE: 600,
  TRAVERTINE: 900,
  WOOD: 1100,
  BRUSHED_METAL: 1000,
  PATTERN_METAL: 800,
  SOLID: 1000,
  FABRIC: 400,
  LEATHER: 500,
  GLASS: 1000,
};

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/**
 * A same-origin path ("/materials/cabin/steel.webp") or an explicit https URL.
 * Rejects everything else, including the protocol-relative forms browsers (and
 * three.js's texture loader / CSS url()) resolve as a request to another
 * origin — "//evil.com/x" and the equivalent "/\evil.com/x" (a backslash
 * after the leading slash is treated the same as a second slash) — plus
 * `javascript:`, `data:`, and plain `http://`.
 */
function isValidTextureUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (value.startsWith("https://")) return true;
  return value.startsWith("/") && value[1] !== "/" && value[1] !== "\\";
}

/**
 * Whether an option's specs carry any of Task 4's appearance keys at all
 * (regardless of whether the individual values are well-formed). Exported so
 * `swatch.ts` can decide, without duplicating the key list, whether to prefer
 * `appearanceOf` over its own keyword heuristic. Doubles as a type guard so
 * callers get a narrowed, non-null `specs` back once it returns true.
 */
export function hasAppearanceSpecs(
  specs: Record<string, unknown> | null | undefined,
): specs is Record<string, unknown> {
  if (!specs || typeof specs !== "object") return false;
  return APPEARANCE_KEYS.some((key) => specs[key] !== undefined);
}

/**
 * The pre-Task-4 keyword/regex heuristic — guesses a plausible appearance from
 * the option's code/name. Kept as the fallback for options seeded before
 * Task 4's appearance specs (or any option whose specs carry none of them).
 */
export function legacyAppearance(option?: CabinOption | null): Appearance {
  const code = `${option?.code ?? ""} ${option?.name ?? ""}`.toUpperCase();
  let color = "#e0e2df";
  let metalness = 0.1;
  let roughness = 0.55;
  let finish = "PAINT";
  let texture: string | undefined;
  if (/WOOD|WALNUT/.test(code)) {
    texture = "walnut";
    color = "#ffffff";
    roughness = 0.6;
    finish = "WOOD";
  } else if (/GRANITE/.test(code)) {
    texture = "granite";
    color = "#ffffff";
    roughness = 0.3;
    finish = "STONE";
  } else if (/MARBLE|CARRARA|BOTTICINO/.test(code)) {
    texture = "marble";
    color = /BOTTICINO/.test(code) ? "#e4d2af" : "#ffffff";
    roughness = 0.25;
    finish = "STONE";
  } else if (/STAINLESS|PVD|STEEL|TELESCOPIC/.test(code) && !/PAINTED/.test(code)) {
    texture = "steel";
    color = /ROSE/.test(code) ? "#d9a48a" : /GOLD/.test(code) ? "#d5b467" : "#ffffff";
    metalness = 0.8;
    roughness = /MIRROR/.test(code) ? 0.12 : 0.34;
    finish = "METAL";
  } else if (/GLASS/.test(code)) {
    color = "#b9d9dc";
    roughness = 0.1;
    finish = "GLASS";
  } else if (/PVC|VINYL/.test(code)) {
    color = "#86837c";
    finish = "LAMINATE";
  }
  const explicit = option?.specs?.textureUrl;
  return {
    color,
    metalness,
    roughness,
    finish,
    texture: typeof explicit === "string" ? explicit : texture ? `/materials/cabin/${texture}.webp` : undefined,
  };
}

/**
 * The single source of truth for how an option looks. Prefers Task 4's
 * data-driven appearance specs (`specs.colorHex/finish/metalness/roughness/
 * textureUrl/pattern`, written top-level onto `specs` by the seeder — see
 * backend/prisma/seed-cabin-studio.ts), field by field, and falls back to
 * `legacyAppearance` for any field an option's specs don't carry (or for the
 * whole appearance when specs carry none of these keys at all).
 *
 * Malformed spec values (a bad hex, a non-numeric metalness, a `javascript:`
 * texture URL) are treated as absent rather than trusted onto the page.
 */
export function appearanceOf(option?: CabinOption | null): Appearance {
  const specs = option?.specs as Record<string, unknown> | null | undefined;
  if (!hasAppearanceSpecs(specs)) return legacyAppearance(option);

  const legacy = legacyAppearance(option);
  const colorHex = typeof specs.colorHex === "string" && HEX_RE.test(specs.colorHex) ? specs.colorHex : legacy.color;
  const finish = typeof specs.finish === "string" ? specs.finish : legacy.finish;
  const metalness = typeof specs.metalness === "number" && Number.isFinite(specs.metalness) ? clamp01(specs.metalness) : legacy.metalness;
  const roughness = typeof specs.roughness === "number" && Number.isFinite(specs.roughness) ? clamp01(specs.roughness) : legacy.roughness;
  const texture = isValidTextureUrl(specs.textureUrl) ? specs.textureUrl : undefined;
  const pattern = typeof specs.pattern === "string" ? specs.pattern : undefined;
  // A photo wins; a generated material only stands in when there is none. The
  // legacy stock textures (walnut/steel…) are dropped once specs describe the
  // option, so a generated look is never multiplied over an unrelated photo.
  const procedural = texture ? undefined : (normalizeProcedural(specs.procedural) ?? undefined);
  const tileRaw = specs.tileMm;
  const tileMm =
    typeof tileRaw === "number" && Number.isFinite(tileRaw)
      ? Math.min(6000, Math.max(50, tileRaw))
      : procedural
        ? DEFAULT_TILE_MM[procedural.family]
        : undefined;
  const category = MATERIAL_CATEGORIES.includes(specs.category as MaterialCategory)
    ? (specs.category as MaterialCategory)
    : undefined;
  const cp = specs.ceilingPattern as { id?: unknown; lit?: unknown } | undefined;
  const ceilingPattern =
    cp && typeof cp === "object" && typeof cp.id === "string" && ceilingPatternById(cp.id)
      ? { id: cp.id, lit: cp.lit !== false }
      : undefined;
  const tags = Array.isArray(specs.tags)
    ? specs.tags.filter((t): t is string => typeof t === "string").slice(0, 12)
    : undefined;

  return {
    color: colorHex,
    finish,
    metalness,
    roughness,
    texture,
    pattern,
    ...(procedural && { procedural }),
    ...(tileMm !== undefined && { tileMm }),
    ...(category && { category }),
    ...(ceilingPattern && { ceilingPattern }),
    ...(tags && { tags }),
  };
}
