export interface CabinManufacturerRow {
  id: string;
  companyName: string;
  companySlug: string;
  description: string | null;
  commercialRecord: string | null;
  taxId: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  governorate: string | null;
  countryCode?: string | null;
  isFoundingFactory?: boolean;
  foundingFactorySince?: string | null;
  foundingFactoryUntil?: string | null;
  isActive: boolean;
  isVerified: boolean;
  hasPricing: boolean;
  publiclyVisible: boolean;
  visibilityBlockers: string[];
  counts: {
    materials: number;
    floorOptions: number;
    doorStyles: number;
    orders: number;
  };
  user: { id: string; name: string; email: string; phone: string | null };
  createdAt: string;
}

export interface CabinCatalogEntry {
  id: string;
  name: string;
  nameAr?: string | null;
  kind?: string;
  isActive: boolean;
}

export interface CabinManufacturerDetail extends CabinManufacturerRow {
  pricing: {
    currency: string;
    basePrice: string | number;
    pricePerCubicMeter: string | number;
    pricePerExtraDoor: string | number;
    leadTimeDays: number;
    isActive: boolean;
  } | null;
  catalog: {
    materials: CabinCatalogEntry[];
    floorOptions: CabinCatalogEntry[];
    doorStyles: CabinCatalogEntry[];
  };
  recentOrders: Array<{
    id: string;
    orderNumber?: string | null;
    status: string;
    totalPrice: string | number;
    createdAt: string;
  }>;
}

export interface CreateCabinManufacturerInput {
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
