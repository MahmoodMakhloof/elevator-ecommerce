/**
 * «مطابقة المعايير» — accessibility (EN 81-70) and load/area (EN 81-20) checks
 * for the studio, in one list, each with a plain-Egyptian-Arabic explanation
 * and, where the studio can do it, a fix.
 *
 * GUIDANCE, NOT CERTIFICATION. These rules help a customer design a car that
 * is likely to pass; the installer's notified body certifies the lift.
 *
 * With the "Accessible lift" toggle off, an EN 81-70 rule that is not met is a
 * warning; with it on, a requirement (fail). EN 81-20 keeps its own levels
 * (an error in engineering.ts is a fail here too). Pure: no React, no store.
 */
import { evaluateDesign, recommendedLoadForArea } from "./engineering";
import {
  copSpans,
  COP_WIDTH_MM,
  doorRange,
  fitDoors,
  wallLengthMm,
  type CopPlacement,
  type Dimensions,
  type DoorPlacement,
  type WallId,
} from "./geometry";
import {
  freeRuns,
  glassWalls,
  handrailRuns,
  HANDRAIL_RECOMMENDED_MM,
  normalizeLayout,
  type CabinLayout,
  type LayoutContext,
} from "./layout";
import { luminance } from "./themes";
import type { ElevatorType, ElevatorTypeProfile } from "./types";

export type ComplianceStatus = "pass" | "warn" | "fail" | "info";
export type ComplianceStandard = "EN 81-70" | "EN 81-20";
export type ComplianceRuleId =
  | "LOAD_AREA"
  | "DOOR_HEADROOM"
  | "DOOR_CLEAR_WIDTH"
  | "CAR_SIZE"
  | "HANDRAIL_SIDE"
  | "COP_HEIGHT"
  | "COP_CORNER"
  | "COP_TACTILE"
  | "MIRROR_TURN"
  | "FLOOR_CONTRAST";

type Text = { ar: string; en: string };

export interface ComplianceCheck {
  id: ComplianceRuleId;
  standard: ComplianceStandard;
  status: ComplianceStatus;
  title: Text;
  /** Why it matters / what to change, in plain words. */
  detail: Text;
  /** «خليها مطابقة» can fix this one. */
  fixable: boolean;
  /** Where in the studio the customer changes it by hand. */
  tool: "size" | "doors" | "cop" | "layout" | "walls" | "floor";
}

export interface ComplianceInput {
  elevatorType: ElevatorType;
  dimensions: Dimensions;
  doors: DoorPlacement[];
  cop: CopPlacement | null;
  /** The layout in force (the store's effectiveLayout). */
  layout: CabinLayout;
  ratedLoadKg: number | null;
  /** The "Accessible lift" toggle: EN 81-70 rules become requirements. */
  accessible: boolean;
  hasHandrail: boolean;
  hasMirror: boolean;
  /** Size and door limits of the lift type, for the fixes. */
  limits?: ElevatorTypeProfile["limits"];
  profile?: ElevatorTypeProfile | null;
  /** Representative colours of the floor and the main wall finish. */
  floorHex?: string | null;
  wallHex?: string | null;
  /** Options the fix may select when the design has no handrail / mirror. */
  handrailOptionId?: string | null;
  mirrorOptionId?: string | null;
}

// EN 81-70 figures used by the rules.
export const ACCESSIBLE_DOOR_MM = 800;
export const ACCESSIBLE_CAR: { widthMm: number; depthMm: number } = { widthMm: 1100, depthMm: 1400 };
export const HANDRAIL_TOLERANCE_MM = 25;
export const COP_BUTTON_BAND_MM: [number, number] = [900, 1200];
export const COP_CORNER_MIN_MM = 400;
/** A wheelchair can turn in a car at least this big each way (or 2000 × 1400). */
export const TURN_SQUARE_MM = 1500;
/** Light reflectance value difference (0..100) recommended between floor and walls. */
export const CONTRAST_LRV = 30;

const OPPOSITE: Record<WallId, WallId> = { FRONT: "BACK", BACK: "FRONT", LEFT: "RIGHT", RIGHT: "LEFT" };
const SIDES: Record<WallId, WallId[]> = {
  FRONT: ["LEFT", "RIGHT"],
  BACK: ["LEFT", "RIGHT"],
  LEFT: ["FRONT", "BACK"],
  RIGHT: ["FRONT", "BACK"],
};

/** The entrance wall: the first door's. */
export function entranceWall(doors: DoorPlacement[]): WallId {
  return doors[0]?.wall ?? "FRONT";
}

/** Car width (along the entrance) and depth (away from it), as EN 81-70 measures them. */
export function carSize(dims: Dimensions, doors: DoorPlacement[]): { widthMm: number; depthMm: number } {
  const wall = entranceWall(doors);
  return wall === "FRONT" || wall === "BACK"
    ? { widthMm: dims.widthMm, depthMm: dims.depthMm }
    : { widthMm: dims.depthMm, depthMm: dims.widthMm };
}

/** Whether a wheelchair can turn round inside the car. */
export function wheelchairCanTurn(dims: Dimensions, doors: DoorPlacement[]): boolean {
  const { widthMm, depthMm } = carSize(dims, doors);
  return (widthMm >= TURN_SQUARE_MM && depthMm >= TURN_SQUARE_MM) || (widthMm >= 2000 && depthMm >= 1400);
}

/** A through car (doors on opposite walls): the user rolls out forwards, no mirror needed. */
export function isThroughCar(doors: DoorPlacement[]): boolean {
  const walls = new Set(doors.map((d) => d.wall));
  return [...walls].some((w) => walls.has(OPPOSITE[w]));
}

/** Distance from the panel's edges to the nearer corner of its wall. */
export function copCornerDistance(cop: CopPlacement, dims: Dimensions): number {
  const len = wallLengthMm(cop.wall, dims);
  return Math.min(cop.offsetMm, len - cop.offsetMm - COP_WIDTH_MM);
}

/** Light reflectance value (0..100) of a colour: its relative luminance, as a percentage. */
export function lrv(hex: string): number {
  return Math.round(luminance(hex) * 100);
}

const fmt = (n: number) => String(Math.round(n));

/** Every rule, evaluated. Order: EN 81-20 first, then EN 81-70. */
export function checkCompliance(input: ComplianceInput): ComplianceCheck[] {
  const { dimensions: dims, doors, cop, layout, accessible } = input;
  const out: ComplianceCheck[] = [];
  const miss = (): ComplianceStatus => (accessible ? "fail" : "warn");

  /* ---------------- EN 81-20: load ↔ area, door headroom ---------------- */
  const eng = evaluateDesign({
    elevatorType: input.elevatorType,
    widthMm: dims.widthMm,
    depthMm: dims.depthMm,
    heightMm: dims.heightMm,
    ratedLoadKg: input.ratedLoadKg,
    doors,
    profile: input.profile ?? null,
  });
  const over = eng.checks.find((c) => c.code === "AREA_OVER_LOAD");
  const under = eng.checks.find((c) => c.code === "AREA_UNDER_PERSONS");
  const load = input.ratedLoadKg ?? eng.recommendedLoadKg;
  out.push({
    id: "LOAD_AREA",
    standard: "EN 81-20",
    status: over ? (over.level === "error" ? "fail" : "warn") : under ? "warn" : "pass",
    title: { ar: "الحمولة مناسبة للمساحة", en: "Load matches the floor area" },
    detail: over
      ? {
          ar: `الأرضية ${eng.areaM2} م² أكبر من المسموح لحمولة ${load} كجم (${eng.maxAreaForLoadM2} م²) — قد يزداد الحمل الفعلي. ارفع الحمولة أو اجعلها تلقائية.`,
          en: `${eng.areaM2} m² is more floor than a ${load} kg car may have (${eng.maxAreaForLoadM2} m²) — it could be overloaded. Raise the load or set it to automatic.`,
        }
      : under
        ? {
            ar: `الكابينة ضيقة لـ ${eng.persons} أشخاص. قلّل الحمولة أو كبّر المقاس.`,
            en: `The car is tight for ${eng.persons} persons. Lower the load or enlarge the car.`,
          }
        : {
            ar: `${eng.areaM2} م² مناسبة لحمولة ${load} كجم (${eng.persons} أشخاص).`,
            en: `${eng.areaM2} m² suits a ${load} kg load (${eng.persons} persons).`,
          },
    fixable: !!(over || under),
    tool: "size",
  });
  const tallDoor = doors.find((d) => d.heightMm != null && d.heightMm > dims.heightMm - 100);
  out.push({
    id: "DOOR_HEADROOM",
    standard: "EN 81-20",
    status: tallDoor ? "fail" : "pass",
    title: { ar: "مسافة فوق الباب", en: "Headroom over the door" },
    detail: tallDoor
      ? {
          ar: `الباب ${tallDoor.heightMm} مم مرتفع بالنسبة لسقف ${dims.heightMm} مم — يلزم 100 مم على الأقل فوقه.`,
          en: `A ${tallDoor.heightMm} mm door is too tall for a ${dims.heightMm} mm ceiling — keep 100 mm above it.`,
        }
      : { ar: "كل الأبواب تترك مسافة كافية تحت السقف.", en: "Every door leaves room under the ceiling." },
    fixable: !!tallDoor,
    tool: "doors",
  });

  /* ------------------------- EN 81-70: access -------------------------- */
  const narrow = doors.filter((d) => d.widthMm < ACCESSIBLE_DOOR_MM);
  out.push({
    id: "DOOR_CLEAR_WIDTH",
    standard: "EN 81-70",
    status: narrow.length ? miss() : "pass",
    title: { ar: "عرض الباب للكرسي المتحرك", en: "Door wide enough for a wheelchair" },
    detail: narrow.length
      ? {
          ar: `عرض الباب ${narrow.map((d) => d.widthMm).join(" و")} مم — الكرسي المتحرك يحتاج إلى ${ACCESSIBLE_DOOR_MM} مم على الأقل.`,
          en: `Door width ${narrow.map((d) => d.widthMm).join(", ")} mm — a wheelchair needs at least ${ACCESSIBLE_DOOR_MM} mm clear.`,
        }
      : { ar: `كل الأبواب ${ACCESSIBLE_DOOR_MM} مم أو أوسع.`, en: `Every door is ${ACCESSIBLE_DOOR_MM} mm or wider.` },
    fixable: narrow.length > 0,
    tool: "doors",
  });

  const car = carSize(dims, doors);
  const small = car.widthMm < ACCESSIBLE_CAR.widthMm || car.depthMm < ACCESSIBLE_CAR.depthMm;
  out.push({
    id: "CAR_SIZE",
    standard: "EN 81-70",
    status: small ? miss() : "pass",
    title: { ar: "مساحة لكرسي متحرك ومرافق", en: "Room for a wheelchair and a companion" },
    detail: small
      ? {
          ar: `الكابينة ${fmt(car.widthMm)} × ${fmt(car.depthMm)} مم — كرسي متحرك مع مرافق يحتاجان إلى ${ACCESSIBLE_CAR.widthMm} × ${ACCESSIBLE_CAR.depthMm} مم على الأقل (العرض × العمق من ناحية الباب).`,
          en: `The car is ${fmt(car.widthMm)} × ${fmt(car.depthMm)} mm — a wheelchair with a companion needs ${ACCESSIBLE_CAR.widthMm} × ${ACCESSIBLE_CAR.depthMm} mm (width × depth from the door).`,
        }
      : {
          ar: `${fmt(car.widthMm)} × ${fmt(car.depthMm)} مم — تكفي لكرسي متحرك ومرافق.`,
          en: `${fmt(car.widthMm)} × ${fmt(car.depthMm)} mm — fits a wheelchair and a companion.`,
        },
    fixable: small,
    tool: "size",
  });

  const ctx = layoutCtx(input);
  const sides = SIDES[entranceWall(doors)];
  const rh = layout.handrail.heightMm;
  const railOk =
    input.hasHandrail &&
    Math.abs(rh - HANDRAIL_RECOMMENDED_MM) <= HANDRAIL_TOLERANCE_MM &&
    layout.handrail.walls.some((w) => sides.includes(w) && handrailRuns(w, layout, ctx).length > 0);
  const railOnSide = input.hasHandrail && layout.handrail.walls.some((w) => sides.includes(w));
  out.push({
    id: "HANDRAIL_SIDE",
    standard: "EN 81-70",
    status: railOk ? "pass" : miss(),
    title: { ar: "درابزين على جدار جانبي", en: "Handrail on a side wall" },
    detail: railOk
      ? { ar: `فيه درابزين على جدار جانبي على ارتفاع ${rh} مم.`, en: `A handrail runs along a side wall at ${rh} mm.` }
      : !input.hasHandrail
        ? {
            ar: `لا يوجد درابزين. ضع واحدًا على جدار جانبي على ارتفاع ${HANDRAIL_RECOMMENDED_MM} مم لمن يحتاج إلى الاستناد.`,
            en: `No handrail. Fit one on a side wall at ${HANDRAIL_RECOMMENDED_MM} mm for anyone who needs support.`,
          }
        : !railOnSide
          ? { ar: "الدرابزين ليس على جدار جانبي — انقله إلى جدار جانبي.", en: "The handrail is not on a side wall — move it to one." }
          : {
              ar: `ارتفاع الدرابزين ${rh} مم — المطلوب ${HANDRAIL_RECOMMENDED_MM} ± ${HANDRAIL_TOLERANCE_MM} مم.`,
              en: `Handrail at ${rh} mm — ${HANDRAIL_RECOMMENDED_MM} ± ${HANDRAIL_TOLERANCE_MM} mm is required.`,
            },
    fixable: !railOk && (input.hasHandrail || !!input.handrailOptionId),
    tool: "layout",
  });

  out.push({
    id: "COP_HEIGHT",
    standard: "EN 81-70",
    status: "info",
    title: { ar: "ارتفاع أزرار اللوحة", en: "Control-panel button height" },
    detail: {
      ar: `يجب أن تكون الأزرار بين ${COP_BUTTON_BAND_MM[0]} و${COP_BUTTON_BAND_MM[1]} مم من الأرض. يُضبط ذلك في المصنع — تحقّق منه وقت التركيب.`,
      en: `Buttons belong ${COP_BUTTON_BAND_MM[0]}–${COP_BUTTON_BAND_MM[1]} mm above the floor. The factory sets this — confirm it at installation.`,
    },
    fixable: false,
    tool: "cop",
  });

  const corner = cop ? copCornerDistance(cop, dims) : null;
  const copNear = corner !== null && corner < COP_CORNER_MIN_MM;
  out.push({
    id: "COP_CORNER",
    standard: "EN 81-70",
    status: !cop ? "info" : copNear ? miss() : "pass",
    title: { ar: "اللوحة بعيدة عن الركن", en: "Control panel clear of the corner" },
    detail: !cop
      ? { ar: "لم يتم تحديد مكان للوحة التحكم بعد.", en: "The control panel has no position yet." }
      : copNear
        ? {
            ar: `اللوحة على بعد ${fmt(corner!)} مم من الركن — مستخدم الكرسي المتحرك يحتاج إلى ${COP_CORNER_MIN_MM} مم على الأقل ليصل إلى الأزرار.`,
            en: `The panel is ${fmt(corner!)} mm from a corner — a wheelchair user needs at least ${COP_CORNER_MIN_MM} mm to reach it.`,
          }
        : { ar: `اللوحة على بعد ${fmt(corner!)} مم من أقرب ركن.`, en: `The panel is ${fmt(corner!)} mm from the nearest corner.` },
    fixable: copNear && !!copCornerFix(input.cop!, doors, dims),
    tool: "cop",
  });

  const braille = layout.cop?.braille === true;
  out.push({
    id: "COP_TACTILE",
    standard: "EN 81-70",
    status: braille ? "pass" : miss(),
    title: { ar: "أزرار بارزة وبريل", en: "Tactile buttons with Braille" },
    detail: braille
      ? { ar: "على الأزرار كتابة برايل وعلامات بارزة.", en: "The buttons carry Braille and raised markings." }
      : { ar: "أضف برايل على الأزرار ليتمكن الكفيف من استخدام المصعد بمفرده.", en: "Add Braille so a blind passenger can ride on their own." },
    fixable: !braille,
    tool: "cop",
  });

  const needsMirror = !wheelchairCanTurn(dims, doors) && !isThroughCar(doors) && doors.length > 0;
  const facing = OPPOSITE[entranceWall(doors)];
  const mirrorOk = !needsMirror || (input.hasMirror && layout.mirror?.wall === facing);
  const facingGlass = glassWalls(layout).includes(facing);
  out.push({
    id: "MIRROR_TURN",
    standard: "EN 81-70",
    status: !needsMirror ? "pass" : mirrorOk ? "pass" : miss(),
    title: { ar: "مرآة أمام الباب", en: "Mirror facing the door" },
    detail: !needsMirror
      ? {
          ar: "يستطيع الكرسي المتحرك الدوران داخل الكابينة (أو الكابينة نافذة) — لا حاجة إلى مرآة للرجوع.",
          en: "A wheelchair can turn inside (or ride through) — no reversing mirror needed.",
        }
      : mirrorOk
        ? { ar: "توجد مرآة أمام الباب يرى منها مستخدم الكرسي المتحرك ما خلفه.", en: "A mirror faces the door so a wheelchair user can see behind." }
        : {
            ar: `لن يستطيع الكرسي المتحرك الدوران هنا، فسيخرج متراجعًا — ضع مرآة على الجدار ${WALL_AR[facing]} أمام الباب.`,
            en: `A wheelchair cannot turn here and reverses out — hang a mirror on the ${facing.toLowerCase()} wall facing the door.`,
          },
    fixable: needsMirror && !mirrorOk && !facingGlass && (input.hasMirror || !!input.mirrorOptionId),
    tool: "layout",
  });

  const contrast =
    input.floorHex && input.wallHex ? Math.abs(lrv(input.floorHex) - lrv(input.wallHex)) : null;
  out.push({
    id: "FLOOR_CONTRAST",
    standard: "EN 81-70",
    status: contrast === null ? "info" : contrast >= CONTRAST_LRV ? "pass" : "warn",
    title: { ar: "الأرضية متباينة عن الجدران", en: "Floor contrasts with the walls" },
    detail:
      contrast === null
        ? { ar: "اختر أرضية وتشطيب جدران لنقارن الألوان.", en: "Choose a floor and a wall finish to compare." }
        : contrast >= CONTRAST_LRV
          ? { ar: `فرق الإضاءة ${contrast} نقطة — يستطيع ضعيف النظر التمييز بين الأرض والجدار.`, en: `${contrast} points of contrast — easy to tell floor from wall.` }
          : {
              ar: `فرق الإضاءة ${contrast} نقطة فقط (يُفضّل ${CONTRAST_LRV} أو أكثر). أرضية أغمق أو أفتح تساعد ضعاف النظر.`,
              en: `Only ${contrast} points of contrast (${CONTRAST_LRV}+ is advised). A darker or lighter floor helps people with low vision.`,
            },
    fixable: false,
    tool: "floor",
  });

  return out;
}

const WALL_AR: Record<WallId, string> = { FRONT: "الأمامي", BACK: "الخلفي", LEFT: "الأيسر", RIGHT: "الأيمن" };

function layoutCtx(input: Pick<ComplianceInput, "dimensions" | "doors" | "cop" | "hasMirror" | "hasHandrail" | "layout">): LayoutContext {
  const glass = glassWalls(input.layout);
  return {
    dimensions: input.dimensions,
    doors: input.doors,
    cop: input.cop,
    hasMirror: input.hasMirror,
    hasHandrail: input.hasHandrail,
    ...(glass.length ? { avoidWalls: glass } : {}),
  };
}

/** A count per status, for the chips. */
export function complianceSummary(checks: ComplianceCheck[]): Record<ComplianceStatus, number> {
  const out: Record<ComplianceStatus, number> = { pass: 0, warn: 0, fail: 0, info: 0 };
  for (const c of checks) out[c.status] += 1;
  return out;
}

/* ------------------------------------------------------------------ fixes */

/** The nearest panel spot at least COP_CORNER_MIN_MM from both corners: its wall first, then the others. */
export function copCornerFix(cop: CopPlacement, doors: DoorPlacement[], dims: Dimensions): CopPlacement | null {
  const order: WallId[] = [cop.wall, ...SIDES[cop.wall], OPPOSITE[cop.wall]];
  for (const wall of order) {
    const len = wallLengthMm(wall, dims);
    const want = wall === cop.wall ? cop.offsetMm : len / 2 - COP_WIDTH_MM / 2;
    let bestSpot: number | null = null;
    for (const [s, e] of copSpans(wall, doors, dims)) {
      const lo = Math.max(s, COP_CORNER_MIN_MM);
      const hi = Math.min(e - COP_WIDTH_MM, len - COP_CORNER_MIN_MM - COP_WIDTH_MM);
      if (lo > hi) continue;
      const at = Math.min(Math.max(want, lo), hi);
      if (bestSpot === null || Math.abs(at - want) < Math.abs(bestSpot - want)) bestSpot = at;
    }
    if (bestSpot !== null) return { wall, offsetMm: Math.round(bestSpot) };
  }
  return null;
}

export interface ComplianceFix {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  cop: CopPlacement | null;
  layout: CabinLayout;
  /** null = automatic (the recommended load for the area). */
  ratedLoadKg: number | null;
  /** Options to select (a handrail, a mirror) so the fixed layout is drawn. */
  selectOptionIds: string[];
  /** The rules this fix makes pass. */
  fixed: ComplianceRuleId[];
}

/**
 * Every fix the studio can make, applied in a sensible order (size, doors,
 * panel, fixtures, load) on a copy of the design. The caller applies the whole
 * result as ONE undo step.
 */
export function fixCompliance(input: ComplianceInput): ComplianceFix {
  const before = new Map(checkCompliance(input).map((c) => [c.id, c.status]));
  const failing = (id: ComplianceRuleId) => {
    const s = before.get(id);
    return s === "warn" || s === "fail";
  };
  let dims = { ...input.dimensions };
  let doors = input.doors.map((d) => ({ ...d }));
  let cop = input.cop ? { ...input.cop } : null;
  let layout: CabinLayout = { ...input.layout, handrail: { ...input.layout.handrail } };
  let ratedLoadKg = input.ratedLoadKg;
  let hasHandrail = input.hasHandrail;
  let hasMirror = input.hasMirror;
  const select: string[] = [];
  const limits = input.limits;

  // 1. Car size (EN 81-70) — grow within the type's limits.
  if (failing("CAR_SIZE")) {
    const across = entranceWall(doors) === "FRONT" || entranceWall(doors) === "BACK";
    const needW = across ? ACCESSIBLE_CAR.widthMm : ACCESSIBLE_CAR.depthMm;
    const needD = across ? ACCESSIBLE_CAR.depthMm : ACCESSIBLE_CAR.widthMm;
    dims = {
      ...dims,
      widthMm: Math.min(Math.max(dims.widthMm, needW), limits?.maxWidthMm ?? Infinity),
      depthMm: Math.min(Math.max(dims.depthMm, needD), limits?.maxDepthMm ?? Infinity),
    };
    doors = fitDoors(doors, dims);
  }

  // 2. Door headroom (EN 81-20).
  if (failing("DOOR_HEADROOM")) {
    doors = doors.map((d) => (d.heightMm != null && d.heightMm > dims.heightMm - 100 ? { ...d, heightMm: dims.heightMm - 100 } : d));
  }

  // 3. Door clear width (EN 81-70) — widen around the centre where the wall has room.
  if (failing("DOOR_CLEAR_WIDTH")) {
    const max = limits?.maxDoorWidthMm ?? Infinity;
    const target = Math.min(ACCESSIBLE_DOOR_MM, max);
    for (const door of doors) {
      if (door.widthMm >= ACCESSIBLE_DOOR_MM) continue;
      const [start, end] = doorRange(door, doors, dims);
      if (end - start < target) continue;
      const centre = door.offsetMm + door.widthMm / 2;
      door.offsetMm = Math.round(Math.min(Math.max(centre - target / 2, start), end - target));
      door.widthMm = target;
    }
  }

  // 4. The panel (re-seated after any door change, then clear of the corner).
  if (cop) {
    const at = cop;
    const stillFree = copSpans(at.wall, doors, dims).some(([s, e]) => at.offsetMm >= s && at.offsetMm + COP_WIDTH_MM <= e);
    if (!stillFree || failing("COP_CORNER")) cop = copCornerFix(at, doors, dims) ?? cop;
  }
  if (failing("COP_TACTILE")) {
    layout = { ...layout, cop: { buttons: layout.cop?.buttons ?? "ROUND", display: layout.cop?.display ?? "DOT_MATRIX", braille: true } };
  }

  const ctx = (): LayoutContext => layoutCtx({ dimensions: dims, doors, cop, hasMirror, hasHandrail, layout });

  // 5. Handrail on a side wall at 900 mm.
  if (failing("HANDRAIL_SIDE") && (hasHandrail || input.handrailOptionId)) {
    if (!hasHandrail && input.handrailOptionId) {
      select.push(input.handrailOptionId);
      hasHandrail = true;
    }
    const sides = SIDES[entranceWall(doors)];
    const glass = glassWalls(layout);
    const probe = { ...layout, handrail: { walls: layout.handrail.walls, heightMm: HANDRAIL_RECOMMENDED_MM } };
    const hasRoom = (w: WallId) => handrailRuns(w, probe, ctx()).length > 0;
    const keep = probe.handrail.walls.filter(hasRoom);
    const onSide = keep.some((w) => sides.includes(w));
    const add = onSide ? null : ([...sides.filter((w) => !glass.includes(w)), ...sides.filter((w) => glass.includes(w))].find(hasRoom) ?? null);
    const walls: WallId[] = add ? [...keep, add] : keep;
    layout = { ...layout, handrail: { walls: [...new Set(walls)] as WallId[], heightMm: HANDRAIL_RECOMMENDED_MM } };
  }

  // 6. A mirror facing the door when a wheelchair cannot turn.
  if (failing("MIRROR_TURN") && (hasMirror || input.mirrorOptionId)) {
    const facing = OPPOSITE[entranceWall(doors)];
    if (!glassWalls(layout).includes(facing)) {
      if (!hasMirror && input.mirrorOptionId) {
        select.push(input.mirrorOptionId);
        hasMirror = true;
      }
      const h = dims.heightMm;
      const band: [number, number] = [HANDRAIL_RECOMMENDED_MM + 60, Math.round(h * 0.88)];
      const runs = freeRuns(facing, band, ctx());
      const run = runs.reduce<[number, number] | null>((b, r) => (!b || r[1] - r[0] > b[1] - b[0] ? r : b), null);
      if (run && run[1] - run[0] >= 300) {
        const width = Math.round(Math.min(run[1] - run[0], wallLengthMm(facing, dims) * 0.7));
        let featurePanel = layout.featurePanel;
        const mirror = {
          wall: facing,
          widthMm: width,
          offsetMm: Math.round((run[0] + run[1] - width) / 2),
          bottomMm: band[0],
          heightMm: band[1] - band[0],
        };
        // A feature panel in the mirror's way steps aside (it is decoration; the mirror is access).
        if (featurePanel && featurePanel.wall === facing) featurePanel = null;
        layout = { ...layout, mirror, featurePanel };
      }
    }
  }

  // 7. Load ↔ area: automatic load always fits the area.
  if (failing("LOAD_AREA")) ratedLoadKg = null;

  layout = normalizeLayout(layout, dims);
  const after = checkCompliance({ ...input, dimensions: dims, doors, cop, layout, ratedLoadKg, hasHandrail, hasMirror });
  const fixed = after
    .filter((c) => failing(c.id) && (c.status === "pass" || c.status === "info"))
    .map((c) => c.id);
  return { dimensions: dims, doors, cop, layout, ratedLoadKg, selectOptionIds: select, fixed };
}

/** The recommended load for a car's area (what "automatic" means). */
export const autoLoadFor = (dims: Dimensions) => recommendedLoadForArea((dims.widthMm * dims.depthMm) / 1e6);
