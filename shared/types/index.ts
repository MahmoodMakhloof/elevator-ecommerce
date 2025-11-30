// User types
export type UserRole = "ADMIN" | "TRADER" | "CUSTOMER";

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface TraderProfile {
  id: string;
  userId: string;
  companyName: string;
  description?: string;
  descriptionAr?: string;
  commercialRecord?: string;
  taxId?: string;
  address?: string;
  city?: string;
  governorate?: string;
  slug: string;
  rating?: number;
  totalReviews?: number;
  user: User;
}

// Product types
export interface Category {
  id: string;
  name: string;
  nameAr?: string;
  slug: string;
  description?: string;
  descriptionAr?: string;
  parentId?: string;
  parent?: Category;
  children?: Category[];
  createdAt: string;
  updatedAt: string;
}

// Item types (replaces Product)
export type ListingStatus = "ACTIVE" | "INACTIVE" | "OUT_OF_STOCK";

export interface Item {
  id: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  categoryId: string;
  category: Category;
  brand?: string;
  specifications?: Record<string, any>; // JSON field for flexible specs
  images?: string[]; // Array of image URLs stored as JSON
  createdAt: string;
  updatedAt: string;
  supplierListings?: SupplierListing[];
  rating?: number;
  totalReviews?: number;
}

export interface SupplierListing {
  id: string;
  itemId: string;
  item?: Item;
  supplierId: string; // traderId
  supplier?: TraderProfile;
  minPrice: number;
  maxPrice: number;
  stock: number;
  leadTimeDays: number;
  reliabilityScore: number;
  returnRate: number;
  supplierScore: number;
  status: ListingStatus;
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
  traderId?: string; // Supplier/trader assigned to this order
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

// Review types
export interface Review {
  id: string;
  userId: string;
  user: User;
  itemId: string;
  item: Item;
  rating: number;
  comment?: string;
  createdAt: string;
  updatedAt: string;
}

// Favorite types
export interface Favorite {
  id: string;
  userId: string;
  itemId: string;
  item: Item;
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

export interface AuthResponse {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  token: string;
}

// Filter types
export interface ItemFilters {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  supplierId?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  brand?: string;
}
