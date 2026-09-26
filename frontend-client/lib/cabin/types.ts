import type { CopPlacement, Dimensions, DoorPlacement, WallId } from './geometry';

export type { CopPlacement, Dimensions, DoorPlacement, WallId };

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
}

/** Body sent to quote / create-design. */
export interface CabinDesignInput {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: Array<Omit<DoorPlacement, 'id'> & { id?: string }>;
  copPlacement?: CopPlacement;
  optionIds: string[];
  modelId?: string;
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
  selections?: Array<{ groupId: string; optionId: string; option?: CabinOption }>;
  estimatedPrice: number;
  currency: string;
  status: 'DRAFT' | 'SUBMITTED';
  model?: CabinModel | null;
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
  depositReceiptUrl?: string | null;
  depositReference?: string | null;
  depositSettledAt?: string | null;
}
