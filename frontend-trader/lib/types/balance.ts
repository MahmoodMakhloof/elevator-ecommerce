/**
 * Where a supplier or cabin factory stands with the platform
 * (backend TraderLedgerService.getTraderPosition / getTraderStatement and
 * CommissionInvoiceService.toTraderInvoice*). No margin, rates or customer
 * prices are ever part of these payloads.
 *
 * Sign convention for `net`, entry `amount` and `balanceAfter`:
 * positive = the account owes the platform, negative = the platform owes it.
 */

export type NetDirection = "YOU_OWE_PLATFORM" | "PLATFORM_OWES_YOU" | "SETTLED";

export type CommissionInvoiceStatus = "DRAFT" | "ISSUED" | "PAID" | "OVERDUE" | "CANCELLED";

export type CommissionRecordStatus = "ACCRUED" | "INVOICED" | "PAID" | "WAIVED" | "REVERSED";

export type StatementEntryType =
  | "DUES_ADDED"
  /** Dues the platform took straight out of money it held for the account. */
  | "DUES_TAKEN_FROM_HELD"
  | "DUES_REVERSED"
  | "DUES_WAIVED"
  | "INVOICE_PAID"
  | "HELD_MONEY_CREDITED"
  | "HELD_MONEY_REVERSED"
  | "PAYOUT"
  | "ADJUSTMENT";

export interface StatementEntry {
  id: string;
  type: StatementEntryType;
  /** Signed: + raises what the account owes, − lowers it. */
  amount: number;
  balanceAfter: number;
  reference: string | null;
  orderNumber: string | null;
  invoiceNumber: string | null;
  date: string;
}

export interface Statement {
  entries: StatementEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface UnpaidInvoice {
  id: string;
  number: string;
  amount: number;
  dueDate: string;
  status: CommissionInvoiceStatus;
}

export interface TraderPosition {
  youOwePlatform: number;
  platformOwesYou: number;
  net: number;
  netDirection: NetDirection;
  /** null = no limit applies. */
  creditLimit: number | null;
  creditUsedPercent: number;
  creditBlocked: boolean;
  unpaidInvoices: UnpaidInvoice[];
  nextInvoiceEstimate: number;
  /**
   * Dues not settled yet, BEFORE held money nets them out: unpaid invoices plus
   * what the next invoice will bill.
   */
  duesOutstanding: number;
  /**
   * Money the platform is still holding for this account. The arithmetic on
   * screen always closes: `net === duesOutstanding − heldForYou`.
   */
  heldForYou: number;
  lastPayment: { amount: number; date: string } | null;
  recentEntries: StatementEntry[];
}

/**
 * Where to transfer money to the platform
 * (backend GET /platform/payment-details). `null` when no admin has filled the
 * account in yet; `isConfigured` is false while any field a transfer needs is
 * still blank, and the screen must keep its empty state in both cases.
 */
export interface PlatformPaymentDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instapay: string;
  notes: string;
  isConfigured: boolean;
}

export interface TraderInvoiceSummary {
  id: string;
  number: string;
  invoiceNumber: string;
  amount: number;
  status: CommissionInvoiceStatus;
  periodStart: string | null;
  periodEnd: string | null;
  issuedAt: string | null;
  dueDate: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface TraderInvoiceLine {
  orderNumber: string | null;
  amountOwedToSupplier: number;
  duesAmount: number;
  status: CommissionRecordStatus;
  deliveredAt: string | null;
}

export interface TraderInvoiceDetail extends TraderInvoiceSummary {
  lines: TraderInvoiceLine[];
}
