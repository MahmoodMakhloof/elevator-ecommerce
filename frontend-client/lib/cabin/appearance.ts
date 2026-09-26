import type { CabinOption } from "./types";

/** How the studio's 2D swatches and 3D materials render one option. */
export interface Appearance {
  color: string;
  metalness: number;
  roughness: number;
  texture?: string;
  finish: string;
  pattern?: string;
}

const HEX_RE = /^#[0-9a-f]{6}$/i;
const APPEARANCE_KEYS = ["colorHex", "finish", "metalness", "roughness", "textureUrl", "pattern"] as const;

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function isValidTextureUrl(value: unknown): value is string {
  return typeof value === "string" && (value.startsWith("/") || value.startsWith("https://"));
}

/**
 * Whether an option's specs carry any of Task 4's appearance keys at all
 * (regardless of whether the individual values are well-formed). Exported so
 * `swatch.ts` can decide, without duplicating the key list, whether to prefer
 * `appearanceOf` over its own keyword heuristic.
 */
export function hasAppearanceSpecs(specs: Record<string, unknown> | null | undefined): boolean {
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
  const colorHex = specs && typeof specs.colorHex === "string" && HEX_RE.test(specs.colorHex) ? specs.colorHex : legacy.color;
  const finish = specs && typeof specs.finish === "string" ? specs.finish : legacy.finish;
  const metalness = specs && typeof specs.metalness === "number" && Number.isFinite(specs.metalness) ? clamp01(specs.metalness) : legacy.metalness;
  const roughness = specs && typeof specs.roughness === "number" && Number.isFinite(specs.roughness) ? clamp01(specs.roughness) : legacy.roughness;
  const texture = isValidTextureUrl(specs?.textureUrl) ? (specs!.textureUrl as string) : undefined;
  const pattern = specs && typeof specs.pattern === "string" ? specs.pattern : undefined;

  return { color: colorHex, finish, metalness, roughness, texture, pattern };
}
