/**
 * OWNER: agent "business-factory-shared".
 * Business-app calls that are not the trader's market/orders/products:
 *  - cabin factory (CABIN_MANUFACTURER): offers, cabin orders, price book, base pricing
 *    → backend/src/cabin/cabin-manufacturer.controller.ts, cabin-manufacturer-view.ts
 *  - account with the platform (both roles): position, statement, dues invoices
 *    → backend/src/commissions/trader-commission.controller.ts, settings/platform-payment-details.controller.ts
 *  - support tickets → backend/src/support/support.controller.ts
 *  - WhatsApp link of the business → backend/src/whatsapp/whatsapp-trader.controller.ts
 *
 * Exported from @montra/core as the `cabinApi` namespace.
 *
 * The old /traders/me/settlements routes are deprecated server-side (they
 * return an empty history); "settlements" in the app are the dues invoices and
 * the statement, exactly like the trader portal's «الحساب مع المنصة» page.
 */

import { getDataUri, http } from './http';
import type { IsoDate } from './types';

// ───────────────────────── cabin orders ─────────────────────────

export type CabinOrderStatus = 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'DELIVERY_FAILED';
export type CabinPaymentStatus = 'PENDING' | 'PENDING_CONFIRMATION' | 'PAID' | 'FAILED' | 'REFUNDED';
export type CabinDepositStatus =
  | 'NOT_REQUIRED'
  | 'PENDING'
  | 'RECEIPT_SUBMITTED'
  | 'CONFIRMED'
  | 'SETTLED'
  | 'REFUNDED'
  | 'FORFEITED'
  | 'WAIVED';
export type ElevatorType = 'PASSENGER' | 'BED' | 'FREIGHT' | 'HOME';
export type CabinWall = 'FRONT' | 'BACK' | 'LEFT' | 'RIGHT';

/** A catalog option named by the frozen layout. `name` is null if it was since deleted. */
export interface CabinOptionRef {
  id: string;
  name: string | null;
  nameAr: string | null;
}

export interface CabinDesignLine {
  groupCode: string | null;
  groupName: string | null;
  groupNameAr: string | null;
  optionName: string | null;
  optionNameAr: string | null;
}

export interface CabinDoorPlacement {
  wall: string;
  offsetMm: number;
  widthMm: number;
  heightMm: number | null;
  opening: string | null;
}

export interface CabinWallTreatment {
  finish: CabinOptionRef | null;
  split: { heightMm: number; lowerFinish: CabinOptionRef | null } | null;
  glass: boolean;
  panels: { count: number; widthMm: number | null; joint: string; jointFinish: CabinOptionRef | null } | null;
  rail: { heightMm: number; sizeMm: number; finish: CabinOptionRef | null } | null;
}

export interface CabinFeaturePanel {
  wall: string;
  offsetMm: number;
  widthMm: number;
  bottomMm: number | null;
  heightMm: number | null;
  led: boolean;
  ledEdges: { top: boolean; bottom: boolean; sides: boolean };
  finish: CabinOptionRef | null;
}

export interface CabinMirror {
  wall: string;
  offsetMm: number;
  widthMm: number;
  bottomMm: number;
  heightMm: number;
}

/** The build spec as frozen on the order (backend FactoryLayout). null = Montra's recommended placement. */
export interface CabinFactoryLayout {
  handrail: { walls: string[]; heightMm: number | null } | null;
  mirror: CabinMirror | null;
  featurePanel: { wall: string; offsetMm: number; widthMm: number; led: boolean; finish: CabinOptionRef | null } | null;
  skirtingMm: number | null;
  skirtingFinish: CabinOptionRef | null;
  doorFinish: CabinOptionRef | null;
  walls: Partial<Record<CabinWall, CabinWallTreatment>>;
  lighting: { temperature: string; brightness: number; cove: boolean } | null;
  cop: { buttons: string; display: string; braille: boolean } | null;
  featurePanels: CabinFeaturePanel[];
  mirrors: CabinMirror[];
  mirrorStyle: { shape: string; radiusMm: number; frame: string; tint: string } | null;
  handrailStyle: { profile: string; diameterMm: number; finish: CabinOptionRef | null; ends: string; wrapCorners: boolean } | null;
  ceiling: {
    lights: { layout: string; rows: number; cols: number; count: number; direction: string; spotDiameterMm: number } | null;
    frameFinish: CabinOptionRef | null;
    dropMm: number;
  } | null;
  floor: { borderMm: number; borderFinish: CabinOptionRef | null; pattern: string; sillFinish: CabinOptionRef | null } | null;
  carDoor: {
    style: string;
    vision: { widthMm: number; heightMm: number; bottomMm: number } | null;
    frameFinish: CabinOptionRef | null;
  } | null;
  corners: { profile: string; finish: CabinOptionRef | null } | null;
  landing: {
    frame: string;
    frameFinish: CabinOptionRef | null;
    lop: { style: string; side: string; heightMm: number };
    indicator: string;
    wallFinish: CabinOptionRef | null;
  } | null;
}

export interface CabinOrderDesign {
  model: { name: string; nameAr: string | null } | null;
  elevatorType: ElevatorType;
  ratedLoadKg: number | null;
  ratedPersons: number | null;
  /** Free text from the customer; hidden (null) until this factory accepts. */
  name: string | null;
  dimensions: { widthMm: number; depthMm: number; heightMm: number };
  doorPlacements: CabinDoorPlacement[];
  doorCount: number;
  copPlacement: { wall: string; offsetMm: number; widthMm: number } | null;
  lines: CabinDesignLine[];
  layout: CabinFactoryLayout | null;
  estimatedLeadTimeDays: number | null;
}

/**
 * Backend toManufacturerOrderView: what a factory may see. Never the platform
 * margin or the customer total. Customer identity, notes and address are null
 * until this factory has accepted the order.
 */
export interface CabinOrder {
  id: string;
  orderNumber: string;
  status: CabinOrderStatus;
  paymentStatus: CabinPaymentStatus;
  currency: string;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  shippedAt: IsoDate | null;
  /** SHIPPED: the note and expected arrival the factory gave the customer. */
  shippingNote?: string | null;
  shippingEta?: IsoDate | null;
  deliveredAt: IsoDate | null;
  cancellationReason: string | null;
  cancelledBy: 'MANUFACTURER' | 'ADMIN' | 'CUSTOMER' | string | null;
  design: CabinOrderDesign;
  /** What this factory is paid for the job. */
  manufacturerPrice: number;
  depositAmount: number;
  depositStatus: CabinDepositStatus;
  depositPercent: number;
  depositSettledAt: IsoDate | null;
  /** Cash the factory collects from the customer on delivery. */
  amountToCollectFromCustomer: number;
  /** Transferred from the held deposit at settlement. */
  depositPayoutAmount: number;
  /** Owed to the platform when its dues exceed the held deposit. */
  manufacturerOwesPlatform: number;
  notes: string | null;
  customer: { name: string | null; phone: string | null } | null;
  /** Address object (fullName, street, building, city, governorate, phone…) or a legacy string. */
  shippingAddress: CabinShippingAddress | string | null;
  deliveryArea: { city: string | null; governorate: string | null } | null;
}

export interface CabinShippingAddress {
  fullName?: string;
  name?: string;
  street?: string;
  address?: string;
  building?: string;
  floor?: string;
  apartment?: string;
  landmark?: string;
  area?: string;
  district?: string;
  city?: string;
  governorate?: string;
  postalCode?: string;
  zipCode?: string;
  notes?: string;
  phone?: string;
  [key: string]: unknown;
}

export interface CabinOfferInfo {
  offerId: string;
  offeredAt: IsoDate;
  /** After this the offer moves to the next factory. */
  respondBy: IsoDate | null;
}

/** GET /cabin/manufacturer/orders/:id — `offer` is set while the order is only offered to me. */
export interface CabinOrderDetail extends CabinOrder {
  offer: CabinOfferInfo | null;
}

/** GET /cabin/manufacturer/orders/offered */
export interface CabinOffer extends CabinOfferInfo {
  yourPrice: number;
  order: CabinOrder;
}

/** Orders I have accepted, newest first. The server filters by one status at most. */
export function listOrders(status?: CabinOrderStatus, signal?: AbortSignal): Promise<CabinOrder[]> {
  return http.get('/cabin/manufacturer/orders', status ? { status } : undefined, { signal });
}

export function listOffers(signal?: AbortSignal): Promise<CabinOffer[]> {
  return http.get('/cabin/manufacturer/orders/offered', undefined, { signal });
}

export function getOrder(id: string, signal?: AbortSignal): Promise<CabinOrderDetail> {
  return http.get(`/cabin/manufacturer/orders/${id}`, undefined, { signal });
}

/** Take an offered order; it lands in CONFIRMED and the customer is revealed. */
export function acceptOffer(id: string): Promise<CabinOrderDetail> {
  return http.patch(`/cabin/manufacturer/orders/${id}/accept`);
}

/** Decline; the order moves to the next factory. `reason` is shown to admins only. */
export function rejectOffer(id: string, reason: string): Promise<{ ok: true }> {
  return http.patch(`/cabin/manufacturer/orders/${id}/reject`, { reason });
}

/**
 * Allowed by the backend: PENDING→CONFIRMED|CANCELLED, CONFIRMED→PROCESSING|SHIPPED|CANCELLED,
 * PROCESSING→SHIPPED|CANCELLED, SHIPPED→DELIVERED|CANCELLED. CONFIRMED needs a confirmed deposit.
 * Returns the updated order without `offer`.
 */
export function updateOrderStatus(
  id: string,
  status: CabinOrderStatus,
  cancellationReason?: string,
  /** SHIPPED only (both optional): a note for the customer and the expected arrival (ISO date). */
  shipping: { shippingNote?: string; shippingEta?: string } = {},
): Promise<CabinOrder> {
  return http.patch(`/cabin/manufacturer/orders/${id}/status`, {
    status,
    ...(cancellationReason ? { cancellationReason } : {}),
    ...(status === 'SHIPPED' && shipping.shippingNote ? { shippingNote: shipping.shippingNote } : {}),
    ...(status === 'SHIPPED' && shipping.shippingEta ? { shippingEta: shipping.shippingEta } : {}),
  });
}

/** Mirror of the backend VALID_STATUS_TRANSITIONS (cabin-orders.service.ts). */
export const CABIN_STATUS_TRANSITIONS: Record<CabinOrderStatus, CabinOrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
  DELIVERY_FAILED: [],
};

// ───────────────────────── price book & base pricing ─────────────────────────

export type CabinPricingBasis = 'FLAT' | 'PER_SQM_WALL' | 'PER_SQM_CEILING' | 'PER_SQM_FLOOR' | 'PER_DOOR' | 'PER_CBM';

export interface PriceBookOption {
  optionId: string;
  name: string;
  nameAr: string | null;
  image: string | null;
  specs: Record<string, unknown> | null;
  /** null = never priced. */
  price: number | null;
  isOffered: boolean;
  leadTimeDaysDelta: number;
}

export interface PriceBookGroup {
  groupId: string;
  code: string;
  name: string;
  nameAr: string | null;
  pricingBasis: CabinPricingBasis;
  selectionMode: 'SINGLE' | 'MULTI';
  isRequired: boolean;
  options: PriceBookOption[];
  /** Offered options with a price above 0. */
  pricedCount: number;
  totalCount: number;
}

export interface PriceBook {
  groups: PriceBookGroup[];
}

export interface OptionPriceInput {
  optionId: string;
  /** Must be > 0 while offered (the server refuses an offered option at 0). */
  price: number;
  isOffered?: boolean;
  leadTimeDaysDelta?: number;
}

/**
 * The platform owns the catalog (options cannot be added by a factory: the old
 * per-factory materials/floors/door-styles writes answer 410 Gone). A factory
 * prices every option and switches the ones it builds on.
 */
export function getPriceBook(signal?: AbortSignal): Promise<PriceBook> {
  return http.get('/cabin/manufacturer/price-book', undefined, { signal });
}

export function savePrices(prices: OptionPriceInput[]): Promise<{ saved: number }> {
  return http.put('/cabin/manufacturer/price-book', { prices });
}

/** Prisma Decimal columns arrive as strings. */
export interface CabinPricingProfile {
  id: string;
  manufacturerId: string;
  currency: string;
  basePrice: string | number;
  pricePerCubicMeter: string | number;
  pricePerExtraDoor: string | number;
  minWidthMm: number;
  maxWidthMm: number;
  minDepthMm: number;
  maxDepthMm: number;
  minHeightMm: number;
  maxHeightMm: number;
  leadTimeDays: number;
  maxOpenOrders: number;
  /** false = not offered any new work. */
  isActive: boolean;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface CabinPricingInput {
  currency?: string;
  basePrice?: number;
  pricePerCubicMeter?: number;
  pricePerExtraDoor?: number;
  minWidthMm?: number;
  maxWidthMm?: number;
  minDepthMm?: number;
  maxDepthMm?: number;
  minHeightMm?: number;
  maxHeightMm?: number;
  leadTimeDays?: number;
  maxOpenOrders?: number;
  isActive?: boolean;
}

/** null (empty body) until the factory saves its base pricing once. */
export async function getPricing(signal?: AbortSignal): Promise<CabinPricingProfile | null> {
  const data = await http.get<CabinPricingProfile | null | ''>('/cabin/manufacturer/pricing', undefined, { signal });
  return data && typeof data === 'object' ? data : null;
}

export function savePricing(input: CabinPricingInput): Promise<CabinPricingProfile> {
  return http.put('/cabin/manufacturer/pricing', input);
}

// ───────────────────────── account with the platform (both roles) ─────────────────────────

export type NetDirection = 'YOU_OWE_PLATFORM' | 'PLATFORM_OWES_YOU' | 'SETTLED';
export type DuesInvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'OVERDUE' | 'CANCELLED';
export type DuesRecordStatus = 'ACCRUED' | 'INVOICED' | 'PAID' | 'WAIVED' | 'REVERSED';
export type StatementEntryType =
  | 'DUES_ADDED'
  | 'DUES_TAKEN_FROM_HELD'
  | 'DUES_REVERSED'
  | 'DUES_WAIVED'
  | 'INVOICE_PAID'
  | 'HELD_MONEY_CREDITED'
  | 'HELD_MONEY_REVERSED'
  | 'PAYOUT'
  | 'ADJUSTMENT';

/** Sign convention: + raises what the account owes the platform, − lowers it. */
export interface StatementEntry {
  id: string;
  type: StatementEntryType;
  amount: number;
  balanceAfter: number;
  reference: string | null;
  orderNumber: string | null;
  invoiceNumber: string | null;
  date: IsoDate;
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
  dueDate: IsoDate | null;
  status: DuesInvoiceStatus;
}

/** GET /trader/commissions/position. Amounts are in the platform currency (EGP today). */
export interface AccountPosition {
  youOwePlatform: number;
  platformOwesYou: number;
  net: number;
  netDirection: NetDirection;
  creditLimit: number | null;
  creditUsedPercent: number;
  creditBlocked: boolean;
  unpaidInvoices: UnpaidInvoice[];
  nextInvoiceEstimate: number;
  /** net === duesOutstanding − heldForYou */
  duesOutstanding: number;
  heldForYou: number;
  lastPayment: { amount: number; date: IsoDate } | null;
  recentEntries: StatementEntry[];
}

export interface InvoiceSummary {
  id: string;
  number: string;
  invoiceNumber: string;
  amount: number;
  status: DuesInvoiceStatus;
  periodStart: IsoDate | null;
  periodEnd: IsoDate | null;
  issuedAt: IsoDate | null;
  dueDate: IsoDate | null;
  paidAt: IsoDate | null;
  createdAt: IsoDate;
}

export interface InvoiceLine {
  orderNumber: string | null;
  amountOwedToSupplier: number;
  duesAmount: number;
  status: DuesRecordStatus;
  deliveredAt: IsoDate | null;
}

export interface InvoiceDetail extends InvoiceSummary {
  lines: InvoiceLine[];
}

export interface PlatformPaymentDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instapay: string;
  notes: string;
  isConfigured: boolean;
}

/**
 * Commission ledger, invoices and settlements: kept in the platform currency
 * and the API sends no currency field. Settlements and payments are
 * Egypt-only (docs/OPEN_MARKET.md "Open items"), so EGP is this domain's real
 * currency; anything that carries its own currency (a cabin pricing profile,
 * an order) must use that instead.
 */
export const PLATFORM_CURRENCY = 'EGP';

export function getPosition(signal?: AbortSignal): Promise<AccountPosition> {
  return http.get('/trader/commissions/position', undefined, { signal });
}

export function getStatement(page = 1, limit = 20, signal?: AbortSignal): Promise<Statement> {
  return http.get('/trader/commissions/statement', { page, limit }, { signal });
}

export function listInvoices(status?: DuesInvoiceStatus, signal?: AbortSignal): Promise<InvoiceSummary[]> {
  return http.get('/trader/commissions/invoices', status ? { status } : undefined, { signal });
}

export function getInvoice(id: string, signal?: AbortSignal): Promise<InvoiceDetail> {
  return http.get(`/trader/commissions/invoices/${id}`, undefined, { signal });
}

/** The invoice PDF (same endpoint as the portal's download) as a data URI for expo-print's share sheet. */
export function invoicePdfDataUri(id: string): Promise<string> {
  return getDataUri(`/trader/commissions/invoices/${encodeURIComponent(id)}/pdf`);
}

// ───────────────────────── «سدّد المستحقات» (docs/STORE.md "Trader dues") ─────────────────────────

export type DuesPaymentStatus = 'PENDING_REVIEW' | 'CONFIRMED' | 'REJECTED';
export type DuesPaymentMethod = 'BANK_TRANSFER' | 'HELD_BALANCE';

export interface DuesPayment {
  id: string;
  invoiceId: string;
  invoiceNumber?: string | null;
  method: DuesPaymentMethod;
  status: DuesPaymentStatus;
  amount: number;
  reference: string | null;
  hasReceipt: boolean;
  rejectionReason: string | null;
  createdAt: IsoDate;
  reviewedAt: IsoDate | null;
}

export interface DuesPayOptions {
  invoiceId: string;
  invoiceNumber: string;
  status: DuesInvoiceStatus;
  amount: number;
  payable: boolean;
  heldForYou: number;
  canPayFromHeld: boolean;
  pendingPayment: DuesPayment | null;
  lastRejection: { reason: string | null; at: IsoDate | null } | null;
}

export function duesPayOptions(invoiceId: string, signal?: AbortSignal): Promise<DuesPayOptions> {
  return http.get(`/trader/commissions/invoices/${encodeURIComponent(invoiceId)}/pay-options`, undefined, { signal });
}

/** Transfer receipt (URL from /upload/receipt) for one invoice; finance confirms it. */
export function payDuesByTransfer(invoiceId: string, input: { receiptUrl: string; reference?: string }): Promise<DuesPayment> {
  return http.post(`/trader/commissions/invoices/${encodeURIComponent(invoiceId)}/pay`, input);
}

/** Close one invoice against money the platform holds for this trader. */
export function payDuesFromHeld(invoiceId: string): Promise<DuesPayment> {
  return http.post(`/trader/commissions/invoices/${encodeURIComponent(invoiceId)}/pay-from-held`);
}

export function listDuesPayments(signal?: AbortSignal): Promise<DuesPayment[]> {
  return http.get('/trader/commissions/payments', undefined, { signal });
}

/** null until an admin fills the platform account in. */
export async function getPlatformPaymentDetails(signal?: AbortSignal): Promise<PlatformPaymentDetails | null> {
  const data = await http.get<PlatformPaymentDetails | null | ''>('/platform/payment-details', undefined, { signal });
  return data && typeof data === 'object' ? data : null;
}

// ───────────────────────── support tickets ─────────────────────────

export type SupportStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED';
/** Same codes as the trader portal stores in the free-text `category`. */
export const SUPPORT_CATEGORIES = ['orders', 'payments', 'listings', 'cabin', 'technical', 'other'] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];
export const SUPPORT_MESSAGE_MAX = 5000;
/** Most photos one support reply may carry (server-enforced). */
export const SUPPORT_REPLY_MAX_PHOTOS = 4;
export const SUPPORT_SUBJECT_MAX = 150;

export interface SupportTicket {
  id: string;
  userId: string;
  title: string;
  message: string;
  category?: string | null;
  status: SupportStatus;
  /** JSON string of image URLs, as stored by the API. Use parseAttachments(). */
  attachments?: string | null;
  /** What the ticket is about (set when opened from that record's page). */
  refType?: TicketRefType | null;
  refId?: string | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface SupportMessage {
  id: string;
  ticketId: string;
  authorUserId: string;
  authorRole: string;
  /** Admin replies arrive already renamed to the support team. */
  authorName: string | null;
  isMine: boolean;
  body: string;
  /** Up to 4 photo URLs sent with the reply (empty when none). */
  attachments?: string[];
  createdAt: IsoDate;
  ticketStatus: SupportStatus;
}

/** What a ticket is about (backend support/ticket-ref.ts); must be one of my own records. */
export type TicketRefType = 'ORDER' | 'PART_REQUEST' | 'JOB' | 'TENDER' | 'CABIN_ORDER';
export interface TicketRef {
  type: TicketRefType;
  id: string;
}

export interface CreateTicketInput {
  title: string;
  message: string;
  category?: SupportCategory;
  /** Optional: the record the ticket is about (400 SUPPORT_REF_INVALID when not mine). */
  ref?: TicketRef;
  /** Uploaded image URLs; sent as the JSON string the API stores. */
  attachments?: string[];
}

export function listTickets(signal?: AbortSignal): Promise<SupportTicket[]> {
  return http.get('/support/tickets', undefined, { signal });
}

export function getTicket(id: string, signal?: AbortSignal): Promise<SupportTicket> {
  return http.get(`/support/tickets/${id}`, undefined, { signal });
}

export function createTicket({ attachments, ...input }: CreateTicketInput): Promise<SupportTicket> {
  return http.post('/support/tickets', {
    ...input,
    ...(attachments && attachments.length ? { attachments: JSON.stringify(attachments) } : {}),
  });
}

/** Oldest first. */
export function listTicketMessages(id: string, signal?: AbortSignal): Promise<SupportMessage[]> {
  return http.get(`/support/tickets/${id}/messages`, undefined, { signal });
}

/**
 * Text and/or up to 4 photo URLs from /upload/image (text may be empty when
 * photos are attached). Refused by the API once the ticket is CLOSED.
 */
export function replyToTicket(id: string, body: string, attachments: string[] = []): Promise<SupportMessage> {
  return http.post(`/support/tickets/${id}/messages`, {
    body,
    ...(attachments.length ? { attachments } : {}),
  });
}

/** `attachments` is a JSON array string (or, on old rows, a single URL). */
export function parseAttachments(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    // not JSON: fall through
  }
  return /^https?:|^\//.test(raw) ? [raw] : [];
}

// ───────────────────────── WhatsApp link of the business ─────────────────────────

export interface WhatsAppLinkStatus {
  /** Channel switched on by the admin AND the Montra number is connected. */
  available: boolean;
  montraNumber: string | null;
  linked: boolean;
  phone: string | null;
  notify: boolean;
  linkedAt: IsoDate | null;
}

export interface WhatsAppLinkCode {
  /** Display form of the one-time code (valid 15 minutes). */
  code: string;
  expiresAt: IsoDate;
  /** wa.me link to the Montra number with the code message prefilled. */
  waLink: string;
}

export function getWhatsAppStatus(signal?: AbortSignal): Promise<WhatsAppLinkStatus> {
  return http.get('/trader/whatsapp', undefined, { signal });
}

/** 409 when WhatsApp is not available right now. */
export function createWhatsAppLinkCode(): Promise<WhatsAppLinkCode> {
  return http.post('/trader/whatsapp/link-code');
}

/** Turning on requires a linked chat (400 otherwise). */
export function setWhatsAppNotify(notify: boolean): Promise<WhatsAppLinkStatus> {
  return http.patch('/trader/whatsapp', { notify });
}

export function unlinkWhatsApp(): Promise<WhatsAppLinkStatus> {
  return http.delete('/trader/whatsapp');
}
