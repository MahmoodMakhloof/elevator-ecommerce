// User types
export type UserRole = "ADMIN" | "TRADER" | "CUSTOMER" | "CABIN_MANUFACTURER";

export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
  isActive?: boolean;
}

export interface TraderProfile {
  id: string;
  userId: string;
  user?: User;
  companyName: string;
  companyNameAr?: string;
  taxNumber?: string;
  commercialRegister?: string;
  address?: string;
  city?: string;
  governorate?: string;
  phone: string;
  whatsapp?: string;
  bankName?: string;
  bankAccountNumber?: string;
  isVerified: boolean;
  verifiedAt?: string;
  // Credit & reliability (commission system)
  creditLimit?: number | null;
  creditBlocked?: boolean;
  commissionBalance?: number;
  reliabilityScore?: number;
  totalRejections?: number;
  totalDeliveryFailures?: number;
  createdAt: string;
  updatedAt: string;
}

// Deposit escrow lifecycle. The deposit is paid to and held by the platform;
// only an admin confirms it. After delivery the platform settles it with the
// manufacturer (payout = deposit − platform dues). The manufacturer cannot
// confirm deposits — these statuses are read-only on the trader side.
export type DepositStatus =
  | "NOT_REQUIRED"
  | "PENDING"
  | "RECEIPT_SUBMITTED"
  | "CONFIRMED"
  | "SETTLED"
  | "REFUNDED"
  | "FORFEITED"
  | "WAIVED";

// ─────────────── Cabin factory (CABIN_MANUFACTURER) ───────────────
// Shapes mirror backend/src/cabin/cabin-manufacturer-view.ts and
// cabin-standard-catalog.service.ts. A factory never receives the platform
// margin, the commission or the customer total.

export interface CabinDoorPlacement {
  /** FRONT | BACK | LEFT | RIGHT */
  wall: string;
  offsetMm: number;
  widthMm: number;
}

export interface CabinDesignLine {
  groupCode: string | null;
  groupName: string | null;
  groupNameAr: string | null;
  optionName: string | null;
  optionNameAr: string | null;
}

export interface CabinOrderDesign {
  model: { name: string; nameAr: string | null } | null;
  dimensions: { widthMm: number; depthMm: number; heightMm: number };
  doorPlacements: CabinDoorPlacement[];
  doorCount: number;
  lines: CabinDesignLine[];
  estimatedLeadTimeDays: number | null;
}

/** Who cancelled a cabin order (backend stores MANUFACTURER | ADMIN). */
export type CabinCancelledBy = "MANUFACTURER" | "ADMIN" | "CUSTOMER" | string;

/** OrderStatus as used by CabinOrder (includes PROCESSING, unlike marketplace orders). */
export type CabinOrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

/** A cabin order as the factory may see it (GET /cabin/manufacturer/orders[/:id]). */
export interface CabinOrder {
  id: string;
  orderNumber: string;
  status: CabinOrderStatus;
  paymentStatus: string;
  currency: string;
  createdAt: string;
  updatedAt: string;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancellationReason: string | null;
  cancelledBy: CabinCancelledBy | null;
  design: CabinOrderDesign;
  /** What this factory is owed for the job. */
  manufacturerPrice: number;
  /** Held by the platform, never by the factory. */
  depositAmount: number;
  depositStatus: DepositStatus;
  depositPercent: number;
  depositSettledAt: string | null;
  /** Cash the factory collects from the customer on delivery. */
  amountToCollectFromCustomer: number;
  /** What the platform transfers from the held deposit at settlement. */
  depositPayoutAmount: number;
  /** null until this factory accepts. */
  notes: string | null;
  customer: { name: string | null; phone: string | null } | null;
  /** Free-form JSON from checkout: a string or { name, phone, street, city, governorate, … }. */
  shippingAddress: string | Record<string, unknown> | null;
  deliveryArea: { city: string | null; governorate: string | null } | null;
}

export interface CabinOfferRef {
  offerId: string;
  offeredAt: string;
  respondBy: string | null;
}

/** GET /cabin/manufacturer/orders/:id — `offer` is set while it is only offered to you. */
export interface CabinOrderDetail extends CabinOrder {
  offer: CabinOfferRef | null;
}

/** GET /cabin/manufacturer/orders/offered */
export interface CabinOffer extends CabinOfferRef {
  yourPrice: number;
  order: CabinOrder;
}

export type CabinPricingBasis =
  | "FLAT"
  | "PER_SQM_WALL"
  | "PER_SQM_CEILING"
  | "PER_SQM_FLOOR"
  | "PER_DOOR"
  | "PER_CBM";

export interface CabinPriceBookOption {
  optionId: string;
  name: string;
  nameAr: string | null;
  image: string | null;
  price: number | null;
  isOffered: boolean;
  leadTimeDaysDelta: number;
}

export interface CabinPriceBookGroup {
  groupId: string;
  code: string;
  name: string;
  nameAr: string | null;
  pricingBasis: CabinPricingBasis;
  selectionMode?: string;
  isRequired: boolean;
  options: CabinPriceBookOption[];
  pricedCount: number;
  totalCount: number;
}

export interface CabinPriceBook {
  groups: CabinPriceBookGroup[];
}

/** PUT /cabin/manufacturer/price-book row. `price` must be > 0 when offered. */
export interface CabinOptionPriceInput {
  optionId: string;
  price: number;
  isOffered: boolean;
  leadTimeDaysDelta?: number;
}

/** Editable fields of the factory's pricing profile (PUT /cabin/manufacturer/pricing). */
export interface CabinPricingInput {
  basePrice?: number;
  pricePerCubicMeter?: number;
  pricePerExtraDoor?: number;
  minWidthMm?: number;
  maxWidthMm?: number;
  minDepthMm?: number;
  maxDepthMm?: number;
  minHeightMm?: number;
  maxHeightMm?: number;
  leadTimeDays?: number;
  maxOpenOrders?: number;
  isActive?: boolean;
}

export interface CabinPricingProfile extends Required<CabinPricingInput> {
  id: string;
  currency: string;
}

// Category types
export interface Category {
  id: string;
  name: string;
  nameAr?: string;
  description?: string;
  parentId?: string;
  parent?: Category;
  children?: Category[];
  createdAt: string;
  updatedAt: string;
}

// Item types
export interface Item {
  id: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  categoryId: string;
  category?: Category;
  brand?: string;
  brandAr?: string;
  specifications?: Record<string, any>;
  images?: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  finalPrice?: number;
  stockAvailability?: {
    totalStock: number;
    lowestLeadTime: number;
    isAvailable: boolean;
  };
}

// Order types
export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export type PaymentMethod =
  | "CASH_ON_DELIVERY"
  | "BANK_TRANSFER"
  | "MOBILE_WALLET";

export interface Address {
  street: string;
  city: string;
  governorate: string;
  zipCode?: string;
  phone: string;
  name: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  itemId: string;
  item: Item;
  quantity: number;
  price: number;
  subtotal: number;
}

export interface Order {
  id: string;
  userId: string;
  user: User;
  traderId?: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  shippingCost: number;
  total: number;
  shippingAddress: Address;
  billingAddress?: Address;
  notes?: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

// API Error type
export interface ApiError {
  message: string;
  statusCode: number;
  error?: string;
}

// Auth types
export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto {
  email: string;
  password: string;
  name: string;
  phone: string;
}

export interface RegisterTraderDto extends RegisterDto {
  companyName: string;
  companyNameAr?: string;
  taxNumber?: string;
  commercialRegister?: string;
  address?: string;
  city?: string;
  governorate?: string;
  whatsapp?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  traderProfile?: TraderProfile;
}

// Supplier Listing types
export interface SupplierListing {
  id: string;
  itemId: string;
  supplierId: string;
  supplierPrice: number;
  stock: number;
  leadTimeDays: number;
  status: "ACTIVE" | "INACTIVE" | "PENDING_REVIEW";
  createdAt: string;
  updatedAt: string;
  item: {
    id: string;
    name: string;
    nameAr?: string;
    description?: string;
    category: {
      id: string;
      name: string;
    };
    brand?: string;
    images?: string[];
  };
}

// Notifications (backend Notification model)
export type NotificationType =
  | "ORDER_CREATED"
  | "ORDER_STATUS_CHANGED"
  | "ORDER_CANCELLED"
  | "SUPPORT_TICKET_CREATED"
  | "SUPPORT_TICKET_UPDATED"
  | "PRODUCT_LOW_STOCK"
  | "PAYMENT_RECEIVED"
  | "SYSTEM_ALERT"
  | "RETURN_REQUESTED"
  | "RETURN_STATUS_UPDATED"
  | "ITEM_REQUEST_SUBMITTED"
  | "ITEM_REQUEST_REVIEWED"
  | "LISTING_PRICE_FLAGGED";

export interface AppNotification {
  id: string;
  type: NotificationType | string;
  title: string;
  message: string;
  /** In-portal path to the related resource (may be absent). */
  link?: string | null;
  read: boolean;
  readAt?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}
