/**
 * Supplier-side project types: customer projects that awarded a project order
 * to this supplier, and the project order itself.
 *
 * Backend: GET /traders/projects/my-projects(/:id)  (traders-projects.service)
 *          GET /trader/project-orders/:id           (project-orders.service)
 *
 * Money rule: suppliers only ever see their own prices. The project order's
 * marked-up `total`, `commissionAmount` and `commissionRate` may still arrive
 * from older backends — they are deliberately NOT typed here so no page can
 * render them.
 */

export type ProjectStatus = "DRAFT" | "PENDING_QUOTES" | "QUOTED" | "ORDERED" | "CANCELLED";

/** OrderStatus as used by ProjectOrder (no ASSIGNED / DELIVERY_FAILED edges). */
export type ProjectOrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export type DeliveryFailureCode =
  | "CUSTOMER_UNREACHABLE"
  | "CUSTOMER_REFUSED"
  | "WRONG_ADDRESS"
  | "DAMAGED_ITEMS"
  | "OTHER";

/** Stored as JSON on the order detail; flattened to a string in project lists. */
export type DeliveryFailureReason =
  | string
  | { reason?: string | null; notes?: string | null; reportedAt?: string | null }
  | null;

type Decimalish = number | string;

export interface ProjectCatalogItem {
  id: string;
  name?: string | null;
  nameAr?: string | null;
  code?: string | null;
  category?: { id?: string; name?: string | null; nameAr?: string | null } | null;
}

export interface ProjectBomItem {
  id: string;
  specId?: string | null;
  /** BOMCategory: DOOR | MACHINE | CONTROLLER | RAIL | CABLE | ACCESSORY */
  category?: string | null;
  productRole?: string | null;
  quantity: number;
  /** BOMUnit: PCS | SET | M | KG */
  unit?: string | null;
  itemId?: string | null;
  item?: ProjectCatalogItem | null;
}

export interface ProjectSpecification {
  id: string;
  elevatorIndex: number;
  capacityKg?: number | null;
  speedMps?: number | null;
  stops?: number | null;
  doorType?: string | null;
  doorOriginPreference?: string | null;
  machineType?: string | null;
  machineOriginPreference?: string | null;
  controlType?: string | null;
  cabinType?: string | null;
  notes?: string | null;
}

export interface ProjectOrderLine {
  id: string;
  itemId?: string | null;
  bomItemId?: string | null;
  quantity: number;
  /** Supplier unit price (legacy name). Prefer `supplierPrice`. */
  unitPrice?: Decimalish | null;
  /** Supplier line total (legacy name). Prefer `supplierSubtotal`. */
  totalPrice?: Decimalish | null;
  supplierPrice?: Decimalish | null;
  supplierSubtotal?: Decimalish | null;
  item?: ProjectCatalogItem | null;
}

/** The supplier's own order as embedded in a project payload. */
export interface TraderProjectOrderSummary {
  id: string;
  orderNumber: string;
  /** Supplier total of this supplier's own lines. */
  total: Decimalish;
  currency?: string | null;
  status: ProjectOrderStatus | string;
  paymentStatus?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  deliveryFailedAt?: string | null;
  deliveryFailureReason?: DeliveryFailureReason;
  cancellationReason?: string | null;
  itemsCount: number;
  items: ProjectOrderLine[];
  createdAt?: string | null;
  shippingAddress?: unknown;
}

export interface TraderProject {
  id: string;
  name: string;
  description?: string | null;
  status: ProjectStatus | string;
  buildingsCount?: number | null;
  floorsPerBuilding?: number | null;
  elevatorsCount?: number | null;
  bomConfirmedAt?: string | null;
  city?: string | null;
  bomItems: ProjectBomItem[];
  specifications?: ProjectSpecification[];
  order: TraderProjectOrderSummary | null;
  createdAt: string;
  updatedAt?: string;
}

export interface TraderProjectsPage {
  data: TraderProject[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  /** @deprecated alias of `data` */
  projects?: TraderProject[];
}

export interface ProjectOrderDetail {
  id: string;
  orderNumber: string;
  projectId: string;
  status: ProjectOrderStatus | string;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  currency?: string | null;
  notes?: string | null;
  shippingAddress?: unknown;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  deliveryFailedAt?: string | null;
  deliveryFailureReason?: DeliveryFailureReason;
  cancellationReason?: string | null;
  createdAt: string;
  updatedAt?: string;
  /** Supplier total (trimmed API). */
  supplierTotal?: Decimalish | null;
  supplierView?: {
    amountOwedToSupplier?: Decimalish | null;
    amountToCollectFromCustomer?: Decimalish | null;
  } | null;
  items: ProjectOrderLine[];
  user?: { id?: string; name?: string | null; email?: string | null; phone?: string | null } | null;
  project?: { id: string; name: string; description?: string | null } | null;
  deliveryNote?: { id: string; deliveryNoteNumber?: string | null; status?: string | null } | null;
}
