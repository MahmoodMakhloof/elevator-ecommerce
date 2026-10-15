/**
 * Keyboard maths for the interactive Top (plan) view: what Tab walks through,
 * how far an arrow key moves the focused door or fixture, and the dimension
 * chains the measurement overlay draws along each wall.
 *
 * The plan is drawn in fixed geometry (not mirrored in RTL): along FRONT/BACK
 * an offset grows left → right on screen, along LEFT/RIGHT top → bottom. So
 * ArrowRight / ArrowDown always move "forward" (+) and ArrowLeft / ArrowUp
 * "back" (−), on every wall. Pure: no React, no DOM.
 */
import {
  copRange,
  COP_WIDTH_MM,
  doorRange,
  wallLengthMm,
  type CopPlacement,
  type Dimensions,
  type DoorPlacement,
  type WallId,
} from "./geometry";
import { WALLS_ORDER, type CabinLayout } from "./layout";

export type PlanItem =
  | { kind: "wall"; wall: WallId }
  | { kind: "door"; id: string; wall: WallId }
  | { kind: "cop"; wall: WallId }
  | { kind: "mirror"; wall: WallId }
  | { kind: "featurePanel"; wall: WallId }
  | { kind: "handrail"; wall: WallId };

/** A stable key for a plan item (focus tracking, React keys). */
export const planItemKey = (item: PlanItem): string =>
  item.kind === "door" ? `door:${item.id}` : item.kind === "wall" || item.kind === "handrail" ? `${item.kind}:${item.wall}` : item.kind;

/** Tab order: the four walls, then the doors, the panel and the fixtures. */
export function planItems(doors: DoorPlacement[], cop: CopPlacement | null, layout: CabinLayout | null): PlanItem[] {
  const items: PlanItem[] = WALLS_ORDER.map((wall) => ({ kind: "wall", wall }));
  for (const d of doors) items.push({ kind: "door", id: d.id, wall: d.wall });
  if (cop) items.push({ kind: "cop", wall: cop.wall });
  if (layout?.mirror) items.push({ kind: "mirror", wall: layout.mirror.wall });
  if (layout?.featurePanel) items.push({ kind: "featurePanel", wall: layout.featurePanel.wall });
  for (const wall of layout?.handrail.walls ?? []) items.push({ kind: "handrail", wall });
  return items;
}

/** 10 mm a press; Shift = 1 mm (fine), Alt = 100 mm (coarse). */
export function nudgeStep(mods: { shiftKey?: boolean; altKey?: boolean }): number {
  if (mods.altKey) return 100;
  if (mods.shiftKey) return 1;
  return 10;
}

/** +1 for ArrowRight/ArrowDown, −1 for ArrowLeft/ArrowUp, 0 for any other key. */
export function arrowDirection(key: string): -1 | 0 | 1 {
  if (key === "ArrowRight" || key === "ArrowDown") return 1;
  if (key === "ArrowLeft" || key === "ArrowUp") return -1;
  return 0;
}

/** A door's new offset after a nudge: it slides within its free span and never jumps a neighbour. */
export function nudgeDoorOffset(door: DoorPlacement, doors: DoorPlacement[], dims: Dimensions, deltaMm: number): number {
  const [start, end] = doorRange(door, doors, dims);
  return Math.round(Math.max(start, Math.min(door.offsetMm + deltaMm, end - door.widthMm)));
}

/** The panel after a nudge (null when its wall has no room — it stays). */
export function nudgeCop(cop: CopPlacement, doors: DoorPlacement[], dims: Dimensions, deltaMm: number): CopPlacement {
  const range = copRange(cop, doors, dims);
  if (!range) return cop;
  const offsetMm = Math.round(Math.max(range[0], Math.min(cop.offsetMm + deltaMm, range[1] - COP_WIDTH_MM)));
  return { ...cop, offsetMm };
}

/** A mirror or feature panel after a nudge: kept on its wall (the layout rules flag any clash). */
export function nudgeAlongWall<T extends { wall: WallId; offsetMm: number; widthMm: number }>(p: T, dims: Dimensions, deltaMm: number): T {
  const len = wallLengthMm(p.wall, dims);
  return { ...p, offsetMm: Math.round(Math.max(0, Math.min(p.offsetMm + deltaMm, len - p.widthMm))) };
}

/** Whether the item can be moved with the arrow keys / removed with Delete. */
export const canMove = (item: PlanItem) => item.kind === "door" || item.kind === "cop" || item.kind === "mirror" || item.kind === "featurePanel";
export const canDelete = (item: PlanItem) => item.kind === "door" || item.kind === "mirror" || item.kind === "featurePanel" || item.kind === "handrail";

/** One dimension along a wall: [from, to] in mm from the wall's start corner. */
export interface ChainSegment {
  from: number;
  to: number;
  /** "gap" = clear wall between things or to a corner; "item" = an opening or the panel. */
  kind: "gap" | "item";
}

/**
 * The measurement chain along one wall: corner → first opening/panel →
 * between them → last → corner. Only walls with a door or the panel get one.
 */
export function wallChain(wall: WallId, doors: DoorPlacement[], cop: CopPlacement | null, dims: Dimensions): ChainSegment[] {
  const len = wallLengthMm(wall, dims);
  const spans = doors
    .filter((d) => d.wall === wall)
    .map((d) => [d.offsetMm, d.offsetMm + d.widthMm] as [number, number]);
  if (cop && cop.wall === wall) spans.push([cop.offsetMm, cop.offsetMm + COP_WIDTH_MM]);
  if (!spans.length) return [];
  spans.sort((a, b) => a[0] - b[0]);
  const out: ChainSegment[] = [];
  let cursor = 0;
  for (const [a, b] of spans) {
    if (a > cursor) out.push({ from: cursor, to: a, kind: "gap" });
    out.push({ from: Math.max(a, cursor), to: b, kind: "item" });
    cursor = Math.max(cursor, b);
  }
  if (len > cursor) out.push({ from: cursor, to: len, kind: "gap" });
  return out.filter((s) => s.to - s.from > 0).map((s) => ({ ...s, from: Math.round(s.from), to: Math.round(s.to) }));
}

const W_AR: Record<WallId, string> = { FRONT: "الأمامي", BACK: "الخلفي", LEFT: "الشمال", RIGHT: "اليمين" };
const W_EN: Record<WallId, string> = { FRONT: "front", BACK: "back", LEFT: "left", RIGHT: "right" };

/** What a screen reader hears for an item ("Door 1 on the front wall, 150 mm from the corner"). */
export function planItemLabel(
  item: PlanItem,
  ctx: { doors: DoorPlacement[]; cop: CopPlacement | null; layout: CabinLayout | null; dims: Dimensions },
): { ar: string; en: string } {
  switch (item.kind) {
    case "wall":
      return { ar: `الحيطة ال${W_AR[item.wall]}`, en: `The ${W_EN[item.wall]} wall` };
    case "door": {
      const i = ctx.doors.findIndex((d) => d.id === item.id);
      const d = ctx.doors[i];
      if (!d) return { ar: "باب", en: "Door" };
      return {
        ar: `باب ${i + 1} على الحيطة ال${W_AR[d.wall]}، عرضه ${d.widthMm} مم، على بعد ${d.offsetMm} مم من الركن`,
        en: `Door ${i + 1} on the ${W_EN[d.wall]} wall, ${d.widthMm} mm wide, ${d.offsetMm} mm from the corner`,
      };
    }
    case "cop":
      return {
        ar: `لوحة التحكم على الحيطة ال${W_AR[item.wall]}، على بعد ${ctx.cop?.offsetMm ?? 0} مم من الركن`,
        en: `Control panel on the ${W_EN[item.wall]} wall, ${ctx.cop?.offsetMm ?? 0} mm from the corner`,
      };
    case "mirror":
      return {
        ar: `المراية على الحيطة ال${W_AR[item.wall]}، على بعد ${ctx.layout?.mirror?.offsetMm ?? 0} مم من الركن`,
        en: `Mirror on the ${W_EN[item.wall]} wall, ${ctx.layout?.mirror?.offsetMm ?? 0} mm from the corner`,
      };
    case "featurePanel":
      return {
        ar: `البانوه الديكوري على الحيطة ال${W_AR[item.wall]}، على بعد ${ctx.layout?.featurePanel?.offsetMm ?? 0} مم من الركن`,
        en: `Feature panel on the ${W_EN[item.wall]} wall, ${ctx.layout?.featurePanel?.offsetMm ?? 0} mm from the corner`,
      };
    case "handrail":
      return {
        ar: `درابزين على الحيطة ال${W_AR[item.wall]} على ارتفاع ${ctx.layout?.handrail.heightMm ?? 0} مم`,
        en: `Handrail on the ${W_EN[item.wall]} wall at ${ctx.layout?.handrail.heightMm ?? 0} mm`,
      };
  }
}
