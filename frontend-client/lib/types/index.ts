// User types
export type UserRole = "ADMIN" | "TRADER" | "CUSTOMER";

export interface User {
  id: string;
  /** Null for accounts created by WhatsApp-code sign-in. */
  email: string | null;
  name: string;
  phone?: string;
  /** E.164 mobile proven by a WhatsApp code. */
  loginPhone?: string | null;
  locale?: string;
  /** Last country this user posted a part request for. */
  countryCode?: string | null;
  /** Verified technician/company (set by an admin). */
  proType?: "TECHNICIAN" | "COMPANY" | null;
  proCompanyName?: string | null;
  /** PROVIDERS: set when an admin approved the pro verification (GET /auth/me). */
  proVerifiedAt?: string | null;
  /** PROVIDERS: the user's ServiceProviderProfile id (provider dashboard /provider). */
  serviceProviderId?: string | null;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
  isActive?: boolean;
}

export interface TraderProfile {
  id: string;
  userId: string;
  companyName: string;
  companySlug?: string;
  slug: string;
  description?: string;
  descriptionAr?: string;
  commercialRecord?: string;
  taxId?: string;
  address?: string;
  city?: string;
  governorate?: string;
  logo?: string;
  rating?: number;
  totalReviews?: number;
  isVerified?: boolean;
  user?: User;
}

// Product types
export interface Category {
  id: string;
  name: string;
  nameAr?: string;
  slug: string;
  description?: string;
  descriptionAr?: string;
  image?: string;
  parentId?: string;
  parent?: Category;
  children?: Category[];
  _count?: {
    items?: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

// Item types (new system with pricing engine)
export interface BrandRef {
  slug: string;
  name: string;
  nameAr?: string | null;
}

/** A manufacturer as the storefront sees it (GET /brands/public, /brands/slug/:slug). */
export interface Brand extends BrandRef {
  id: string;
  logo?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  aliases?: string[] | null;
  country?: string | null;
  faq?: { q: string; a: string }[] | null;
  productCount: number;
}

export interface Item {
  id: string;
  slug?: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  category: {
    id: string;
    name: string;
    nameAr?: string;
  };
  brand?: string;
  /** The manufacturer's brand page, when the product is linked to one. */
  brandRef?: BrandRef | null;
  /** Search-result overrides; empty means derive from the name. */
  seoTitle?: string | null;
  seoDescription?: string | null;
  specifications?: Record<string, any>;
  images?: string[];
  /**
   * True when the backend returned a generic, identity-stripped item because
   * the project is not yet awarded (disintermediation guard). Masked items
   * carry only id + category + a generic name — brand/specs are absent.
   */
  masked?: boolean;
  // Client-visible pricing (from pricing engine)
  finalPrice: number;
  /**
   * Verified pro discount (backend pricing-engine/pro-discount.ts): set for a
   * signed-in verified technician/company when Montra waives part of its
   * commission; finalPrice is then their price and regularPrice what everyone
   * else pays. Suppliers are not involved.
   */
  proDiscountType?: "TECHNICIAN" | "COMPANY";
  regularPrice?: number;
  stockAvailability: {
    totalStock: number;
    lowestLeadTime: number;
    isAvailable: boolean;
  };
}

/**
 * Live stock verdict for one cart line, from POST /client/items/availability.
 * `isEnough` is the checkout gate; `isAvailable` drives the per-line badge.
 */
export interface CartLineAvailability {
  itemId: string;
  name: string;
  nameAr?: string;
  requested: number;
  available: number;
  /** Current unit price the order will be charged at; null when unpriceable. */
  price: number | null;
  /** Verified pro price: set only when `price` is a pro price; then this is
   *  what everyone else pays (backend pricing-engine/pro-discount.ts). */
  regularPrice?: number;
  proDiscountType?: "TECHNICIAN" | "COMPANY";
  exists: boolean;
  isAvailable: boolean;
  isEnough: boolean;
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
  | "ONLINE"
  | "BANK_TRANSFER"
  | "MOBILE_WALLET";

export interface Address {
  fullName?: string;
  name?: string;
  street: string;
  city: string;
  governorate: string;
  zipCode?: string;
  postalCode?: string;
  phone: string;
  email?: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  itemId: string;
  item?: Item;
  quantity: number;
  price: number;
  subtotal: number;
}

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

export interface SubOrderItem {
  id: string;
  subOrderId: string;
  orderItemId: string;
  orderItem?: OrderItem;
}

export interface SubOrder {
  id: string;
  orderId: string;
  traderId?: string;
  status: SubOrderStatus;
  total: number;
  shippingCost: number;
  /** Set later by Montra, paid to the courier on delivery. Null until priced. */
  deliveryFee?: number | string | null;
  deliveryFeeSetAt?: string | null;
  /** Checkout estimate for this shipment (until the real fee is set). */
  deliveryFeeEstimate?: number | string | null;
  /** Shipping invoices only (the API filters to SHIPPING). */
  invoices?: Array<{
    id: string;
    invoiceNumber: string;
    status: string;
    total: number | string;
    paidAt: string | null;
  }>;
  sourceSectionId?: string;
  destinationSectionId?: string;
  assignedAt?: string;
  shippedAt?: string;
  deliveredAt?: string;
  createdAt?: string;
  updatedAt?: string;
  subOrderItems?: SubOrderItem[];
  // No `trader` here: the customer payload strips supplier identity
  // wholesale (stripSupplierIdentity), and `traderId` above is stripped
  // too — don't rely on either to tell whether a sub-order is assigned,
  // use `status` instead (PENDING/CONFIRMED = awaiting assignment).
}

// Loyalty (Montra Rewards) types
export type LoyaltyTier = "BRONZE" | "SILVER" | "GOLD";

export interface LoyaltyTierConfig {
  tier: LoyaltyTier;
  threshold: number;
  discountPercent: number;
}

export interface LoyaltyProfile {
  enabled: boolean;
  tier: LoyaltyTier;
  discountPercent: number;
  deliveredValueInWindow: number;
  windowDays: number;
  nextTier: LoyaltyTier | null;
  nextTierThreshold: number | null;
  amountToNextTier: number | null;
  progressToNextTier: number | null;
  monthlyCap: number;
  monthlyDiscountUsed: number;
  monthlyCapRemaining: number;
  tiers: LoyaltyTierConfig[];
}

// No online payment gateway: a bank-transfer order is held here until an
// admin verifies the customer's uploaded receipt. NOT_REQUIRED/CONFIRMED and
// terminal cabin-only states (SETTLED/REFUNDED/FORFEITED) never appear on a
// regular order's depositStatus, but the type stays permissive since it
// shares the backend's DepositStatus enum.
export type OrderDepositStatus =
  | "NOT_REQUIRED"
  | "PENDING"
  | "RECEIPT_SUBMITTED"
  | "CONFIRMED"
  | "WAIVED";

/** Platform bank / InstaPay details the customer transfers payment to. */
export interface OrderCompanyAccount {
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  instapay?: string;
  /** Validated InstaPay payment link ("" when not set). */
  instapayLink?: string;
  notes?: string;
}

/** GET /public/payment-options — the same rules checkout enforces. */
export interface PaymentOptions {
  depositEnabled: boolean;
  /** Fraction, e.g. 0.25. 0 when deposits are off. */
  depositPercent: number;
  bank: OrderCompanyAccount | null;
  /** Holds may be paid (fully or partly) from the wallet. */
  walletEnabled?: boolean;
  methods?: string[];
}

export interface Order {
  id: string;
  orderNumber?: string;
  userId: string;
  user?: User;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus?: string;
  shippingCost: number;
  total: number;
  loyaltyTier?: LoyaltyTier | null;
  loyaltyDiscount?: number;
  shippingAddress: Address | string;
  billingAddress?: Address | string;
  notes?: string;
  items?: OrderItem[];
  orderItems?: OrderItem[];
  subOrders?: SubOrder[];
  createdAt?: string;
  updatedAt?: string;
  // Bank-transfer payment hold (fake-order protection / full prepayment)
  depositStatus?: OrderDepositStatus;
  /** Part of the hold paid from the wallet (rest by transfer). */
  walletPaidAmount?: number | string;
  /** Delivery fee estimate shown at checkout (all shipments). */
  shippingEstimate?: number | string | null;
  depositAmount?: number;
  depositPercent?: number;
  paymentReceiptUrl?: string | null;
  paymentReceiptRef?: string | null;
  paymentReceiptAt?: string | null;
  paymentReceiptRejectedReason?: string | null;
  companyAccount?: OrderCompanyAccount | null;
}

// Review types
export interface Review {
  id: string;
  userId: string;
  user?: User;
  itemId: string;
  item?: Item;
  rating: number;
  comment?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Favorite types
export interface Favorite {
  id: string;
  userId: string;
  itemId: string;
  item?: Item;
  createdAt?: string;
}

// Banner types
export interface Banner {
  id: string;
  title: string;
  titleAr?: string;
  description?: string;
  descriptionAr?: string;
  image: string;
  link?: string;
  isActive: boolean;
  order?: number;
  createdAt?: string;
  updatedAt?: string;
}

// RFQ / Projects types

export type ProjectStatus =
  | "DRAFT"
  | "PENDING_QUOTES"
  | "QUOTED"
  | "ORDERED"
  | "CANCELLED";

export type DoorType = "SEMI_AUTOMATIC" | "AUTOMATIC";
export type OriginPreference =
  | "EGYPT"
  | "TURKEY"
  | "CHINA"
  | "EUROPE"
  | "ITALY"
  | "OTHER";
export type MachineType = "GEARED" | "GEARLESS";
export type ControlType = "PLC" | "MICROPROCESSOR";
export type CabinType = "STAINLESS" | "WOOD" | "CUSTOM";

export type BOMCategory =
  | "DOOR"
  | "MACHINE"
  | "CONTROLLER"
  | "RAIL"
  | "CABLE"
  | "ACCESSORY"
  | "SAFETY"
  | "ELECTRICAL"
  | "CABIN_FIXTURES";
export type BOMUnit = "PCS" | "SET" | "M" | "KG";

export interface Project {
  id: string;
  installerId: string;
  name: string;
  description?: string;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  status: ProjectStatus;
  bomConfirmedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSpecification {
  id: string;
  projectId: string;
  elevatorIndex: number;
  capacityKg: number;
  speedMps: number;
  stops: number;
  doorType: DoorType;
  doorOriginPreference?: OriginPreference;
  machineType: MachineType;
  machineOriginPreference?: OriginPreference;
  controlType: ControlType;
  features?: string[];
  cabinType?: CabinType;
  notes?: string;
  doorWidthCm?: number;
  floorHeightM?: number;
  pitDepthM?: number;
  overheadM?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BillOfMaterialItem {
  id: string;
  projectId: string;
  specId: string;
  itemId: string; // Now required - references actual Item
  category: BOMCategory; // Auto-populated from item
  productRole: string; // Auto-populated from item name
  quantity: number;
  unit: BOMUnit;
  requiredAttributes?: Record<string, any>;
  item?: Item; // Populated item details
  createdAt: string;
  updatedAt: string;
}

export interface OfferItemSupplier {
  id?: string;
  companyName?: string;
  city?: string | null;
  governorate?: string | null;
  isVerified?: boolean | null;
  rating?: number | null;
}

export interface SupplierOfferItem {
  id: string;
  offerId: string;
  bomItemId: string;
  /** null until the project is awarded (item identity masked pre-award) */
  itemId: string | null;
  /** Supplier fulfilling this line (set post-award on composite offers; null pre-award) */
  supplierId?: string | null;
  /** Anonymous per-offer supplier index, shown pre-award instead of identity */
  supplierNumber?: number | null;
  leadTimeDays?: number | null;
  matchedScore: number;
  quantity: number;
  /** undefined pre-award — per-line prices are hidden until an offer is accepted */
  unitPrice?: number;
  totalPrice?: number;
  item?: Item | null;
  bomItem?: BillOfMaterialItem;
  supplier?: OfferItemSupplier | null;
}

export interface SupplierOffer {
  id: string;
  projectId: string;
  /** null for COMPOSITE offers, and null pre-award on every offer (anonymized) */
  supplierId: string | null;
  type?: "SINGLE" | "COMPOSITE";
  supplierCount?: number;
  totalPrice: number;
  currency: string;
  availabilityScore: number;
  coverageRatio: number;
  deliveryEstimateDays: number;
  rank: number;
  createdAt: string;
  /** "A", "B", … — anonymous label shown pre-award in place of the supplier name */
  supplierAlias?: string | null;
  supplier?: TraderProfile | null;
  items?: SupplierOfferItem[];
}

export interface UnfulfillableBomItem {
  bomItemId: string;
  itemName: string | null;
  quantity: number;
}

export interface GenerateOffersResult {
  offers: SupplierOffer[];
  unfulfillableItems: UnfulfillableBomItem[];
}

export interface CreateProjectPayload {
  name: string;
  description?: string;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  spec: {
    capacityKg: number;
    speedMps: number;
    stops: number;
    doorType: DoorType;
    doorOriginPreference?: OriginPreference;
    machineType: MachineType;
    machineOriginPreference?: OriginPreference;
    controlType: ControlType;
    features?: string[];
    cabinType?: CabinType;
    notes?: string;
    doorWidthCm?: number;
    floorHeightM?: number;
    pitDepthM?: number;
    overheadM?: number;
  };
}

// API Response types
export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error: string;
}

// Auth types
export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto {
  name: string;
  email: string;
  password: string;
  phone: string;
}

export interface RegisterTraderDto {
  name: string;
  email: string;
  password: string;
  phone: string;
  companyName: string;
  description?: string;
  commercialRecord?: string;
  taxId?: string;
  address?: string;
  city?: string;
  governorate?: string;
}

/**
 * The session travels only in the httpOnly cookie; the JSON body carries no
 * token, so nothing here can read or persist one.
 */
export interface AuthResponse {
  user: User;
  traderProfile?: TraderProfile;
}

// Filter types
export interface ProductFilters {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  traderId?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  isFeatured?: boolean;
  isActive?: boolean;
}

// Support types
export type SupportStatus = "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";

export interface SupportTicket {
  id: string;
  userId: string;
  title: string;
  message: string;
  category?: string;
  status: SupportStatus;
  attachments?: string;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
  };
}
