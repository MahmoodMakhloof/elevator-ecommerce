import type { Dimensions, DoorPlacement, WallId } from './geometry';

export type { Dimensions, DoorPlacement, WallId };

export interface CabinManufacturer {
  id: string;
  companyName: string;
  companySlug: string;
  description?: string | null;
  descriptionAr?: string | null;
  logo?: string | null;
  coverImage?: string | null;
  city?: string | null;
  governorate?: string | null;
  rating?: number;
  isVerified?: boolean;
  cabinPricingProfile?: {
    currency: string;
    leadTimeDays: number;
    basePrice: number;
  } | null;
}

export interface CabinMaterial {
  id: string;
  kind: 'WALL' | 'CEILING';
  name: string;
  nameAr?: string | null;
  swatchImage?: string | null;
  priceModifier: number;
  pricePerSqM: number;
  sortOrder?: number;
}

export interface CabinFloorOption {
  id: string;
  isMarble: boolean;
  name: string;
  nameAr?: string | null;
  swatchImage?: string | null;
  priceModifier: number;
  pricePerSqM: number;
  sortOrder?: number;
}

export interface CabinDoorStyle {
  id: string;
  name: string;
  nameAr?: string | null;
  swatchImage?: string | null;
  priceModifier: number;
  sortOrder?: number;
}

export interface CabinPricingProfile {
  manufacturerId: string;
  currency: string;
  basePrice: number;
  pricePerCubicMeter: number;
  pricePerExtraDoor: number;
  minWidthMm: number;
  maxWidthMm: number;
  minDepthMm: number;
  maxDepthMm: number;
  minHeightMm: number;
  maxHeightMm: number;
  leadTimeDays: number;
}

export interface CabinCatalog {
  manufacturer: CabinManufacturer;
  wallMaterials: CabinMaterial[];
  ceilingMaterials: CabinMaterial[];
  floorOptions: CabinFloorOption[];
  doorStyles: CabinDoorStyle[];
  pricing: CabinPricingProfile | null;
}

/** Body sent to quote / create-design (selections optional while drafting). */
export interface CabinDesignInput {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  wallMaterialId?: string;
  ceilingMaterialId?: string;
  floorOptionId?: string;
  doorStyleId?: string;
  doorPlacements: Array<Omit<DoorPlacement, 'id'> & { id?: string }>;
}

export interface CabinQuote {
  manufacturerId: string;
  manufacturerPrice: number;
  platformMarkup: number;
  total: number;
  commissionRate: number;
  currency: string;
  breakdown: { base: number; wall: number; ceiling: number; floor: number; doors: number };
  selections: Record<string, { id: string; name: string; nameAr?: string | null; price: number; isMarble?: boolean }>;
  dimensions: Dimensions;
  doorCount: number;
}

export interface CabinDesign {
  id: string;
  manufacturerId: string;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  wallMaterialId?: string | null;
  ceilingMaterialId?: string | null;
  floorOptionId?: string | null;
  doorStyleId?: string | null;
  doorPlacements: DoorPlacement[];
  estimatedPrice: number;
  currency: string;
  status: 'DRAFT' | 'SUBMITTED';
  manufacturer?: { id: string; companyName: string; logo?: string | null };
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
}

export interface CabinOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  manufacturerPrice: number;
  platformMarkup: number;
  total: number;
  currency: string;
  configSnapshot: any;
  notes?: string | null;
  createdAt: string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  manufacturer?: { id: string; companyName: string; city?: string | null; governorate?: string | null; logo?: string | null };
  // Deposit escrow
  depositStatus: CabinDepositStatus;
  depositPercent: number;
  depositAmount: number;
  depositReceiptUrl?: string | null;
  depositReference?: string | null;
  depositSettledAt?: string | null;
}
