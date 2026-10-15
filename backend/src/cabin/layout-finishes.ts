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
  const found = await prisma.cabinOption.findMany({
    where: {
      id: { in: [...new Set(refs.map((r) => r.id))] },
      isActive: true,
      group: { renderSlot: 'WALL', isActive: true },
    },
    select: { id: true },
  });
  const ok = new Set(found.map((o) => o.id));
  return refs.find((r) => !ok.has(r.id)) ?? null;
}

/** The message for a finish that is not a wall finish ("The left wall finish is not a wall finish in the catalog"). */
export const notAWallFinish = (ref: LayoutFinishRef) =>
  `The ${ref.label} is not a wall finish in the catalog`;
