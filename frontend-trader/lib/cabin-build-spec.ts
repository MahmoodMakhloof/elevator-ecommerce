import type {
  CabinBuildFeaturePanel,
  CabinBuildLayout,
  CabinBuildMirror,
  CabinDesignLine,
  CabinOptionRef,
  CabinWallId,
  CabinWallTreatment,
} from './types'

/**
 * Helpers for the cabin order "build spec": the layout the customer designed,
 * frozen on the order, as the factory reads it. Pure so they can be tested
 * without rendering.
 */

export const BUILD_SPEC_WALLS: CabinWallId[] = ['FRONT', 'BACK', 'LEFT', 'RIGHT']

/** Colour temperature of each lighting mood, in kelvin. */
export const LIGHT_KELVIN: Record<string, number> = { WARM: 3000, NEUTRAL: 4000, COOL: 6000 }

/** An option's name in the reader's language, falling back to the other one; null when unknown. */
export function optionName(ref: { name: string | null; nameAr: string | null } | null | undefined, locale: 'ar' | 'en'): string | null {
  if (!ref) return null
  return (locale === 'ar' ? ref.nameAr || ref.name : ref.name || ref.nameAr) || null
}

/** The design's main wall finish, from its WALL_MATERIAL line, if it has one. */
export function mainWallFinish(lines: CabinDesignLine[] | null | undefined, locale: 'ar' | 'en'): string | null {
  const line = (lines ?? []).find((l) => l.groupCode === 'WALL_MATERIAL')
  if (!line) return null
  return (locale === 'ar' ? line.optionNameAr || line.optionName : line.optionName || line.optionNameAr) || null
}

export type WallSpec =
  | { wall: CabinWallId; kind: 'glass' }
  | {
      wall: CabinWallId
      kind: 'finish'
      /** null = the main wall finish. */
      finish: CabinOptionRef | null
      split: { heightMm: number; lowerFinish: CabinOptionRef | null } | null
    }

/** All four walls in a fixed order; a wall the customer left alone is the main finish. */
export function wallSpecs(layout: CabinBuildLayout | null | undefined): WallSpec[] {
  const walls = layout?.walls ?? {}
  return BUILD_SPEC_WALLS.map((wall) => {
    const t = walls[wall]
    if (t?.glass) return { wall, kind: 'glass' as const }
    return { wall, kind: 'finish' as const, finish: t?.finish ?? null, split: t?.split ?? null }
  })
}

/** Handrail walls that are glass: the rail is mounted on the glass frame. */
export function handrailOnGlass(layout: CabinBuildLayout | null | undefined): string[] {
  const walls = layout?.walls ?? {}
  return (layout?.handrail?.walls ?? []).filter((w) => walls[w as CabinWallId]?.glass === true)
}

/* ------------------------------------------------- design control v2 */

/** Every feature panel: the v2 list, or the single panel an older backend sends. */
export function featurePanelsOf(layout: CabinBuildLayout | null | undefined): CabinBuildFeaturePanel[] {
  if (!layout) return []
  if (Array.isArray(layout.featurePanels)) return layout.featurePanels
  const p = layout.featurePanel
  return p
    ? [{ ...p, bottomMm: null, heightMm: null, ledEdges: { top: false, bottom: false, sides: p.led } }]
    : []
}

/** Every mirror: the v2 list, or the single mirror. */
export function mirrorsOf(layout: CabinBuildLayout | null | undefined): CabinBuildMirror[] {
  if (!layout) return []
  if (Array.isArray(layout.mirrors)) return layout.mirrors
  return layout.mirror ? [layout.mirror] : []
}

/** The lit edges of a feature panel, in a fixed order (sides, top, bottom). */
export function ledEdgeKeys(p: Pick<CabinBuildFeaturePanel, 'ledEdges'>): Array<'sides' | 'top' | 'bottom'> {
  return (['sides', 'top', 'bottom'] as const).filter((e) => p.ledEdges?.[e])
}

export type WallProSpec = { wall: CabinWallId } & Pick<CabinWallTreatment, 'panels' | 'rail'>

/** The walls with panel joints or a mid-rail, in wall order (a glass wall's joints are dropped). */
export function wallProSpecs(layout: CabinBuildLayout | null | undefined): WallProSpec[] {
  const walls = layout?.walls ?? {}
  return BUILD_SPEC_WALLS.flatMap((wall) => {
    const t = walls[wall]
    const panels = t && !t.glass ? (t.panels ?? null) : null
    const rail = t?.rail ?? null
    return panels || rail ? [{ wall, panels, rail }] : []
  })
}

/** Whether the order carries any design-control v2 detail (other than the landing). */
export function hasProDetails(layout: CabinBuildLayout | null | undefined): boolean {
  if (!layout) return false
  return (
    wallProSpecs(layout).length > 0 ||
    featurePanelsOf(layout).length > 1 ||
    featurePanelsOf(layout).some((p) => p.heightMm != null || p.ledEdges.top || p.ledEdges.bottom) ||
    mirrorsOf(layout).length > 1 ||
    !!layout.mirrorStyle ||
    !!layout.handrailStyle ||
    !!layout.ceiling ||
    !!layout.floor ||
    !!layout.carDoor ||
    (!!layout.corners && layout.corners.profile !== 'SQUARE')
  )
}
