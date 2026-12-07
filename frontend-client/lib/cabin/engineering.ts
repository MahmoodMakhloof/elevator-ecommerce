/**
 * EN 81-20 engineering checks for the cabin studio. Advisory only: a `warning`
 * or `error` never blocks a quote or a save — only an `error` blocks ordering
 * (enforced where the design is submitted, not here). Tables 6/7 mirror the
 * standard; see backend/src/cabin/elevator-types.ts for per-type limits.
 */
import type { ElevatorType, ElevatorTypeProfile } from './types';

/** EN 81-20 Table 6 — rated load (kg) → maximum available car area (m²). */
const TABLE_6: Array<[number, number]> = [
  [100, 0.37], [180, 0.58], [225, 0.7], [300, 0.9], [375, 1.1], [400, 1.17], [450, 1.3], [525, 1.45],
  [600, 1.6], [630, 1.66], [675, 1.75], [750, 1.9], [800, 2.0], [825, 2.05], [900, 2.2], [975, 2.35],
  [1000, 2.4], [1050, 2.5], [1125, 2.65], [1200, 2.8], [1250, 2.9], [1275, 2.95], [1350, 3.1],
  [1425, 3.25], [1500, 3.4], [1600, 3.56], [1800, 3.88], [2000, 4.2], [2500, 5.0],
];
/** EN 81-20 Table 7 — persons → minimum available car area (m²). */
const TABLE_7 = [0.28, 0.49, 0.6, 0.79, 0.98, 1.17, 1.31, 1.45, 1.59, 1.73, 1.87, 2.01, 2.15, 2.29, 2.43, 2.57, 2.71, 2.85, 2.99, 3.13];

const round2 = (v: number) => Math.round(v * 100) / 100;

export function maxAreaForLoad(loadKg: number): number {
  if (!Number.isFinite(loadKg) || loadKg <= TABLE_6[0][0]) return TABLE_6[0][1];
  const last = TABLE_6[TABLE_6.length - 1];
  if (loadKg >= last[0]) return round2(last[1] + ((loadKg - last[0]) / 100) * 0.16);
  for (let i = 1; i < TABLE_6.length; i++) {
    const [l1, a1] = TABLE_6[i];
    if (loadKg <= l1) {
      const [l0, a0] = TABLE_6[i - 1];
      return round2(a0 + ((loadKg - l0) / (l1 - l0)) * (a1 - a0));
    }
  }
  return last[1];
}

export function personsForLoad(loadKg: number): number {
  return Math.max(0, Math.floor((Number.isFinite(loadKg) ? loadKg : 0) / 75));
}

export function minAreaForPersons(persons: number): number {
  if (persons <= 0) return 0;
  if (persons <= 20) return TABLE_7[persons - 1];
  return round2(TABLE_7[19] + (persons - 20) * 0.115);
}

export function recommendedLoadForArea(areaM2: number): number {
  for (const [load, area] of TABLE_6) if (area >= areaM2) return load;
  const [lastLoad, lastArea] = TABLE_6[TABLE_6.length - 1];
  return lastLoad + Math.ceil((areaM2 - lastArea) / 0.16) * 100;
}

export type CheckLevel = 'ok' | 'warning' | 'error';

export interface EngineeringCheck {
  level: CheckLevel;
  code: string;
  message: { ar: string; en: string };
}

export interface EngineeringSummary {
  areaM2: number;
  maxAreaForLoadM2: number;
  persons: number;
  recommendedLoadKg: number;
  checks: EngineeringCheck[];
  worst: CheckLevel;
}

const SEVERITY: Record<CheckLevel, number> = { ok: 0, warning: 1, error: 2 };

export function evaluateDesign(input: {
  elevatorType: ElevatorType;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  ratedLoadKg: number | null;
  doors: Array<{ widthMm: number; heightMm?: number }>;
  profile?: ElevatorTypeProfile | null;
}): EngineeringSummary {
  const areaM2 = round2((Math.max(0, input.widthMm) * Math.max(0, input.depthMm)) / 1e6);
  const recommendedLoadKg = recommendedLoadForArea(areaM2);
  const load = input.ratedLoadKg ?? recommendedLoadKg;
  const maxArea = maxAreaForLoad(load);
  const persons = personsForLoad(load);

  const checks: EngineeringCheck[] = [];

  if (areaM2 > maxArea + 0.005) {
    checks.push({
      level: input.elevatorType === 'FREIGHT' ? 'warning' : 'error',
      code: 'AREA_OVER_LOAD',
      message: {
        ar: `مساحة الكابينة ${areaM2} م² تتجاوز الحد الأقصى ${maxArea} م² لحمولة ${load} كجم`,
        en: `Car area ${areaM2} m² exceeds the ${maxArea} m² max for a ${load} kg rated load`,
      },
    });
  }

  if (persons > 0 && areaM2 < minAreaForPersons(persons) - 0.005) {
    const minArea = minAreaForPersons(persons);
    checks.push({
      level: 'warning',
      code: 'AREA_UNDER_PERSONS',
      message: {
        ar: `الكابينة صغيرة على ${persons} أشخاص (تحتاج ${minArea} م² على الأقل)؛ فكّر في حمولة أقل`,
        en: `The car is small for ${persons} persons (needs at least ${minArea} m²); consider a lower load`,
      },
    });
  }

  for (const door of input.doors) {
    if (door.heightMm != null && door.heightMm > input.heightMm - 100) {
      checks.push({
        level: 'error',
        code: 'DOOR_HEIGHT',
        message: {
          ar: `ارتفاع الباب ${door.heightMm} مم كبير جدًا على سقف الكابينة ${input.heightMm} مم`,
          en: `Door height ${door.heightMm} mm is too tall for the ${input.heightMm} mm cabin ceiling`,
        },
      });
    }
    if (input.profile) {
      const { minDoorWidthMm, maxDoorWidthMm } = input.profile.limits;
      if (door.widthMm < minDoorWidthMm || door.widthMm > maxDoorWidthMm) {
        checks.push({
          level: 'error',
          code: 'DOOR_WIDTH',
          message: {
            ar: `عرض الباب ${door.widthMm} مم يجب أن يكون بين ${minDoorWidthMm} و${maxDoorWidthMm} مم`,
            en: `Door width ${door.widthMm} mm must be between ${minDoorWidthMm} and ${maxDoorWidthMm} mm`,
          },
        });
      }
    }
  }

  if (input.elevatorType === 'BED' && input.depthMm < 2100) {
    checks.push({
      level: 'warning',
      code: 'BED_DEPTH',
      message: {
        ar: `النقالة القياسية تحتاج عمق 2100 مم على الأقل`,
        en: `A standard stretcher needs 2100 mm depth`,
      },
    });
  }

  if (input.elevatorType === 'HOME' && (areaM2 > 1.6 || load > 400)) {
    checks.push({
      level: 'warning',
      code: 'HOME_AREA',
      message: {
        ar: `هذا كبير على مصعد منزلي عادةً`,
        en: `This is large for a typical home lift`,
      },
    });
  }

  if (checks.length === 0) {
    checks.push({ level: 'ok', code: 'OK', message: { ar: 'التصميم مطابق للإرشادات', en: 'Design meets the guidelines' } });
  }

  const worst = checks.reduce<CheckLevel>((acc, c) => (SEVERITY[c.level] > SEVERITY[acc] ? c.level : acc), 'ok');

  return { areaM2, maxAreaForLoadM2: maxArea, persons, recommendedLoadKg, checks, worst };
}
