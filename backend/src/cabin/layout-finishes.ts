/**
 * The finishes a layout names (Montra Studio design control v1): the feature
 * panel's, each wall's and its lower band's, the inside of the car door and the
 * skirting. Every one must be an active option of the wall-finish group — the
 * group whose renderSlot is WALL (WALL_MATERIAL), the same rule the order-time
 * feature-panel check has always used.
 */
import type { PrismaService } from '../prisma/prisma.service';
import type { LayoutInput } from './layout-check';

const WALLS = ['FRONT', 'BACK', 'LEFT', 'RIGHT'] as const;
const WALL_NAME: Record<string, string> = { FRONT: 'front', BACK: 'back', LEFT: 'left', RIGHT: 'right' };

export interface LayoutFinishRef {
  /** Human name of the field, used in the error message ("left wall finish"). */
  label: string;
  id: string;
  /** The group it must belong to; absent = the wall-finish group (WALL). */
  slot?: 'FLOOR';
}

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Every option id the layout names, with what it finishes. */
export function layoutFinishRefs(layout: LayoutInput | null | undefined): LayoutFinishRef[] {
  if (!layout || typeof layout !== 'object') return [];
  const refs: LayoutFinishRef[] = [];
  const push = (label: string, id: unknown) => {
    if (isId(id)) refs.push({ label, id });
  };
  push('feature panel finish', layout.featurePanel?.optionId);
  const walls = layout.walls && typeof layout.walls === 'object' ? layout.walls : {};
  for (const wall of WALLS) {
    const t = walls[wall];
    if (!t || typeof t !== 'object') continue;
    push(`${WALL_NAME[wall]} wall finish`, t.optionId);
    push(`${WALL_NAME[wall]} wall lower finish`, t.split?.lowerOptionId);
  }
  push('door finish', layout.doorFinishOptionId);
  push('skirting finish', layout.skirtingOptionId);

  // Design control v2: every finish is a wall finish, except the floor border's (a floor finish).
  const v2Panels = Array.isArray(layout.featurePanels) ? layout.featurePanels : [];
  v2Panels.forEach((p, i) => push(`feature panel ${i + 1} finish`, p?.optionId));
  for (const wall of WALLS) {
    const t = walls[wall];
    if (!t || typeof t !== 'object') continue;
    push(`${WALL_NAME[wall]} wall joint finish`, t.panels?.jointOptionId);
    push(`${WALL_NAME[wall]} wall mid-rail finish`, t.rail?.optionId);
  }
  push('handrail finish', layout.handrailStyle?.optionId);
  push('ceiling frame finish', layout.ceiling?.frameOptionId);
  push('sill finish', layout.floor?.sillOptionId);
  push('door frame finish', layout.carDoor?.frameOptionId);
  push('corner trim finish', layout.corners?.optionId);
  push('landing frame finish', layout.landing?.frameOptionId);
  push('landing wall finish', layout.landing?.wallOptionId);
  const border = layout.floor?.borderOptionId;
  if (isId(border)) refs.push({ label: 'floor border finish', id: border, slot: 'FLOOR' });
  return refs;
}

/** The distinct option ids a layout names. */
export function layoutOptionIds(layout: LayoutInput | null | undefined): string[] {
  return [...new Set(layoutFinishRefs(layout).map((r) => r.id))];
}

/**
 * The first finish in the layout that is not an active wall finish, or null.
 * One query for the whole layout.
 */
export async function firstNonWallFinish(
  prisma: Pick<PrismaService, 'cabinOption'>,
  layout: LayoutInput | null | undefined,
): Promise<LayoutFinishRef | null> {
  const refs = layoutFinishRefs(layout);
  if (!refs.length) return null;
  // One query per group the layout names (the floor's only when it names a floor finish).
  const okIn = async (slot: 'WALL' | 'FLOOR', ids: string[]) => {
    if (!ids.length) return new Set<string>();
    const found = await prisma.cabinOption.findMany({
      where: { id: { in: [...new Set(ids)] }, isActive: true, group: { renderSlot: slot, isActive: true } },
      select: { id: true },
    });
    return new Set(found.map((o) => o.id));
  };
  const wallRefs = refs.filter((r) => !r.slot);
  const floorRefs = refs.filter((r) => r.slot === 'FLOOR');
  const okWall = await okIn('WALL', wallRefs.map((r) => r.id));
  const okFloor = await okIn('FLOOR', floorRefs.map((r) => r.id));
  return refs.find((r) => !(r.slot === 'FLOOR' ? okFloor : okWall).has(r.id)) ?? null;
}

/** The message for a finish in the wrong group ("The left wall finish is not a wall finish in the catalog"). */
export const notAWallFinish = (ref: LayoutFinishRef) =>
  `The ${ref.label} is not a ${ref.slot === 'FLOOR' ? 'floor' : 'wall'} finish in the catalog`;
