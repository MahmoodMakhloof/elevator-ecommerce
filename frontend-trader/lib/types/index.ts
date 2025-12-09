// Re-export types from shared
export * from "../../../shared/types";

// Explicitly re-export commonly used types to ensure they're available
export type {
  User,
  Order,
  OrderItem,
  Item,
  Category,
  TraderProfile,
  ApiError,
} from "../../../shared/types";

// Supplier Listing types
export interface SupplierListing {
  id: string;
  itemId: string;
  supplierId: string;
  minPrice: number;
  maxPrice: number;
  stock: number;
  leadTimeDays: number;
  status: "ACTIVE" | "INACTIVE";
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

// Item types (from client API)
export interface Item {
  id: string;
  name: string;
  nameAr?: string;
  description?: string;
  category: {
    id: string;
    name: string;
  };
  brand?: string;
  specifications?: Record<string, any>;
  images?: string[];
  finalPrice: number;
  stockAvailability: {
    totalStock: number;
    lowestLeadTime: number;
    isAvailable: boolean;
  };
}
