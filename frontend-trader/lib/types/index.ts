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

// Cabin order as seen by the manufacturer/trader dashboard.
export interface CabinOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  currency: string;
  total: number;
  manufacturerPrice?: number;
  commissionAmount?: number;
  // Deposit escrow (read-only for the manufacturer)
  depositStatus?: DepositStatus;
  depositAmount?: number;
  depositPercent?: number;
  depositSettledAt?: string | null;
  notes?: string;
  user?: Pick<User, "name" | "email" | "phone">;
  configSnapshot?: any;
  createdAt?: string;
  updatedAt?: string;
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
