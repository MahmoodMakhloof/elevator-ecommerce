export type ReturnKind = "REFUND_ONLY" | "EXCHANGE";

export type LineState = {
  quantity: number;
  /** Which replacement the customer picked for an exchange. Empty until chosen. */
  replacementMode?: "same" | "other";
  exchangeItemId?: string;
  exchangeItemName?: string;
};

export type CatalogItem = {
  id: string;
  name?: string | null;
  nameAr?: string | null;
};

/** The order-line fields the return form reads. */
export type ReturnOrderLine = {
  id: string;
  quantity: number;
  price: number;
  itemId?: string;
  item?: { id?: string; name?: string | null; nameAr?: string | null } | null;
};

/** The order fields the review block shows. */
export type ReturnOrderSummary = {
  id: string;
  orderNumber?: string | null;
  createdAt: string;
  total: number;
};
