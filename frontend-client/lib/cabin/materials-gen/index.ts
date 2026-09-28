/**
 * Procedural cabin materials: pure, deterministic, seamlessly tiling texture
 * generators (no DOM). The browser wrapper turns {@link Generated} buffers
 * into three.js textures and swatches; the admin stores a
 * {@link ProceduralSpec} on `CabinOption.specs.procedural`.
 */
import { GENERATORS } from "./families";

export const FAMILIES = [
  "MARBLE",
  "GRANITE",
  "TRAVERTINE",
  "WOOD",
  "BRUSHED_METAL",
  "PATTERN_METAL",
  "SOLID",
  "FABRIC",
  "LEATHER",
  "GLASS",
] as const;
export type Family = (typeof FAMILIES)[number];

export const METAL_TINTS = ["steel", "gold", "rose", "black", "bronze"] as const;
export type MetalTint = (typeof METAL_TINTS)[number];

export interface ProceduralSpec {
  family: Family;
  params?: Record<string, unknown>;
  seed?: number;
}

export interface Generated {
  size: number;
  /** size × size RGBA, row-major, sRGB, alpha 255. */
  albedo: Uint8ClampedArray;
  roughness: number;
  metalness: number;
  /** Opacity for transparent materials (GLASS only). */
  transparent?: number;
}

type ParamDef =
  | { kind: "color"; def: string }
  | { kind: "colors"; def: string[]; min: number; max: number }
  | { kind: "number"; def: number; min: number; max: number }
  | { kind: "enum"; def: string; values: readonly string[] }
  | { kind: "bool"; def: boolean };

const color = (def: string): ParamDef => ({ kind: "color", def });
const num = (def: number, min: number, max: number): ParamDef => ({ kind: "number", def, min, max });
const oneOf = (def: string, values: readonly string[]): ParamDef => ({ kind: "enum", def, values });
const bool = (def: boolean): ParamDef => ({ kind: "bool", def });

/**
 * Every parameter each family understands, with its default and range. This
 * is the whole contract: unknown keys are dropped, missing keys defaulted,
 * numbers clamped, and a malformed value rejects the spec.
 *
 * Units: "scale"-style numbers are multipliers of the family's natural feature
 * size (1 = typical); `plankWidth` is a fraction of the tile width (0 = one
 * continuous veneer, 0.25 = four planks); `speckleSize` 0 = fine granite,
 * 1 = coarse terrazzo chips.
 */
export const PARAM_SCHEMA: Record<Family, Record<string, ParamDef>> = {
  MARBLE: {
    baseColor: color("#f1efeb"),
    veinColor: color("#6f7277"),
    veinDensity: num(0.5, 0, 1),
    veinScale: num(1, 0.25, 4),
    veinSharpness: num(0.6, 0, 1),
    tint: color("#d9d4cb"),
  },
  GRANITE: {
    baseColor: color("#8d8a86"),
    speckleColors: { kind: "colors", def: ["#2a2a2c", "#e9e6e1", "#b5a79a"], min: 1, max: 3 },
    speckleDensity: num(0.5, 0, 1),
    speckleSize: num(0.2, 0, 1),
    sparkle: num(0, 0, 1),
  },
  TRAVERTINE: {
    baseColor: color("#dccbb0"),
    bandColor: color("#c3a986"),
    bandScale: num(1, 0.25, 4),
    poreDensity: num(0.5, 0, 1),
  },
  WOOD: {
    baseColor: color("#b98a5e"),
    grainColor: color("#6e4a2c"),
    grainFrequency: num(1, 0.25, 4),
    ringWarp: num(0.5, 0, 1),
    plankWidth: num(0, 0, 0.5),
  },
  BRUSHED_METAL: {
    tint: oneOf("steel", METAL_TINTS),
    direction: oneOf("h", ["h", "v"]),
    strength: num(0.6, 0, 1),
    mirror: bool(false),
  },
  PATTERN_METAL: {
    tint: oneOf("steel", METAL_TINTS),
    pattern: oneOf("checker", ["checker", "diamond", "linen", "leather"]),
  },
  SOLID: {
    color: color("#e4e1da"),
    sheen: oneOf("satin", ["matte", "satin", "gloss"]),
    noise: num(0.4, 0, 1),
  },
  FABRIC: {
    color: color("#6d6a73"),
    scale: num(1, 0.25, 4),
  },
  LEATHER: {
    color: color("#5a3a2a"),
    scale: num(1, 0.25, 4),
  },
  GLASS: {
    tint: color("#cfe3e2"),
    opacity: num(0.35, 0.05, 1),
    frosted: bool(false),
  },
};

const HEX_RE = /^#[0-9a-f]{6}$/i;
const FAMILY_SET = new Set<string>(FAMILIES);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Returns the normalised value, or `undefined` when the input is malformed. */
function normalizeParam(def: ParamDef, value: unknown): unknown {
  if (value === undefined) return def.kind === "colors" ? [...def.def] : def.def;
  switch (def.kind) {
    case "color":
      return typeof value === "string" && HEX_RE.test(value) ? value.toLowerCase() : undefined;
    case "colors": {
      if (!Array.isArray(value) || value.length < def.min || value.length > def.max) return undefined;
      const out: string[] = [];
      for (const c of value) {
        if (typeof c !== "string" || !HEX_RE.test(c)) return undefined;
        out.push(c.toLowerCase());
      }
      return out;
    }
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
      return Math.min(def.max, Math.max(def.min, value));
    case "enum":
      return typeof value === "string" && def.values.includes(value) ? value : undefined;
    case "bool":
      return typeof value === "boolean" ? value : undefined;
  }
}

/**
 * Validates an untrusted spec (from option specs, a URL, the admin form):
 * clamps and defaults every parameter, drops unknown ones, and normalises the
 * seed to an unsigned 32-bit integer (default 1). Returns null when the family
 * is unknown or any value is malformed (a non-hex colour, a string where a
 * number belongs, an unknown enum value).
 */
export function normalizeProcedural(input: unknown): ProceduralSpec | null {
  if (!isPlainObject(input)) return null;
  const family = input.family;
  if (typeof family !== "string" || !FAMILY_SET.has(family)) return null;
  const rawParams = input.params ?? {};
  if (!isPlainObject(rawParams)) return null;
  let seed = 1;
  if (input.seed !== undefined) {
    if (typeof input.seed !== "number" || !Number.isFinite(input.seed)) return null;
    seed = Math.trunc(input.seed) >>> 0;
  }
  const schema = PARAM_SCHEMA[family as Family];
  const params: Record<string, unknown> = {};
  for (const key of Object.keys(schema)) {
    const value = normalizeParam(schema[key], rawParams[key]);
    if (value === undefined) return null;
    params[key] = value;
  }
  return { family: family as Family, params, seed };
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isPlainObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/**
 * A short, stable cache key for a spec: equal for specs that normalise to the
 * same thing (whatever their key order or hex case), different otherwise.
 */
export function specHash(spec: ProceduralSpec): string {
  const normal = normalizeProcedural(spec);
  const text = normal ? stableStringify(normal) : `invalid:${stableStringify(spec)}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9747b28c;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
    h2 ^= h2 >>> 13;
  }
  const family = (normal?.family ?? "invalid").toLowerCase().replace(/_/g, "-");
  return `${family}-${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

export const MIN_SIZE = 8;
export const MAX_SIZE = 2048;

const FALLBACK: ProceduralSpec = { family: "SOLID", params: { color: "#cccccc", sheen: "satin", noise: 0.4 }, seed: 1 };

/**
 * Renders a spec to a `size × size` texture (size is floored and clamped to
 * 8..2048). Deterministic: the same spec and size always give the same pixels.
 * The result tiles seamlessly on both axes. An invalid spec renders a neutral
 * grey rather than throwing — callers that care should validate with
 * {@link normalizeProcedural} first.
 */
export function generate(spec: ProceduralSpec, size: number): Generated {
  const n = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.floor(Number.isFinite(size) ? size : MIN_SIZE)));
  const normal = normalizeProcedural(spec) ?? normalizeProcedural(FALLBACK)!;
  return GENERATORS[normal.family](normal.params as Record<string, never>, normal.seed ?? 1, n);
}
