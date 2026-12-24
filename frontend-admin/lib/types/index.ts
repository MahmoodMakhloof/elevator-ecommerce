// User types
export type UserRole = "ADMIN" | "TRADER" | "CUSTOMER" | "CABIN_MANUFACTURER" | "FINANCE";

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string;
  role: UserRole;
  isActive?: boolean;
  /** Gates the destructive screens. Granted only from the server shell. */
  isSuperAdmin?: boolean;
  /** Set when this admin has two-factor on (from /auth/me). */
  totpEnabledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TraderProfile {
  id: string;
  isFoundingTrader?: boolean;
  /** «تاجر خفيف» not yet claimed: WhatsApp-only, replies by signed link. */
  isLight?: boolean;
  /** How this trader answers requests: signed link, the app, or both (null = nothing yet). */
  replyChannel?: "LINK" | "APP" | "MIXED" | null;
  repliesViaLink?: number;
  userId: string;
  companyName: string;
  companySlug?: string;
  description?: string;
  descriptionAr?: string;
  commercialRecord?: string;
  taxId?: string;
  address?: string;
  city?: string;
  governorate?: string;
  phone?: string;
  slug: string;
  rating?: number;
  totalReviews?: number;
  isActive?: boolean;
  isVerified?: boolean;
  logo?: string;
  customCommissionRate?: number | null;
  creditLimit?: number | null;
  creditBlocked?: boolean;
  reliabilityScore?: number;
  totalRejections?: number;
  totalDeliveryFailures?: number;
  commissionBalance?: number;
  brandAuthorizations?: Array<{
    brand: string;
    docUrl?: string;
    verifiedAt?: string;
  }> | null;
  user?: User;
  supplierListings?: any[];
  _count?: {
    supplierListings?: number;
    reviews?: number;
  };
}

// Product types
export interface Category {
  id: string;
  name: string;
  nameAr?: string;
  slug: string;
  description?: string;
  descriptionAr?: string;
  image?: string | null;
  parentId?: string;
  parent?: Category;
  children?: Category[];
  createdAt: string;
  updatedAt: string;
}

/**
 * A product manufacturer. Not a cabin manufacturer — that is a trader account.
 */
export interface Brand {
  id: string;
  name: string;
  nameAr?: string | null;
  slug: string;
  logo?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  /** Spellings buyers search for (مونتنارى …). */
  aliases?: string[] | null;
  country?: string | null;
  faq?: { q: string; a: string }[] | null;
  isActive: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
  _count?: { items: number };
}

export interface ProductImage {
  id: string;
  url: string;
  productId: string;
  order: number;
}

export interface Product {
  id: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  price: number;
  stock: number;
  sku?: string;
  brand?: string;
  model?: string;
  categoryId: string;
  category: Category;
  traderId: string;
  trader: TraderProfile;
  images: ProductImage[];
  rating?: number;
  totalReviews?: number;
  isFeatured: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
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
  productId: string;
  product: Product;
  quantity: number;
  price: number;
  subtotal?: number; // Added for compatibility
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  user: User;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus?: string; // Added for compatibility
  shippingCost: number;
  tax: number;
  total: number;
  shippingAddress: Address;
  billingAddress?: Address;
  notes?: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

// Review types
export interface Review {
  id: string;
  userId: string;
  user: User;
  productId: string;
  product: Product;
  rating: number;
  comment?: string;
  createdAt: string;
  updatedAt: string;
}

// Favorite types
export interface Favorite {
  id: string;
  userId: string;
  productId: string;
  product: Product;
  createdAt: string;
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

// Banner types
export interface Banner {
  id: string;
  title: string;
  titleAr?: string;
  description?: string;
  descriptionAr?: string;
  eyebrow?: string | null;
  eyebrowAr?: string | null;
  /** Ordered service keys; null on banners saved before hero config existed. */
  services?: string[] | null;
  image: string;
  link?: string;
  isActive: boolean;
  order?: number;
  createdAt?: string;
  updatedAt?: string;
}

// BOM Pattern types
export type BOMCategory =
  | "DOOR" | "MACHINE" | "CONTROLLER" | "RAIL" | "CABLE" | "ACCESSORY"
  | "SAFETY" | "ELECTRICAL" | "CABIN_FIXTURES";

export type SpecOp = "eq" | "in" | "gte" | "lte";
export interface SpecCondition { key: string; op: SpecOp; value: string | number | string[]; unit?: string }
export interface BomAlternative {
  label?: string;
  when?: string;
  categoryId: string;
  brandIds?: string[];
  specs?: SpecCondition[];
  pinnedItemIds?: string[];
}
export interface BomCoverageReport {
  patternId: string;
  patternName: string;
  totals: { activeItems: number; covered: number; excluded: number; uncovered: number; coveredPct: number };
  uncovered: Array<{ categoryId: string; categoryName: string; items: Array<{ id: string; name: string }> }>;
  deadAlternatives: Array<{ lineId: string; lineLabel: string; index: number; label: string }>;
  unsuppliedLines: Array<{ lineId: string; lineLabel: string }>;
  exclusions: { categoryIds: string[]; itemIds: string[] };
}
export type BOMUnit = "PCS" | "SET" | "M" | "KG";

export interface BomPatternItem {
  id: string;
  patternId: string;
  bomCategory: BOMCategory;
  label?: string;
  productRole: string;
  quantityFormula: string;
  unit: BOMUnit;
  requiredAttributes?: Record<string, any>;
  itemSelectionRules?: Array<{
    when?: Record<string, any>;
    default?: boolean;
    useItemId: string;
  }> | null;
  attributesFormula?: Record<string, any>;
  categoryId?: string | null;
  sortOrder?: number;
  alternatives?: BomAlternative[] | null;
}

export interface BomPattern {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  priority: number;
  createdAt: string;
  updatedAt: string;
  items?: BomPatternItem[];
  coverageExclusions?: { categoryIds: string[]; itemIds: string[] } | null;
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

// Item types (Admin-only global items)
export interface Item {
  id: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  /** Search-result overrides; empty means the storefront derives them. */
  seoTitle?: string | null;
  seoDescription?: string | null;
  /** Manufacturer part number and OEM alternatives (Stage 3a part identity). */
  mpn?: string | null;
  oemPartNumbers?: string[] | null;
  categoryId: string;
  category: Category;
  /** Denormalised brand name kept from the catalog import. Superseded by brandRef. */
  brand?: string;
  brandId?: string | null;
  brandRef?: Brand | null;
  specifications?: Record<string, any>;
  images?: string[];
  /** Which of `images` was made in the picture studio; null: none yet. */
  studioImage?: string | null;
  slug?: string | null;
  minStock?: number;
  /** Hidden from the storefront when false. Existing orders are unaffected. */
  isActive: boolean;
  // Shipping dimensions and weight
  length?: number; // cm
  width?: number; // cm
  height?: number; // cm
  weight?: number; // kg
  createdAt: string;
  updatedAt: string;
}

/** GET /items/:id — one product with the suppliers who sell it, cheapest first. */
export interface ItemDetails extends Item {
  supplierListings: Array<{
    id: string;
    supplierPrice: string | number;
    stock: number;
    reservedStock: number;
    status: "ACTIVE" | "INACTIVE" | "PENDING_REVIEW";
    updatedAt: string;
    supplier: { id: string; companyName: string };
  }>;
}

/** Envelope returned by the paged admin endpoints. */
export interface Paged<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export type ItemSortField =
  | "name"
  | "nameAr"
  | "createdAt"
  | "updatedAt"
  | "category";

/**
 * Filter for the admin product table. Doubles as the `filter` payload of a bulk
 * operation, which is what lets "select all N matching" act on the whole result
 * set without sending N ids.
 */
export interface ItemSearchParams {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  isActive?: boolean;
  /** Only products still attached directly to a main category. */
  orphanCategory?: boolean;
  /** A brand id, or the literal "none" for products with no brand linked. */
  brandId?: string;
  /** studio: has a professional picture; plain: still needs one. */
  pictures?: "studio" | "plain";
  sortBy?: ItemSortField;
  sortDir?: "asc" | "desc";
}

export type BulkItemAction = "enable" | "disable" | "delete" | "recategorize";

export interface BulkItemsResult {
  affected: number;
  skipped: Array<{ id: string; name: string; reason: string }>;
}

export interface ImportRowResult {
  /** The sheet the row came from. */
  sheet: string;
  /** 1-based spreadsheet row, matching what the admin sees in Excel. */
  row: number;
  action: "create" | "update" | "delete" | "error";
  itemId?: string;
  name?: string;
  error?: string;
}

export interface ImportReport {
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  deleted: number;
  errors: number;
  /** Not errors, but probably unintended — e.g. a renamed column that was ignored. */
  warnings: string[];
  rows: ImportRowResult[];
}

/** A node of GET /categories/tree — direct item counts, inactive included. */
export interface CategoryTreeNode extends Category {
  isActive: boolean;
  order: number;
  children: CategoryTreeNode[];
  _count: { items: number };
}

// Stock management types
export interface StockSummaryItem {
  itemId: string;
  itemName: string;
  itemNameAr?: string;
  categoryId: string;
  categoryName: string;
  brand?: string;
  images?: string[];
  minStock: number;
  totalStock: number;
  availableStock: number;
  averageSupplierPrice: number;
  traderCount: number;
  status: 'EMPTY' | 'LOW' | 'OK';
}

// Cabin order deposit / escrow types
export type DepositStatus =
  | "NOT_REQUIRED"
  | "PENDING"
  | "RECEIPT_SUBMITTED"
  | "CONFIRMED"
  | "SETTLED"
  | "REFUNDED"
  | "FORFEITED"
  | "WAIVED";

export type CabinOrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export interface DepositTransaction {
  id: string;
  type: string; // e.g. RECEIVED, SETTLEMENT, DUES_COLLECTED, REFUND, FORFEIT
  amount: number;
  duesCollected?: number | null;
  reference?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface CabinOrder {
  id: string;
  orderNumber: string;
  status: CabinOrderStatus | string;
  cancelledFromStatus?: CabinOrderStatus | string | null;
  /** SYSTEM = cancelled automatically because the deposit never arrived in time. */
  cancelledBy?: "MANUFACTURER" | "ADMIN" | "CUSTOMER" | "SYSTEM" | string | null;
  /** Cancelled before acceptance with a confirmed bank-transfer deposit: finance owes the transfer back; refund-deposit clears it. */
  financeRefundDueAt?: string | null;
  cancellationOutcome?: "REFUND" | "FORFEIT" | string | null;
  cancellationReason?: string | null;
  assignmentState?: string | null;
  manufacturerId?: string | null;
  currency: string;
  total?: number;
  manufacturerPrice?: number;
  platformMarkup?: number;
  commissionAmount?: number | null;
  user?: { id: string; name: string; email?: string; phone?: string } | null;
  manufacturer?: { id: string; companyName: string } | null;
  // Deposit / escrow
  depositStatus: DepositStatus | string;
  depositPercent?: number | null;
  depositAmount?: number | null;
  /** Part of the deposit paid from the customer wallet (the rest by bank transfer). */
  walletPaidAmount?: number | string | null;
  /** When the wallet part went back to the wallet (cancel / refund / waive). */
  walletRefundedAt?: string | null;
  walletRefundPending?: boolean;
  depositReceiptUrl?: string | null;
  depositReference?: string | null;
  depositConfirmedAt?: string | null;
  depositSettledAt?: string | null;
  depositTransactions?: DepositTransaction[];
  /** Customer reported a problem: escrow auto-release stops until an admin settles. */
  disputeOpenedAt?: string | null;
  disputeReason?: string | null;
  // Design
  configSnapshot?: any;
}

export interface DepositEscrowSummary {
  heldCount: number;
  heldTotal: number;
  receivedTotal: number;
  settledTotal: number;
  duesCollectedTotal: number;
  refundedTotal: number;
  forfeitedTotal: number;
}

// Blog types
export type BlogStatus = "DRAFT" | "PUBLISHED";

export interface BlogCategory {
  id: string;
  name: string;
  nameAr?: string | null;
  slug: string;
  order: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  titleAr?: string | null;
  excerpt?: string | null;
  excerptAr?: string | null;
  content: string;
  contentAr?: string | null;
  coverImage?: string | null;
  author?: string | null;
  metaTitle?: string | null;
  metaTitleAr?: string | null;
  metaDescription?: string | null;
  metaDescriptionAr?: string | null;
  categoryId?: string | null;
  category?: BlogCategory | null;
  isFeatured: boolean;
  status: BlogStatus;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BlogPostList {
  items: BlogPost[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export type BomLineStatus = "AVAILABLE" | "NEEDS_FOLLOW_UP" | "UNAVAILABLE";
export interface BomLineResolution {
  itemId: string | null;
  status: BomLineStatus;
  candidates: Array<{ id: string; name: string }>;
}
