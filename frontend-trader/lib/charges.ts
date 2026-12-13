/** «فواتير مونترا» (GET /me/platform-charges): the payer's view of what they owe the platform for paid services. */
export interface ChargeView {
  id: string;
  kind: "USED_FEATURED" | "CONTRACT_COMMISSION" | string;
  description: string;
  amount: number;
  currency: string;
  status: "PENDING" | "RECEIPT_SUBMITTED" | "CONFIRMED" | "CANCELLED" | "VOID" | string;
  method: "WALLET" | "BANK_TRANSFER" | null;
  referenceCode: string;
  hasReceipt: boolean;
  rejectionReason: string | null;
  dueAt: string | null;
  overdue: boolean;
  subjectType: string;
  subjectId: string;
  confirmedAt: string | null;
  createdAt: string;
  canCancel: boolean;
}

export interface ChargesResponse {
  items: ChargeView[];
  total: number;
  page: number;
  pageSize: number;
  open: Array<{ currency: string; count: number; total: number }>;
  methods: { wallet: boolean; walletCurrency: string; bankTransfer: boolean };
  walletBalance: number;
  bankDetails: Record<string, unknown> | null;
}

export const WALLET_CURRENCY = "EGP";

/** A charge that still needs the payer to do something. */
export const isOpenCharge = (c: Pick<ChargeView, "status">) => c.status === "PENDING" || c.status === "RECEIPT_SUBMITTED";
