/**
 * Where the door openings fall on each wall, in the coordinates the 3D view
 * builds walls in (see Cabin3DView: each wall has its own frame, x running
 * along the wall from 0 to its interior length, -z pointing into the car,
 * metres). Pure: shared by the realism overlays, the walk-in closed doors and
 * the tests.
 */
import { wallLengthMm, type Dimensions, type DoorPlacement, type WallId } from "@/lib/cabin/geometry";

export interface Span {
  from: number;
  to: number;
}

export interface Opening extends Span {
  /** Clear height of the opening, metres. */
  height: number;
  door: DoorPlacement;
}

/** BACK and RIGHT run their frame's x against the plan's offsets (see Cabin3DView's wallFrame). */
export const FLIPPED_WALLS: ReadonlySet<WallId> = new Set<WallId>(["BACK", "RIGHT"]);

/** The openings on one wall, sorted, in that wall's frame. */
export function openingsOnWall(wall: WallId, doors: DoorPlacement[], dims: Dimensions): Opening[] {
  const length = wallLengthMm(wall, dims) / 1000;
  const h = dims.heightMm / 1000;
  const flip = FLIPPED_WALLS.has(wall);
  return doors
    .filter((door) => door.wall === wall)
    .map((door) => {
      const width = door.widthMm / 1000;
      const start = door.offsetMm / 1000;
      const from = flip ? length - start - width : start;
      return {
        from,
        to: from + width,
        height: Math.min((door.heightMm ?? dims.heightMm * 0.9) / 1000, h - 0.05),
        door,
      };
    })
    .sort((a, b) => a.from - b.from);
}

/**
 * The parts of [from, to] not covered by `holes` (each widened by `pad`),
 * dropping slivers shorter than `min`.
 */
export function subtractSpans(from: number, to: number, holes: Span[], pad = 0, min = 0.01): Span[] {
  const out: Span[] = [];
  let cursor = from;
  for (const hole of [...holes].sort((a, b) => a.from - b.from)) {
    const a = hole.from - pad;
    const b = hole.to + pad;
    if (b <= cursor) continue;
    if (a > cursor) out.push({ from: cursor, to: Math.min(a, to) });
    cursor = Math.max(cursor, b);
    if (cursor >= to) break;
  }
  if (cursor < to) out.push({ from: cursor, to });
  return out.filter((s) => s.to - s.from >= min);
}

/** Whether an opening comes within `margin` of either end of a wall of `length`. */
export function nearCorner(openings: Span[], length: number, end: "start" | "end", margin: number): boolean {
  return openings.some((o) => (end === "start" ? o.from < margin : o.to > length - margin));
}
