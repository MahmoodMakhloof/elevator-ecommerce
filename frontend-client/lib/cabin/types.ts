import type { CopPlacement, Dimensions, DoorOpening, DoorPlacement, WallId } from './geometry';
import type { CabinLayout } from './layout';

export type { CopPlacement, Dimensions, DoorOpening, DoorPlacement, WallId };

/** What kind of lift the customer is designing. Omitted ⇒ PASSENGER everywhere. */
export type ElevatorType = 'PASSENGER' | 'BED' | 'FREIGHT' | 'HOME';

/** What the studio can draw or place for one option group. 'NONE' renders nothing. */
export type CabinRenderSlot =
  | 'WALL'
  | 'CEILING'
  | 'FLOOR'
  | 'DOOR'
  | 'COP'
  | 'HANDRAIL'
  | 'MIRROR'
  | 'LIGHTING'
  | 'NONE';

/**
 * What each kind of lift allows. Identical shape to the backend's
 * `ElevatorTypeProfile` (backend/src/cabin/elevator-types.ts) — the studio
 * reads these from GET /cabin/elevator-types.
 */
export interface ElevatorTypeProfile {
  code: ElevatorType;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  limits: {
    minWidthMm: number;
    maxWidthMm: number;
    minDepthMm: number;
    maxDepthMm: number;
    minHeightMm: number;
    maxHeightMm: number;
    maxDoors: number;
    minDoorWidthMm: number;
    maxDoorWidthMm: number;
    minDoorHeightMm: number;
    maxDoorHeightMm: number;
  };
  defaults: {
    widthMm: number;
    depthMm: number;
    heightMm: number;
    doorWidthMm: number;
    doorHeightMm: number;
    opening: DoorOpening;
    ratedLoadKg: number;
  };
  openings: DoorOpening[];
  loadSteps: number[];
  sizePresets: Array<{
    code: string;
    name: string;
    nameAr: string;
    widthMm: number;
    depthMm: number;
    heightMm: number;
    ratedLoadKg: number;
  }>;
  ordersEnabled: boolean;
}

/** One of the studio's visual styles (MODERN, CLASSIC, LUXURY, …). */
export interface CabinStyle {
  code: string;
  name: string;
  nameAr: string;
  accent: string;
}

/** A design shared via a public link (GET /cabin/shared/:token) — manufacturer-blind, price-blind. */
export interface SharedCabinDesign {
  name: string | null;
  elevatorType: ElevatorType;
  ratedLoadKg: number | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: Array<Omit<DoorPlacement, 'id'>>;
  copPlacement: CopPlacement | null;
  layout?: CabinLayout | null;
  modelId: string | null;
  optionIds: string[];
  updatedAt: string;
}

/**
 * The standard catalog every customer designs against.
 *
 * It carries no prices at all. The price of a design depends on what the whole
 * market of factories charges, which the customer must never see, so only the
 * server can work it out — see `apiClient.quoteCabin`.
 */
export type CabinPricingBasis =
  | 'FLAT'
  | 'PER_SQM_WALL'
  | 'PER_SQM_CEILING'
  | 'PER_SQM_FLOOR'
  | 'PER_DOOR'
  | 'PER_CBM';

export interface CabinOption {
  id: string;
  groupId: string;
  code: string;
  name: string;
  nameAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  image?: string | null;
  specs?: Record<string, unknown> | null;
  sortOrder: number;
}

export interface CabinOptionGroup {
  id: string;
  code: string;
  name: string;
  nameAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  pricingBasis: CabinPricingBasis;
  selectionMode: 'SINGLE' | 'MULTI';
  isRequired: boolean;
  sortOrder: number;
  options: CabinOption[];
  /** What this group's selection renders in the studio's 3D/plan views. */
  renderSlot?: CabinRenderSlot;
}

export interface CabinCatalog {
  groups: CabinOptionGroup[];
}

/** A preset the customer can start from instead of an empty configurator. */
export interface CabinModel {
  id: string;
  code: string;
  name: string;
  nameAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  heroImage?: string | null;
  images?: string[] | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  defaultDoorPlacements: Array<Omit<DoorPlacement, 'id'>>;
  capacityKg?: number | null;
  personCount?: number | null;
  modelOptions?: Array<{ optionId: string; option?: CabinOption }>;
  elevatorType?: ElevatorType;
  styleCode?: string;
  isFeatured?: boolean;
  ratedLoadKg?: number | null;
}

/** Body sent to quote / create-design. */
export interface CabinDesignInput {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: Array<Omit<DoorPlacement, 'id'> & { id?: string }>;
  copPlacement?: CopPlacement;
  /** null = Montra's recommended placement (clears a saved one). */
  layout?: CabinLayout | null;
  optionIds: string[];
  modelId?: string;
  elevatorType?: ElevatorType;
  ratedLoadKg?: number | null;
  name?: string;
}

/** One charge on the customer's bill. Amounts include the platform's margin. */
export interface CabinQuoteLine {
  optionId: string;
  groupCode: string;
  groupName: string;
  groupNameAr?: string | null;
  optionName: string;
  optionNameAr?: string | null;
  amount: number;
}

/**
 * What the customer pays. Manufacturer-blind by construction: the server strips
 * every trace of which factories were considered before this leaves the API.
 */
export interface CabinQuote {
  currency: string;
  total: number;
  baseAmount: number;
  lines: CabinQuoteLine[];
  estimatedLeadTimeDays: number;
  dimensions: Dimensions;
  doorCount: number;
}

export interface CabinDesign {
  id: string;
  modelId?: string | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: DoorPlacement[];
  copPlacement?: CopPlacement | null;
  layout?: CabinLayout | null;
  selections?: Array<{ groupId: string; optionId: string; option?: CabinOption }>;
  estimatedPrice: number;
  currency: string;
  status: 'DRAFT' | 'SUBMITTED';
  model?: CabinModel | null;
  name?: string | null;
  elevatorType?: ElevatorType;
  ratedLoadKg?: number | null;
  shareToken?: string | null;
  updatedAt?: string;
}

/**
 * Deposit-escrow lifecycle. Customer pays a deposit to the PLATFORM (held in
 * escrow), an admin confirms the receipt, and the platform settles with the
 * manufacturer after delivery.
 */
export type CabinDepositStatus =
  | 'NOT_REQUIRED'
  | 'PENDING'
  | 'RECEIPT_SUBMITTED'
  | 'CONFIRMED'
  | 'SETTLED'
  | 'REFUNDED'
  | 'FORFEITED'
  | 'WAIVED';

/** Platform bank / InstaPay details the customer transfers the deposit to. */
export interface CabinPaymentDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instapay: string;
  instapayLink?: string;
}

export interface CabinOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  total: number;
  currency: string;
  configSnapshot: any;
  notes?: string | null;
  createdAt: string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  // No manufacturer identity and no manufacturerPrice/platformMarkup here:
  // the customer payload strips them (manufacturerPrice/platformMarkup are
  // internal cost fields; the fulfilling factory is never named to the
  // customer — see backend/src/common/supplier-privacy.ts).
  assignmentState?: 'NOT_STARTED' | 'OFFERING' | 'ASSIGNED' | 'ESCALATED';
  // Deposit escrow
  depositStatus: CabinDepositStatus;
  depositPercent: number;
  depositAmount: number;
  /** Part of the deposit paid from the wallet (rest by transfer). */
  walletPaidAmount?: number | string;
  customerConfirmedAt?: string | null;
  disputeOpenedAt?: string | null;
  depositReceiptUrl?: string | null;
  depositReference?: string | null;
  depositSettledAt?: string | null;
  /** Total − deposit: paid in cash to the factory on delivery (never through Montra). */
  remainingAmount?: number | null;
  /** The customer may still cancel (no factory accepted it, no receipt under review). */
  canCancel?: boolean;
  /** When the order is cancelled if the deposit never arrives (null: not waiting). */
  paymentDueAt?: string | null;
  /** SHIPPED: the factory's note (carrier, driver phone…) and expected arrival. */
  shippingNote?: string | null;
  shippingEta?: string | null;
  cancellationReason?: string | null;
}
