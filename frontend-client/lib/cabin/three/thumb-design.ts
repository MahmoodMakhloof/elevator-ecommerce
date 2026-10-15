/**
 * A reference model as the design the studio would build from it (sizes,
 * doors, finishes, Montra's recommended fixture layout), and a stable key for
 * its rendered thumbnail. Pure: mirrors the store's applyModel rules without
 * touching the store, so the start screen can render references offscreen.
 */
import type { Dimensions, DoorPlacement } from "@/lib/cabin/geometry";
import { recommendedLayout, type CabinLayout } from "@/lib/cabin/layout";
import { groupForSlot } from "@/lib/cabin/slots";
import type { CabinCatalog, CabinModel, ElevatorType } from "@/lib/cabin/types";

export interface ThumbDesign {
  elevatorType: ElevatorType;
  dimensions: Dimensions;
  doors: DoorPlacement[];
  selections: Record<string, string[]>;
  layout: CabinLayout;
}

/** The model's options sorted into catalog groups; required groups it skips get their first option (as the studio does). */
export function selectionsForModel(model: CabinModel, catalog: CabinCatalog): Record<string, string[]> {
  const groupOf = new Map(catalog.groups.flatMap((g) => g.options.map((o) => [o.id, g.id] as const)));
  const selections: Record<string, string[]> = {};
  for (const { optionId } of model.modelOptions ?? []) {
    const groupId = groupOf.get(optionId);
    if (groupId) selections[groupId] = [...(selections[groupId] ?? []), optionId];
  }
  for (const group of catalog.groups)
    if (group.isRequired && group.options.length && !selections[group.id]?.length) selections[group.id] = [group.options[0].id];
  return selections;
}

export function thumbDesign(model: CabinModel, catalog: CabinCatalog): ThumbDesign {
  const dimensions = { widthMm: model.widthMm, depthMm: model.depthMm, heightMm: model.heightMm };
  const doors = (model.defaultDoorPlacements ?? []).map((d, i) => ({ ...d, id: `${model.id}-door-${i}` })) as DoorPlacement[];
  const selections = selectionsForModel(model, catalog);
  const chosen = (slot: "MIRROR" | "HANDRAIL") => {
    const group = groupForSlot(catalog, slot);
    return !!group && (selections[group.id]?.length ?? 0) > 0;
  };
  const layout = recommendedLayout({ dimensions, doors, cop: null, hasMirror: chosen("MIRROR"), hasHandrail: chosen("HANDRAIL") });
  return { elevatorType: model.elevatorType ?? "PASSENGER", dimensions, doors, selections, layout };
}

function fnv(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
    h2 ^= h2 >>> 13;
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

/**
 * A key that changes whenever the picture would: the car, its doors, and the
 * look of every chosen option (its code, name and appearance specs).
 */
export function thumbKey(design: ThumbDesign, catalog: CabinCatalog, version = 1): string {
  const options = new Map(catalog.groups.flatMap((g) => g.options.map((o) => [o.id, o] as const)));
  const looks = Object.keys(design.selections)
    .sort()
    .map((groupId) =>
      design.selections[groupId].map((id) => {
        const o = options.get(id);
        return [groupId, id, o?.code ?? "", o?.specs ?? null];
      }),
    );
  const doors = design.doors.map((d) => [d.wall, d.offsetMm, d.widthMm, d.heightMm ?? null, d.opening ?? null]);
  return `v${version}-${fnv(JSON.stringify([design.elevatorType, design.dimensions, doors, looks, design.layout]))}`;
}
