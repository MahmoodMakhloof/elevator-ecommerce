export const BOM_DEFAULTS = {
  doorWidthCm: 80,
  floorHeightM: 3,
  pitDepthM: 1.4,
  overheadM: 4,
} as const;

/** Geared traction at ~1 m/s: rated load (kg) → motor horsepower. */
export function requiredHpFor(capacityKg: number): number {
  if (capacityKg <= 320) return 6;
  if (capacityKg <= 450) return 7.5;
  if (capacityKg <= 630) return 10;
  if (capacityKg <= 800) return 12;
  if (capacityKg <= 1000) return 15;
  return 20;
}

const ORIGIN_AR: Record<string, string> = {
  ITALY: "إيطالي",
  TURKEY: "تركي",
  CHINA: "صيني",
  EGYPT: "مصري",
};

/** OriginPreference enum → the Arabic value used in Item.specifications["المنشأ"]. */
export function originAr(origin: string | null | undefined): string | null {
  if (!origin) return null;
  return ORIGIN_AR[origin] ?? null;
}

export interface ProjectLike {
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
}

export interface SpecLike {
  capacityKg: number;
  speedMps: number;
  stops: number;
  doorType: string;
  doorOriginPreference?: string | null;
  machineType: string;
  machineOriginPreference?: string | null;
  controlType: string;
  cabinType?: string | null;
  doorWidthCm?: number | null;
  floorHeightM?: number | null;
  pitDepthM?: number | null;
  overheadM?: number | null;
}

/**
 * Variables and helpers exposed to admin-authored BOM formulas
 * (quantityFormula, `when`, "=" spec values, attributesFormula).
 */
export function buildFormulaContext(project: ProjectLike, spec: SpecLike): Record<string, any> {
  const doorWidthCm = spec.doorWidthCm ?? BOM_DEFAULTS.doorWidthCm;
  const floorHeightM = spec.floorHeightM ?? BOM_DEFAULTS.floorHeightM;
  const pitDepthM = spec.pitDepthM ?? BOM_DEFAULTS.pitDepthM;
  const overheadM = spec.overheadM ?? BOM_DEFAULTS.overheadM;
  const travelM = Math.max(0, spec.stops - 1) * floorHeightM;
  const shaftM = Math.round((travelM + pitDepthM + overheadM) * 100) / 100;
  const requiredHp = requiredHpFor(spec.capacityKg);

  return {
    buildingsCount: project.buildingsCount,
    floorsPerBuilding: project.floorsPerBuilding,
    elevatorsCount: project.elevatorsCount,

    stops: spec.stops,
    capacityKg: spec.capacityKg,
    speedMps: spec.speedMps,
    doorType: spec.doorType,
    doorOriginPreference: spec.doorOriginPreference ?? null,
    machineType: spec.machineType,
    machineOriginPreference: spec.machineOriginPreference ?? null,
    controlType: spec.controlType,
    cabinType: spec.cabinType ?? null,

    doorWidthCm,
    floorHeightM,
    pitDepthM,
    overheadM,
    travelM,
    shaftM,
    requiredHp,
    requiredKw: Math.round(requiredHp * 0.746 * 10) / 10,

    project,
    spec,

    ceil: Math.ceil,
    floor: Math.floor,
    round: Math.round,
    min: Math.min,
    max: Math.max,
    originAr,
  };
}
