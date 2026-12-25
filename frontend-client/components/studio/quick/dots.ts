/** Where each visible edit point is on the canvas right now (CSS px), so a tap near one means that part. */
export const dotPositions = new Map<string, { x: number; y: number }>();

/** A finger's reach round an edit point. */
const REACH_PX = 22;

export function dotAt(x: number, y: number): string | null {
  let best: string | null = null;
  let distance = REACH_PX;
  for (const [key, p] of dotPositions) {
    const gap = Math.hypot(p.x - x, p.y - y);
    if (gap <= distance) [best, distance] = [key, gap];
  }
  return best;
}
