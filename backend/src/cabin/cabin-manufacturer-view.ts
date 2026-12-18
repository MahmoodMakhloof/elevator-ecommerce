import { Prisma } from '@prisma/client';
import { round2, toDecimal, toNumber } from '../common/money.util';
import { COP_WIDTH_MM } from './cop-placement';
import { toSupplierAddress } from '../common/supplier-address.util';
import { layoutOptionIds } from './layout-finishes';

/**
 * What a cabin factory is allowed to see about an order.
 *
 * A factory must never learn the platform margin, the customer total as such, or
 * anything about the other factories in the assignment chain (their ids, costs or
 * scores). The raw CabinOrder row carries all of that — chainSnapshot, the worst-
 * cost line amounts in configSnapshot, platformMarkup, commission fields — so the
 * manufacturer endpoints never return the row; they return this explicit shape.
 *
 * Customer identity and address are only revealed once THIS factory has taken
 * the job. Before that the factory sees the design and the delivery area only.
 */

/** Prisma include for everything the view needs. Nothing else is loaded. */
export const MANUFACTURER_ORDER_INCLUDE = {
  user: { select: { name: true, phone: true } },
  cabinDesign: {
    select: {
      widthMm: true,
      depthMm: true,
      heightMm: true,
      elevatorType: true,
      ratedLoadKg: true,
      name: true,
      doorPlacements: true,
      copPlacement: true,
      layout: true,
      model: { select: { name: true, nameAr: true } },
      selections: {
        select: {
          option: {
            select: {
              code: true,
              name: true,
              nameAr: true,
              group: { select: { code: true, name: true, nameAr: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.CabinOrderInclude;

export type ManufacturerOrderRow = Prisma.CabinOrderGetPayload<{
  include: typeof MANUFACTURER_ORDER_INCLUDE;
}>;

/** EN 81-20: one person per 75 kg of rated load. */
const KG_PER_PERSON = 75;
const ELEVATOR_TYPE_CODES = ['PASSENGER', 'BED', 'FREIGHT', 'HOME'];

/**
 * The lift the factory builds: type, rated load and the customer's design name.
 * Frozen into configSnapshot at placement; orders placed before that fall back
 * to the design row, and an unknown type reads as PASSENGER.
 */
export function orderLiftSpec(snap: any, design: any) {
  const pick = (key: string) =>
    snap && Object.prototype.hasOwnProperty.call(snap, key) ? snap[key] : design?.[key];
  const rawType = pick('elevatorType');
  const elevatorType = ELEVATOR_TYPE_CODES.includes(rawType) ? rawType : 'PASSENGER';
  const load = Number(pick('ratedLoadKg'));
  const ratedLoadKg = Number.isFinite(load) && load > 0 ? Math.round(load) : null;
  const rawName = pick('name');
  const name = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : null;
  return {
    elevatorType,
    ratedLoadKg,
    ratedPersons: ratedLoadKg != null ? Math.floor(ratedLoadKg / KG_PER_PERSON) : null,
    name,
  };
}

/** Deposit states in which the customer's deposit counts against what they still owe. */
const DEPOSIT_PAID_OR_DUE =['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'SETTLED'];

export interface ManufacturerDesignLine {
  groupCode: string | null;
  groupName: string | null;
  groupNameAr: string | null;
  optionName: string | null;
  optionNameAr: string | null;
}

function designLines(order: ManufacturerOrderRow): ManufacturerDesignLine[] {
  const snap: any = order.configSnapshot ?? {};

  // Frozen at placement, so later catalog renames do not change the job sheet.
  // Only the names are copied: each line's amount is the WORST cost in the chain.
  if (Array.isArray(snap.lines) && snap.lines.length) {
    return snap.lines.map((l: any) => ({
      groupCode: l.groupCode ?? null,
      groupName: l.groupName ?? null,
      groupNameAr: l.groupNameAr ?? null,
      optionName: l.optionName ?? null,
      optionNameAr: l.optionNameAr ?? null,
    }));
  }

  // Legacy manufacturer-first orders: { selections: { WALL: { name, nameAr, price } } }
  if (snap.selections && typeof snap.selections === 'object') {
    return Object.entries(snap.selections).map(([group, option]: [string, any]) => ({
      groupCode: group,
      groupName: group,
      groupNameAr: null,
      optionName: option?.name ?? null,
      optionNameAr: option?.nameAr ?? null,
    }));
  }

  return (order.cabinDesign?.selections ?? []).map((s) => ({
    groupCode: s.option?.group?.code ?? null,
    groupName: s.option?.group?.name ?? null,
    groupNameAr: s.option?.group?.nameAr ?? null,
    optionName: s.option?.name ?? null,
    optionNameAr: s.option?.nameAr ?? null,
  }));
}

// ───────────────────────── frozen layout (build spec) ─────────────────────────

/** A catalog option as the factory reads it. name is null if the option was since deleted. */
export interface OptionRef {
  id: string;
  name: string | null;
  nameAr: string | null;
}

/** Option names by id, from one batch lookup over every order in a response. */
export type OptionNames = Map<string, { name: string | null; nameAr: string | null }>;

const LAYOUT_WALLS = ['FRONT', 'BACK', 'LEFT', 'RIGHT'] as const;
type LayoutWall = (typeof LAYOUT_WALLS)[number];

export interface FactoryWallTreatment {
  /** null = the design's main wall finish. Ignored when glass. */
  finish: OptionRef | null;
  split: { heightMm: number; lowerFinish: OptionRef | null } | null;
  glass: boolean;
  /** v2: vertical panelisation; null = one sheet. */
  panels: { count: number; widthMm: number | null; joint: string; jointFinish: OptionRef | null } | null;
  /** v2: horizontal mid-rail / bumper (finish null = brushed steel). */
  rail: { heightMm: number; sizeMm: number; finish: OptionRef | null } | null;
}

export interface FactoryFeaturePanel {
  wall: string;
  offsetMm: number;
  widthMm: number;
  /** null = from the skirting. */
  bottomMm: number | null;
  /** null = up to the ceiling (full height). */
  heightMm: number | null;
  led: boolean;
  ledEdges: { top: boolean; bottom: boolean; sides: boolean };
  /** null = a contrast of the walls. */
  finish: OptionRef | null;
}

export interface FactoryMirror {
  wall: string;
  offsetMm: number;
  widthMm: number;
  bottomMm: number;
  heightMm: number;
}

export interface FactoryLayout {
  handrail: { walls: string[]; heightMm: number | null } | null;
  mirror: { wall: string; offsetMm: number; widthMm: number; bottomMm: number; heightMm: number } | null;
  featurePanel: { wall: string; offsetMm: number; widthMm: number; led: boolean; finish: OptionRef | null } | null;
  skirtingMm: number | null;
  /** null = the main wall finish. */
  skirtingFinish: OptionRef | null;
  /** Inside face of the car door(s); null = the main wall finish. */
  doorFinish: OptionRef | null;
  /** Only the walls the customer treated; a missing wall is the main wall finish, no split. */
  walls: Partial<Record<LayoutWall, FactoryWallTreatment>>;
  lighting: { temperature: string; brightness: number; cove: boolean } | null;
  cop: { buttons: string; display: string; braille: boolean } | null;

  /* design control v2 — null when the design does not set it */
  /** Every feature panel (the legacy single one included); `featurePanel` is the first. */
  featurePanels: FactoryFeaturePanel[];
  /** Every mirror (at most two); `mirror` is the first. */
  mirrors: FactoryMirror[];
  mirrorStyle: { shape: string; radiusMm: number; frame: string; tint: string } | null;
  handrailStyle: { profile: string; diameterMm: number; finish: OptionRef | null; ends: string; wrapCorners: boolean } | null;
  ceiling: {
    lights: { layout: string; rows: number; cols: number; count: number; direction: string; spotDiameterMm: number } | null;
    frameFinish: OptionRef | null;
    dropMm: number;
  } | null;
  floor: { borderMm: number; borderFinish: OptionRef | null; pattern: string; sillFinish: OptionRef | null } | null;
  carDoor: { style: string; vision: { widthMm: number; heightMm: number; bottomMm: number } | null; frameFinish: OptionRef | null } | null;
  corners: { profile: string; finish: OptionRef | null } | null;
  /** The landing outside the car; wallFinish is a preview only (the building's scope). */
  landing: {
    frame: string;
    frameFinish: OptionRef | null;
    lop: { style: string; side: string; heightMm: number };
    indicator: string;
    wallFinish: OptionRef | null;
  } | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Record<string, any> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : null;

/**
 * The layout frozen on the order (configSnapshot.layout); orders placed before
 * it was frozen fall back to the design row. null = Montra's recommended placement.
 */
export function orderLayout(order: { configSnapshot?: unknown; cabinDesign?: { layout?: unknown } | null }): Record<string, any> | null {
  const snap = obj(order.configSnapshot);
  if (snap && Object.prototype.hasOwnProperty.call(snap, 'layout')) return obj(snap.layout);
  return obj(order.cabinDesign?.layout);
}

/** Every option id the frozen layouts of these orders name, for one batch lookup. */
export function layoutOptionIdsOf(orders: Array<Parameters<typeof orderLayout>[0]>): string[] {
  return [...new Set(orders.flatMap((o) => layoutOptionIds(orderLayout(o) as any)))];
}

/**
 * The frozen layout as a build spec: only known fields, every option id
 * resolved to its name so the factory builds exactly what was designed.
 */
export function toFactoryLayout(layout: Record<string, any> | null, names: OptionNames = new Map()): FactoryLayout | null {
  if (!layout) return null;
  const ref = (id: unknown): OptionRef | null => {
    if (typeof id !== 'string' || !id) return null;
    const hit = names.get(id);
    return { id, name: hit?.name ?? null, nameAr: hit?.nameAr ?? null };
  };

  const rail = obj(layout.handrail);
  const m = obj(layout.mirror);
  const fp = obj(layout.featurePanel);
  const lighting = obj(layout.lighting);
  const cop = obj(layout.cop);

  const walls: FactoryLayout['walls'] = {};
  const rawWalls = obj(layout.walls) ?? {};
  for (const wall of LAYOUT_WALLS) {
    const t = obj(rawWalls[wall]);
    if (!t) continue;
    const split = obj(t.split);
    const splitHeight = num(split?.heightMm);
    const panels = obj(t.panels);
    const rail = obj(t.rail);
    walls[wall] = {
      finish: ref(t.optionId),
      split: split && splitHeight != null ? { heightMm: splitHeight, lowerFinish: ref(split.lowerOptionId) } : null,
      glass: t.glass === true,
      panels: panels
        ? { count: num(panels.count) ?? 1, widthMm: num(panels.widthMm), joint: String(panels.joint ?? 'FLUSH'), jointFinish: ref(panels.jointOptionId) }
        : null,
      rail: rail && num(rail.heightMm) != null ? { heightMm: num(rail.heightMm)!, sizeMm: num(rail.sizeMm) ?? 80, finish: ref(rail.optionId) } : null,
    };
  }

  const toPanel = (p: Record<string, any>): FactoryFeaturePanel => {
    const edges = obj(p.ledEdges);
    return {
      wall: p.wall,
      offsetMm: num(p.offsetMm) ?? 0,
      widthMm: num(p.widthMm) ?? 0,
      bottomMm: num(p.bottomMm),
      heightMm: num(p.heightMm),
      led: p.led === true,
      ledEdges: edges ? { top: edges.top === true, bottom: edges.bottom === true, sides: edges.sides === true } : { top: false, bottom: false, sides: p.led === true },
      finish: ref(p.optionId),
    };
  };
  const toMirror = (x: Record<string, any>): FactoryMirror => ({
    wall: x.wall,
    offsetMm: num(x.offsetMm) ?? 0,
    widthMm: num(x.widthMm) ?? 0,
    bottomMm: num(x.bottomMm) ?? 0,
    heightMm: num(x.heightMm) ?? 0,
  });
  // v2 keeps the panels in an array; an older order has the single panel.
  const featurePanels = (Array.isArray(layout.featurePanels) ? layout.featurePanels : fp ? [fp] : [])
    .map(obj)
    .filter((x): x is Record<string, any> => !!x)
    .map(toPanel);
  const mirrors = [m, ...(Array.isArray(layout.extraMirrors) ? layout.extraMirrors : [])]
    .map(obj)
    .filter((x): x is Record<string, any> => !!x)
    .map(toMirror);
  const ms = obj(layout.mirrorStyle);
  const hs = obj(layout.handrailStyle);
  const ceiling = obj(layout.ceiling);
  const lights = obj(ceiling?.lights);
  const floor = obj(layout.floor);
  const door = obj(layout.carDoor);
  const vision = obj(door?.vision);
  const corners = obj(layout.corners);
  const landing = obj(layout.landing);
  const lop = obj(landing?.lop);

  return {
    handrail: rail
      ? {
          walls: Array.isArray(rail.walls) ? rail.walls.filter((w: unknown) => typeof w === 'string') : [],
          heightMm: num(rail.heightMm),
        }
      : null,
    mirror: m
      ? { wall: m.wall, offsetMm: num(m.offsetMm) ?? 0, widthMm: num(m.widthMm) ?? 0, bottomMm: num(m.bottomMm) ?? 0, heightMm: num(m.heightMm) ?? 0 }
      : null,
    featurePanel: featurePanels[0]
      ? {
          wall: featurePanels[0].wall,
          offsetMm: featurePanels[0].offsetMm,
          widthMm: featurePanels[0].widthMm,
          led: featurePanels[0].led,
          finish: featurePanels[0].finish,
        }
      : null,
    skirtingMm: num(layout.skirtingMm),
    skirtingFinish: ref(layout.skirtingOptionId),
    doorFinish: ref(layout.doorFinishOptionId),
    walls,
    lighting: lighting
      ? { temperature: String(lighting.temperature), brightness: num(lighting.brightness) ?? 100, cove: lighting.cove === true }
      : null,
    cop: cop ? { buttons: String(cop.buttons), display: String(cop.display), braille: cop.braille === true } : null,

    featurePanels,
    mirrors,
    mirrorStyle: ms
      ? { shape: String(ms.shape), radiusMm: num(ms.radiusMm) ?? 0, frame: String(ms.frame), tint: String(ms.tint) }
      : null,
    handrailStyle: hs
      ? { profile: String(hs.profile), diameterMm: num(hs.diameterMm) ?? 40, finish: ref(hs.optionId), ends: String(hs.ends), wrapCorners: hs.wrapCorners === true }
      : null,
    ceiling: ceiling
      ? {
          lights: lights
            ? {
                layout: String(lights.layout),
                rows: num(lights.rows) ?? 1,
                cols: num(lights.cols) ?? 1,
                count: num(lights.count) ?? 1,
                direction: String(lights.direction),
                spotDiameterMm: num(lights.spotDiameterMm) ?? 80,
              }
            : null,
          frameFinish: ref(ceiling.frameOptionId),
          dropMm: num(ceiling.dropMm) ?? 0,
        }
      : null,
    floor: floor
      ? { borderMm: num(floor.borderMm) ?? 0, borderFinish: ref(floor.borderOptionId), pattern: String(floor.pattern), sillFinish: ref(floor.sillOptionId) }
      : null,
    carDoor: door
      ? {
          style: String(door.style),
          vision: vision ? { widthMm: num(vision.widthMm) ?? 0, heightMm: num(vision.heightMm) ?? 0, bottomMm: num(vision.bottomMm) ?? 0 } : null,
          frameFinish: ref(door.frameOptionId),
        }
      : null,
    corners: corners ? { profile: String(corners.profile), finish: ref(corners.optionId) } : null,
    landing: landing
      ? {
          frame: String(landing.frame),
          frameFinish: ref(landing.frameOptionId),
          lop: { style: String(lop?.style ?? 'BUTTONS'), side: String(lop?.side ?? 'RIGHT'), heightMm: num(lop?.heightMm) ?? 1000 },
          indicator: String(landing.indicator),
          wallFinish: ref(landing.wallOptionId),
        }
      : null,
  };
}

function deliveryArea(address: any) {
  if (!address || typeof address !== 'object') return null;
  const city = address.city ?? null;
  const governorate = address.governorate ?? address.state ?? null;
  return city || governorate ? { city, governorate } : null;
}

/**
 * @param yourPrice what this factory is paid — the accepted manufacturerPrice, or
 *                  the offer's frozen quotedCost while the order is only offered.
 * @param revealCustomer true only once this factory has accepted the order.
 * @param optionNames    names for the frozen layout's option ids; ids without one
 *                       are still returned, with null names.
 */
export function toManufacturerOrderView(
  order: ManufacturerOrderRow,
  opts: {
    yourPrice: Prisma.Decimal | number;
    revealCustomer: boolean;
    /** Names for the option ids in the frozen layout (see layoutOptionIdsOf). */
    optionNames?: OptionNames;
  },
) {
  const snap: any = order.configSnapshot ?? {};
  const design = order.cabinDesign;
  const dimensions = snap.dimensions ?? {
    widthMm: design?.widthMm,
    depthMm: design?.depthMm,
    heightMm: design?.heightMm,
  };
  const doorPlacements: any[] =
    (Array.isArray(snap.doorPlacements) ? snap.doorPlacements : null) ??
    (Array.isArray(design?.doorPlacements) ? (design!.doorPlacements as any[]) : []);

  const cop: any =
    (snap.copPlacement && typeof snap.copPlacement === 'object' ? snap.copPlacement : null) ??
    (design?.copPlacement && typeof design.copPlacement === 'object' ? design.copPlacement : null);

  // Cash-on-delivery: the customer pays the platform the deposit up front and the
  // rest to the factory on delivery. The factory then receives the deposit minus
  // the platform's cut at settlement, so it ends up with exactly yourPrice.
  const depositCounts = DEPOSIT_PAID_OR_DUE.includes(order.depositStatus);
  const deposit = toDecimal(order.depositAmount);
  const collect = round2(toDecimal(order.total).minus(depositCounts ? deposit : 0));
  const yourPrice = round2(toDecimal(opts.yourPrice));
  const liftSpec = orderLiftSpec(snap, design);

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    shippedAt: order.shippedAt,
    shippingNote: order.shippingNote ?? null,
    shippingEta: order.shippingEta ?? null,
    deliveredAt: order.deliveredAt,
    cancellationReason: order.cancellationReason,
    cancelledBy: order.cancelledBy,

    design: {
      model: design?.model ? { name: design.model.name, nameAr: design.model.nameAr } : null,
      ...liftSpec,
      // The design name is free text the customer typed ("Dad's villa, Zamalek")
      // and can identify them, so it follows the same gate as the customer's name.
      name: opts.revealCustomer ? liftSpec.name : null,
      dimensions: {
        widthMm: dimensions.widthMm,
        depthMm: dimensions.depthMm,
        heightMm: dimensions.heightMm,
      },
      doorPlacements: doorPlacements.map((d) => ({
        wall: d.wall,
        offsetMm: d.offsetMm,
        widthMm: d.widthMm,
        heightMm: typeof d.heightMm === 'number' ? d.heightMm : null,
        opening: typeof d.opening === 'string' ? d.opening : null,
      })),
      doorCount: doorPlacements.length,
      /** Where to cut the control panel opening; null on legacy orders. */
      copPlacement: cop ? { wall: cop.wall, offsetMm: cop.offsetMm, widthMm: COP_WIDTH_MM } : null,
      lines: designLines(order),
      /**
       * Fixture placement and finishes as frozen on the order, option ids
       * resolved; null = Montra's recommended placement.
       */
      layout: toFactoryLayout(orderLayout(order), opts.optionNames),
      estimatedLeadTimeDays: snap.estimatedLeadTimeDays ?? null,
    },

    /** What this factory is owed for the job. */
    manufacturerPrice: toNumber(yourPrice),
    /**
     * Deposit STATUS only. The deposit amount and percent are customer-side
     * figures (deposit + amountToCollect would add up to the customer total),
     * so they never reach the factory.
     */
    depositStatus: order.depositStatus,
    /** The customer has paid the platform a deposit (no amount). */
    customerPaidPlatform: depositCounts && ['CONFIRMED', 'SETTLED'].includes(order.depositStatus),
    depositSettledAt: order.depositSettledAt,
    /** Cash the factory collects from the customer on delivery. */
    amountToCollectFromCustomer: toNumber(collect),
    /**
     * When the platform's dues exceed the held deposit, the cash collected at the
     * door already includes them: this is what the factory then owes the platform
     * (billed on its dues invoice). 0 otherwise.
     */
    manufacturerOwesPlatform: toNumber(Prisma.Decimal.max(round2(collect.minus(yourPrice)), 0)),

    notes: opts.revealCustomer ? order.notes : null,
    customer: opts.revealCustomer
      ? { name: order.user?.name ?? null, phone: order.user?.phone ?? null }
      : null,
    shippingAddress: opts.revealCustomer ? toSupplierAddress(order.shippingAddress, { phone: true }) : null,
    deliveryArea: deliveryArea(order.shippingAddress),
  };
}

export type ManufacturerOrderView = ReturnType<typeof toManufacturerOrderView>;
