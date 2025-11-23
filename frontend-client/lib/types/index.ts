// User types
export type UserRole = 'ADMIN' | 'TRADER' | 'CUSTOMER';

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
  createdAt?: string;
  updatedAt?: string;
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
  category?: Category;
  traderId: string;
  trader?: TraderProfile;
  images: ProductImage[];
  rating?: number;
  totalReviews?: number;
  isFeatured: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// Order types
export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type PaymentMethod = 'CASH_ON_DELIVERY' | 'CARD' | 'BANK_TRANSFER' | 'MOBILE_WALLET';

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
  productId: string;
  product?: Product;
  quantity: number;
  price: number;
  subtotal: number;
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
  shippingAddress: Address | string;
  billingAddress?: Address | string;
  notes?: string;
  items?: OrderItem[];
  orderItems?: OrderItem[];
  depositAmount?: number;
  depositPercentage?: number;
  createdAt?: string;
  updatedAt?: string;
}

// Review types
export interface Review {
  id: string;
  userId: string;
  user?: User;
  productId: string;
  product?: Product;
  rating: number;
  comment?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Favorite types
export interface Favorite {
  id: string;
  userId: string;
  productId: string;
  product?: Product;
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

export type ProjectStatus = 'DRAFT' | 'PENDING_QUOTES' | 'QUOTED' | 'ORDERED' | 'CANCELLED';

export type DoorType = 'SEMI_AUTOMATIC' | 'AUTOMATIC';
export type OriginPreference = 'EGYPT' | 'TURKEY' | 'CHINA' | 'EUROPE' | 'ITALY' | 'OTHER';
export type MachineType = 'GEARED' | 'GEARLESS';
export type ControlType = 'PLC' | 'MICROPROCESSOR';
export type CabinType = 'STAINLESS' | 'WOOD' | 'CUSTOM';

export type BOMCategory = 'DOOR' | 'MACHINE' | 'CONTROLLER' | 'RAIL' | 'CABLE' | 'ACCESSORY';
export type BOMUnit = 'PCS' | 'SET' | 'M' | 'KG';

export interface Project {
  id: string;
  installerId: string;
  name: string;
  description?: string;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  status: ProjectStatus;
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
  createdAt: string;
  updatedAt: string;
}

export interface BillOfMaterialItem {
  id: string;
  projectId: string;
  specId: string;
  category: BOMCategory;
  productRole: string;
  quantity: number;
  unit: BOMUnit;
  requiredAttributes?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierOfferItem {
  id: string;
  offerId: string;
  bomItemId: string;
  productId: string | null;
  matchedScore: number;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  product?: Product;
  bomItem?: BillOfMaterialItem;
}

export interface SupplierOffer {
  id: string;
  projectId: string;
  supplierId: string;
  totalPrice: number;
  currency: string;
  availabilityScore: number;
  coverageRatio: number;
  deliveryEstimateDays: number;
  rank: number;
  createdAt: string;
  supplier?: TraderProfile;
  items?: SupplierOfferItem[];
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

export interface AuthResponse {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  token: string;
  phone?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Filter types
export interface ProductFilters {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  traderId?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  isFeatured?: boolean;
  isActive?: boolean;
}
