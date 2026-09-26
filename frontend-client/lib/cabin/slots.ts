import type { CabinCatalog, CabinOption, CabinOptionGroup, CabinRenderSlot } from "./types";

/**
 * Pre-Task-6 catalogs identify a slot's group by a fixed code. New catalogs
 * (or manufacturer-added groups) can instead set `renderSlot` directly, which
 * `groupForSlot` always tries first.
 */
const LEGACY_CODE: Record<Exclude<CabinRenderSlot, "NONE">, string> = {
  WALL: "WALL_MATERIAL",
  CEILING: "CEILING_DESIGN",
  FLOOR: "FLOOR_MARBLE",
  DOOR: "DOOR_STYLE",
  COP: "CONTROL_PANEL",
  HANDRAIL: "HANDRAIL",
  MIRROR: "MIRROR",
  LIGHTING: "LIGHTING",
};

const SLOTS = Object.keys(LEGACY_CODE) as Array<Exclude<CabinRenderSlot, "NONE">>;

/** The group that renders a given slot, by `renderSlot` first and the legacy
 * group code as a fallback. */
export function groupForSlot(
  catalog: CabinCatalog | null | undefined,
  slot: Exclude<CabinRenderSlot, "NONE">,
): CabinOptionGroup | undefined {
  return catalog?.groups.find((g) => g.renderSlot === slot) ?? catalog?.groups.find((g) => g.code === LEGACY_CODE[slot]);
}

/** The option currently selected for a slot's group, or undefined if the slot
 * has no group in this catalog or nothing is selected for it yet. */
export function pickBySlot(
  catalog: CabinCatalog | null | undefined,
  selections: Record<string, string[]>,
  slot: Exclude<CabinRenderSlot, "NONE">,
): CabinOption | undefined {
  const g = groupForSlot(catalog, slot);
  const id = g && selections[g.id]?.[0];
  return g?.options.find((o) => o.id === id);
}

/** Groups that no render slot claims — shown generically under Accessories. */
export function unslottedGroups(catalog: CabinCatalog | null | undefined): CabinOptionGroup[] {
  if (!catalog) return [];
  const claimedIds = new Set(SLOTS.map((slot) => groupForSlot(catalog, slot)?.id).filter(Boolean));
  return catalog.groups.filter((g) => !claimedIds.has(g.id));
}
