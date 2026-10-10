import { Prisma } from '@prisma/client';
import { round2, toDecimal, toNumber } from '../common/money.util';
import { COP_WIDTH_MM } from './cop-placement';
import { toSupplierAddress } from '../common/supplier-address.util';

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
 */
export function toManufacturerOrderView(
  order: ManufacturerOrderRow,
  opts: { yourPrice: Prisma.Decimal | number; revealCustomer: boolean },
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
      estimatedLeadTimeDays: snap.estimatedLeadTimeDays ?? null,
    },

    /** What this factory is owed for the job. */
    manufacturerPrice: toNumber(yourPrice),
    /** Held by the platform in escrow, never by the factory. */
    depositAmount: toNumber(order.depositAmount),
    depositStatus: order.depositStatus,
    depositPercent: toNumber(order.depositPercent),
    depositSettledAt: order.depositSettledAt,
    /** Cash the factory collects from the customer on delivery. */
    amountToCollectFromCustomer: toNumber(collect),
    /** What the platform transfers from the held deposit at settlement (never negative). */
    depositPayoutAmount: toNumber(Prisma.Decimal.max(round2(yourPrice.minus(collect)), 0)),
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
