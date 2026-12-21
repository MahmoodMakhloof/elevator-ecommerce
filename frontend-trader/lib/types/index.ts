// User types
export type UserRole = "ADMIN" | "TRADER" | "CUSTOMER" | "CABIN_MANUFACTURER";

export interface User {
  id: string;
  email: string;
  name: string;
  /** E.164 mobile verified by a WhatsApp code: the sign-in number for the mobile app. */
  loginPhone?: string | null;
  phone?: string;
  /** The business's country (ISO 3166-1 alpha-2): its currency is the portal's. */
  countryCode?: string | null;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
  isActive?: boolean;
  /** Set while a Montra admin works as this account (docs/ACT_AS.md): shows the ActingBar. */
  actingAdmin?: { name: string; until: string | null };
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
  /** Door leaf height; null on orders placed before it was drawn. */
  heightMm?: number | null;
  /** CENTER | SIDE_2 | SIDE_3 | VERTICAL_BIPARTING | SWING; null when unknown. */
  opening?: string | null;
}

export interface CabinDesignLine {
  groupCode: string | null;
  groupName: string | null;
  groupNameAr: string | null;
  optionName: string | null;
  optionNameAr: string | null;
}

/** A catalog option resolved by the backend; name is null if it was since deleted. */
export interface CabinOptionRef {
  id: string;
  name: string | null;
  nameAr: string | null;
}

export type CabinWallId = "FRONT" | "BACK" | "LEFT" | "RIGHT";

export interface CabinWallTreatment {
  /** null = the design's main wall finish. Ignored when glass. */
  finish: CabinOptionRef | null;
  /** Two-tone wall: the lower band runs from the floor up to heightMm. */
  split: { heightMm: number; lowerFinish: CabinOptionRef | null } | null;
  /** Panoramic glass wall. */
  glass: boolean;
  /** v2: vertical panelisation; null = one sheet. Absent from older backends. */
  panels?: { count: number; widthMm: number | null; joint: string; jointFinish: CabinOptionRef | null } | null;
  /** v2: horizontal mid-rail / bumper (finish null = brushed steel). */
  rail?: { heightMm: number; sizeMm: number; finish: CabinOptionRef | null } | null;
}

/** v2: one feature panel as built. */
export interface CabinBuildFeaturePanel {
  wall: string;
  offsetMm: number;
  widthMm: number;
  /** null = from the skirting. */
  bottomMm: number | null;
  /** null = full height. */
  heightMm: number | null;
  led: boolean;
  ledEdges: { top: boolean; bottom: boolean; sides: boolean };
  /** null = a contrast of the walls. */
  finish: CabinOptionRef | null;
}

export interface CabinBuildMirror {
  wall: string;
  offsetMm: number;
  widthMm: number;
  bottomMm: number;
  heightMm: number;
}

export type CabinLightTemperature = "WARM" | "NEUTRAL" | "COOL";
export type CabinCopButtons = "ROUND" | "SQUARE";
export type CabinCopDisplay = "DOT_MATRIX" | "LCD" | "TFT";

/**
 * The build spec: fixtures and finishes as frozen on the order, every option id
 * resolved. null on the design = Montra's recommended placement.
 */
export interface CabinBuildLayout {
  handrail: { walls: string[]; heightMm: number | null } | null;
  mirror: { wall: string; offsetMm: number; widthMm: number; bottomMm: number; heightMm: number } | null;
  featurePanel: {
    wall: string;
    offsetMm: number;
    widthMm: number;
    led: boolean;
    /** null = a contrast of the walls. */
    finish: CabinOptionRef | null;
  } | null;
  skirtingMm: number | null;
  /** null = the main wall finish. */
  skirtingFinish: CabinOptionRef | null;
  /** Inside face of the car door(s); null = the main wall finish. */
  doorFinish: CabinOptionRef | null;
  /** Only the walls the customer treated; a missing wall is the main wall finish. */
  walls: Partial<Record<CabinWallId, CabinWallTreatment>>;
  lighting: { temperature: CabinLightTemperature | string; brightness: number; cove: boolean } | null;
  cop: { buttons: CabinCopButtons | string; display: CabinCopDisplay | string; braille: boolean } | null;

  /* design control v2 — absent from older backends, null when not set */
  featurePanels?: CabinBuildFeaturePanel[];
  mirrors?: CabinBuildMirror[];
  mirrorStyle?: { shape: string; radiusMm: number; frame: string; tint: string } | null;
  handrailStyle?: { profile: string; diameterMm: number; finish: CabinOptionRef | null; ends: string; wrapCorners: boolean } | null;
  ceiling?: {
    lights: { layout: string; rows: number; cols: number; count: number; direction: string; spotDiameterMm: number } | null;
    frameFinish: CabinOptionRef | null;
    dropMm: number;
  } | null;
  floor?: { borderMm: number; borderFinish: CabinOptionRef | null; pattern: string; sillFinish: CabinOptionRef | null } | null;
  carDoor?: { style: string; vision: { widthMm: number; heightMm: number; bottomMm: number } | null; frameFinish: CabinOptionRef | null } | null;
  corners?: { profile: string; finish: CabinOptionRef | null } | null;
  /** The landing outside the car; wallFinish is a preview only (the building's scope). */
  landing?: {
    frame: string;
    frameFinish: CabinOptionRef | null;
    lop: { style: string; side: string; heightMm: number };
    indicator: string;
    wallFinish: CabinOptionRef | null;
  } | null;
}

export interface CabinOrderDesign {
  model: { name: string; nameAr: string | null } | null;
  /** PASSENGER | BED | FREIGHT | HOME — older orders read as PASSENGER. */
  elevatorType?: string;
  ratedLoadKg?: number | null;
  ratedPersons?: number | null;
  /** The customer's label for the design; only once the job is yours. */
  name?: string | null;
  dimensions: { widthMm: number; depthMm: number; heightMm: number };
  doorPlacements: CabinDoorPlacement[];
  doorCount: number;
  /** Where to cut the control panel opening; null on orders placed before it existed. */
  copPlacement?: CabinDoorPlacement | null;
  lines: CabinDesignLine[];
  /** Build spec; null = Montra's recommended placement. Absent from older backends. */
  layout?: CabinBuildLayout | null;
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
  depositStatus: DepositStatus;
  /** The customer paid the platform a deposit (no amount is ever sent). */
  customerPaidPlatform?: boolean;
  depositSettledAt: string | null;
  /** Cash the factory collects from the customer on delivery. */
  amountToCollectFromCustomer: number;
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
  specifications?: Record<string, unknown>;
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
  | "MOBILE_WALLET"
  | "CARD"
  | "MANUAL";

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

/**
 * The session travels only in the httpOnly cookie; the JSON body carries no
 * token, so nothing here can read or persist one.
 */
export interface AuthResponse {
  user: User;
  traderProfile?: TraderProfile;
  /** Business sign-in (audience=business): the businesses a team member may act for, most recent first. */
  memberships?: import("./business").MemberBusiness[];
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

// ---------------------------------------------------------------------------
// Supplier orders (backend SubOrder, trimmed trader view —
// backend/src/sub-orders/supplier-view.util.ts toTraderSubOrderView()).
// Suppliers never receive customer prices, totals or the platform margin.
// ---------------------------------------------------------------------------

export type SubOrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "ASSIGNED"
  | "ACCEPTED"
  | "SHIPPED"
  | "DELIVERED"
  | "DELIVERY_FAILED"
  | "RE_SCHEDULED"
  | "CASH_RECEIVED"
  | "REJECTED"
  | "CANCELLED";

/** Shipment size chosen when shipping (UpdateSubOrderStatusDto.shippingClass). */
export type ShippingClass = "SMALL" | "MEDIUM" | "LARGE" | "VERY_LARGE";

/** backend DeliveryFailureReason (report-delivery-failure.dto.ts). */
export type DeliveryFailureReason =
  | "CLIENT_NOT_AVAILABLE"
  | "CLIENT_REFUSED"
  | "PAYMENT_NOT_READY"
  | "SITE_NOT_READY"
  | "OTHER";

/** Stored JSON on SubOrder.deliveryFailureReason (legacy rows may be a plain string). */
export interface DeliveryFailureDetails {
  reason: DeliveryFailureReason | string;
  notes?: string | null;
  customerFault?: boolean;
  reportedAt?: string;
}

/** Money is a number or a Prisma Decimal string. */
export type MoneyValue = number | string;

export interface SupplierView {
  /** What the platform owes the supplier for this order (their own prices). */
  amountOwedToSupplier: number;
  /** Cash to collect from the customer at the door (0 = nothing to collect). */
  amountToCollectFromCustomer: number;
  /** The customer already paid the platform (all or part). Never an amount. */
  customerPaidPlatform: boolean;
  /** Shipping paid by the customer to the courier; the supplier's own money, included in amountToCollectFromCustomer. */
  deliveryFee: number;
}

export interface TraderSubOrderItem {
  id: string;
  orderItemId: string;
  orderItem: {
    id: string;
    itemId: string;
    quantity: number;
    /** The supplier's own unit price. */
    unitSupplierPrice: MoneyValue | null;
    /** Same value as unitSupplierPrice (legacy name). */
    internalSupplierPrice?: MoneyValue | null;
    /** You are paid the price locked at checkout («السعر المتفق عليه وقت الطلب»). */
    priceLocked?: boolean;
    item: {
      id: string;
      name: string;
      nameAr?: string | null;
      image?: string | null;
    } | null;
  };
}

export interface TraderSubOrder {
  id: string;
  orderId: string;
  traderId: string | null;
  status: SubOrderStatus;
  internalPrice: MoneyValue | null;
  shippingCost: MoneyValue | null;
  shippingClass: ShippingClass | null;
  deliveryFee?: number | string | null;
  deliveryFeeSetAt?: string | null;
  assignedAt: string | null;
  acceptedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  deliveryFailedAt: string | null;
  deliveryFailureReason: DeliveryFailureDetails | string | null;
  reScheduledAt: string | null;
  cancellationReason: string | null;
  /** Why this order came to you (supplier selection); null on older orders. */
  assignmentReason?: "PRICED" | "FALLBACK" | "MANUAL" | null;
  createdAt: string;
  updatedAt: string;
  order: {
    id: string;
    orderNumber: string;
    createdAt: string;
    status: string;
    paymentMethod: PaymentMethod | string | null;
    depositStatus: DepositStatus | null;
    notes: string | null;
    /** Checkout form JSON (fullName, phone, street, city, governorate, postalCode) or a string. */
    shippingAddress: Record<string, unknown> | string | null;
    user: { name: string; phone: string | null } | null;
  };
  subOrderItems: TraderSubOrderItem[];
  supplierView: SupplierView;
}
