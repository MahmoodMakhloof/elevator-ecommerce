/**
 * Return requests as the supplier sees them (backend ReturnsService.toTraderView):
 * only this supplier's lines, at the supplier's own prices. Customer prices,
 * margins, refund amounts and other suppliers' lines are stripped server-side.
 */

export type ReturnStatus =
  | "REQUESTED"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "PROCESSING"
  | "COMPLETED"
  | "CANCELLED";

export type ReturnType = "REFUND_ONLY" | "EXCHANGE";

/** Money is a number or a Prisma Decimal string. */
type Amount = number | string;

export interface ReturnCatalogItem {
  id: string;
  name: string;
  nameAr?: string | null;
  /** JSON array of image paths (or a string / null). */
  images?: unknown;
}

/** Order line with supplier prices only. */
export interface TraderReturnOrderItem {
  id: string;
  orderId?: string;
  itemId: string;
  quantity: number;
  /** The supplier's unit price (null when the line predates price capture). */
  supplierPrice: Amount | null;
  /** supplierPrice × the ORDERED quantity (not the returned quantity). */
  supplierSubtotal: Amount | null;
  item?: ReturnCatalogItem | null;
}

export interface TraderReturnItem {
  id: string;
  returnRequestId: string;
  orderItemId: string;
  /** Quantity being returned. */
  quantity: number;
  /** Customer's reason for this line. */
  reason?: string | null;
  exchangeItemId?: string | null;
  exchangeQuantity?: number | null;
  exchangeItem?: ReturnCatalogItem | null;
  orderItem?: TraderReturnOrderItem | null;
}

export interface TraderReturnSubOrder {
  id: string;
  orderId: string;
  traderId: string | null;
  status: string;
  assignedAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
}

export interface TraderReturnOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentMethod?: string | null;
  shippingAddress?: unknown;
  createdAt: string;
  user?: { id: string; name?: string | null; phone?: string | null } | null;
  orderItems: TraderReturnOrderItem[];
}

export interface TraderReturn {
  id: string;
  returnNumber: string;
  orderId: string;
  traderId: string;
  returnType: ReturnType;
  status: ReturnStatus;
  /** Customer's reason for the whole return. */
  reason: string;
  isShippingError?: boolean;
  /** Supplier notes (written with status changes). */
  notes?: string | null;
  requestedAt: string;
  reviewedAt?: string | null;
  approvedAt?: string | null;
  completedAt?: string | null;
  refundedAt?: string | null;
  returnGroupId?: string | null;
  user?: { id: string; name?: string | null } | null;
  order?: TraderReturnOrder | null;
  returnItems: TraderReturnItem[];
  subOrder?: TraderReturnSubOrder;
}

/** Statuses a supplier may move a return to. */
export type TraderReturnAction = "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "PROCESSING";
