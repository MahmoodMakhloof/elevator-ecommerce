/**
 * OWNER: agent "business-trader".
 * Trader (spare-parts supplier) endpoints beyond the open market:
 * listings + catalog, sub-orders, project orders, returns and item requests.
 * Open-market trader calls already live in './market' (traderInbox, submitOffer…).
 *
 * Types mirror what the backend sends to a TRADER (the supplier views strip
 * customer prices and the platform margin server-side — never type those
 * fields here so no screen can render them):
 *  - supplier-listings/supplier-listings.controller.ts (+ dto/*)
 *  - sub-orders/sub-orders.controller.ts, supplier-view.util.ts (toTraderSubOrderView)
 *  - traders/traders-projects.controller.ts, projects/project-orders.controller.ts
 *  - returns/returns.controller.ts (toTraderView), item-requests/item-requests.controller.ts
 *  - categories/categories.controller.ts (public tree)
 *
 * Exported from @montra/core as the `traderApi` namespace.
 */

import type { DeliveryZone } from './geo';
import { http } from './http';
import type { IsoDate, Money, Paged } from './types';

// ------------------------------------------------------------- pagination

/**
 * GET /sub-orders/trader, /supplier/listings and /returns/trader accept optional
 * `page` & `limit` (max 100), `search` (every word must match; max 100 chars, 5 words)
 * and `status` (one value or a comma-separated list; listings also `lowStock=true`).
 * Only when `page` is sent do they answer `{ items, total, page, limit, counts }`,
 * where `counts` holds per-status totals plus `all` (listings also `lowStock`) for
 * the current search, ignoring the status filter — the screens' tab counts.
 * Otherwise (and on older backends) the plain array. Both shapes are accepted everywhere.
 */
export interface TraderPageQuery {
  page?: number;
  limit?: number;
}

export interface TraderListQuery extends TraderPageQuery {
  /** Server-side search; trimmed and capped at TRADER_SEARCH_MAX_LENGTH. */
  search?: string;
}

export const TRADER_PAGE_SIZE = 20;
export const TRADER_SEARCH_MAX_LENGTH = 100;

/** Per-status totals for the current search (`all` = every status). */
export type TraderListCounts = Record<string, number>;

/** A page with the server's tab counts; `counts` is null on a backend that sends none. */
export interface TraderPage<T> extends Paged<T> {
  counts: TraderListCounts | null;
}

type ListOrPage<T> = T[] | Partial<Paged<T> & { counts: unknown }> | null | undefined;

/** Normalises either answer shape to Paged<T> (an array means "everything, one page"). */
export function toPaged<T>(body: ListOrPage<T>, q: TraderPageQuery = {}): Paged<T> {
  if (Array.isArray(body)) {
    return { items: body, total: body.length, page: 1, limit: Math.max(body.length, q.limit ?? body.length) };
  }
  const items = Array.isArray(body?.items) ? body!.items! : [];
  return {
    items,
    total: typeof body?.total === 'number' ? body.total : items.length,
    page: typeof body?.page === 'number' ? body.page : q.page ?? 1,
    limit: typeof body?.limit === 'number' ? body.limit : q.limit ?? TRADER_PAGE_SIZE,
  };
}

/** Keeps only numeric counts; null when the answer has none (array / older backend). */
export function parseCounts(body: unknown): TraderListCounts | null {
  if (!body || Array.isArray(body) || typeof body !== 'object') return null;
  const raw = (body as { counts?: unknown }).counts;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: TraderListCounts = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

function toTraderPage<T>(body: ListOrPage<T>, q: TraderPageQuery): TraderPage<T> {
  return { ...toPaged(body, q), counts: parseCounts(body) };
}

/** Whole list from either shape (for screens that count and search locally). */
function toList<T>(body: ListOrPage<T>): T[] {
  return Array.isArray(body) ? body : Array.isArray(body?.items) ? body!.items! : [];
}

function pageParams(q: TraderPageQuery) {
  const page = Math.max(1, Math.floor(q.page ?? 1));
  return { page, limit: Math.min(100, Math.max(1, Math.floor(q.limit ?? TRADER_PAGE_SIZE))) };
}

/** Collapsed whitespace, capped length (the server answers 400 beyond it); undefined when blank. */
function searchParam(search?: string): string | undefined {
  const s = (search ?? '').trim().replace(/\s+/g, ' ').slice(0, TRADER_SEARCH_MAX_LENGTH).trim();
  return s || undefined;
}

/** One status or several as the comma-separated list the server accepts. */
function statusParam(status?: string | readonly string[]): string | undefined {
  if (!status) return undefined;
  const list = typeof status === 'string' ? [status] : status;
  return list.length ? list.join(',') : undefined;
}

/**
 * Store orders, listings and project orders: the parts store only runs in
 * store countries (backend geo_countries.storeEnabled — Egypt only today), so
 * EGP is the true currency of this domain, not a guess. Prefer the payload's
 * own currency whenever it has one: `currencyOf(order)`.
 */
export const STORE_CURRENCY = 'EGP';

/** The row's currency when the API sends one (Order.currency, project orders), else the store currency. */
export function currencyOf(row: { currency?: string | null } | null | undefined): string {
  return (row?.currency && /^[A-Z]{3}$/.test(row.currency) ? row.currency : null) ?? STORE_CURRENCY;
}

// ------------------------------------------------------------- categories

export interface CatalogCategory {
  id: string;
  name: string;
  nameAr: string | null;
  translations?: Record<string, string | null> | null;
  parentId: string | null;
  /** Only on parents from GET /categories. */
  children?: CatalogCategory[];
}

/** Active parent categories with their active children (public). */
export function categoryTree(): Promise<CatalogCategory[]> {
  return http.get('/categories', undefined, { auth: false });
}

// --------------------------------------------------------------- listings

export type ListingStatus = 'ACTIVE' | 'INACTIVE' | 'PENDING_REVIEW';
export type PriceGuardVerdict = 'OK' | 'WARN' | 'REVIEW';

export interface PriceGuardResult {
  verdict: PriceGuardVerdict;
  /** Signed % away from the market median; null without a reference. */
  deviationPct: number | null;
  basis: string;
  referencePrice: number | null;
}

/** Catalog item (admin-owned, shared by all suppliers). */
export interface CatalogItem {
  id: string;
  name: string;
  nameAr: string | null;
  translations?: Record<string, unknown> | null;
  brand: string | null;
  /** JSON array of image paths. */
  images: string[] | null;
  categoryId: string;
  category: CatalogCategory | null;
  isActive?: boolean;
}

export interface Listing {
  id: string;
  itemId: string;
  supplierId: string;
  /** Price the supplier sells to the platform (EGP, Decimal string). */
  supplierPrice: Money;
  stock: number;
  reservedStock: number;
  leadTimeDays: number;
  status: ListingStatus;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  item: CatalogItem;
  /** Only on create/update responses when the price was checked. */
  priceGuard?: PriceGuardResult;
}

export interface CreateListingInput {
  itemId: string;
  /** > 0 */
  supplierPrice: number;
  stock: number;
  leadTimeDays: number;
  status?: 'ACTIVE' | 'INACTIVE';
}

export interface UpdateListingInput {
  supplierPrice?: number;
  stock?: number;
  leadTimeDays?: number;
  /** Refused (400) while PENDING_REVIEW. */
  status?: 'ACTIVE' | 'INACTIVE';
  /** Stock the screen loaded: the API answers 409 if it moved meanwhile. */
  expectedStock?: number;
}

export interface ListingPriceHistoryEntry {
  id: string;
  source: string;
  oldPrice: Money | null;
  newPrice: Money;
  deviationPct: number | null;
  verdict: PriceGuardVerdict;
  createdAt: IsoDate;
}

/** All my listings, most recently updated first (whole list: the products tab searches locally). */
export async function listListings(): Promise<Listing[]> {
  return toList(await http.get<ListOrPage<Listing>>('/supplier/listings'));
}

/**
 * One page of my listings with the tab counts (`counts`: ACTIVE / INACTIVE /
 * PENDING_REVIEW, `all`, `lowStock`). Filters: `status` (one or several), `lowStock`, `search`
 * (item name, Arabic name, brand, category). An older backend's array becomes one page.
 */
export async function listListingsPage(
  q: TraderListQuery & { status?: ListingStatus | readonly ListingStatus[]; lowStock?: boolean } = {},
  signal?: AbortSignal,
): Promise<TraderPage<Listing>> {
  const params = pageParams(q);
  const query = { ...params, search: searchParam(q.search), status: statusParam(q.status), lowStock: q.lowStock ? 'true' : undefined };
  return toTraderPage(await http.get<ListOrPage<Listing>>('/supplier/listings', query, { signal }), params);
}

export function getListing(id: string): Promise<Listing> {
  return http.get(`/supplier/listings/${encodeURIComponent(id)}`);
}

/** A REVIEW verdict holds the new listing as PENDING_REVIEW until an admin checks the price. */
export function createListing(input: CreateListingInput): Promise<Listing> {
  return http.post('/supplier/listings', input);
}

export function updateListing(id: string, input: UpdateListingInput): Promise<Listing> {
  return http.patch(`/supplier/listings/${encodeURIComponent(id)}`, input);
}

/** 400 while the listing is in an active order. */
export function deleteListing(id: string): Promise<{ message: string }> {
  return http.delete(`/supplier/listings/${encodeURIComponent(id)}`);
}

/** Most rows GET /supplier/listings/available-items returns per call. */
export const AVAILABLE_ITEMS_LIMIT = 200;

/**
 * Active catalog items I have not listed yet (name order). `search` filters
 * server-side (name, Arabic name, brand…) and `limit` caps the answer (max 200),
 * so weak networks never download the whole catalog. An older backend ignores
 * both and returns everything (callers still filter locally).
 */
export function availableItems(q: { search?: string; limit?: number } = {}): Promise<CatalogItem[]> {
  const search = q.search?.trim() || undefined;
  const limit = Math.min(AVAILABLE_ITEMS_LIMIT, Math.max(1, Math.floor(q.limit ?? AVAILABLE_ITEMS_LIMIT)));
  return http.get('/supplier/listings/available-items', { search, limit });
}

/** What a pricing row shows of a catalog item. */
export type CatalogItemBrief = Pick<CatalogItem, 'id' | 'name' | 'nameAr' | 'brand'> & {
  category: { id: string; name: string; nameAr?: string | null } | null;
};

/**
 * Every active catalog item I have not listed yet, to choose from by category and price at
 * once. `compact` answers with names and category only, light enough for the whole catalog;
 * an older backend ignores it and sends the full rows.
 */
export function catalogToPrice(signal?: AbortSignal): Promise<CatalogItemBrief[]> {
  return http.get('/supplier/listings/available-items', { compact: 'true' }, { signal });
}

export function listingPriceHistory(id: string): Promise<ListingPriceHistoryEntry[]> {
  return http.get(`/supplier/listings/${encodeURIComponent(id)}/price-history`);
}

// ------------------------------------------------------------- sub-orders

export type SubOrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'DELIVERY_FAILED'
  | 'RE_SCHEDULED'
  | 'CASH_RECEIVED'
  | 'REJECTED'
  | 'CANCELLED';

export type ShippingClass = 'SMALL' | 'MEDIUM' | 'LARGE' | 'VERY_LARGE';
export const SHIPPING_CLASSES: ShippingClass[] = ['SMALL', 'MEDIUM', 'LARGE', 'VERY_LARGE'];

export type DeliveryFailureReason =
  | 'CLIENT_NOT_AVAILABLE'
  | 'CLIENT_REFUSED'
  | 'PAYMENT_NOT_READY'
  | 'SITE_NOT_READY'
  | 'OTHER';
export const DELIVERY_FAILURE_REASONS: DeliveryFailureReason[] = [
  'CLIENT_NOT_AVAILABLE',
  'CLIENT_REFUSED',
  'PAYMENT_NOT_READY',
  'SITE_NOT_READY',
  'OTHER',
];

export interface DeliveryFailureDetails {
  reason: string;
  notes?: string | null;
  customerFault?: boolean;
  reportedAt?: IsoDate;
}

/** Money a supplier may see on a sub-order (no customer prices, no margin). */
export interface SupplierView {
  amountOwedToSupplier: number;
  /** Cash to collect at the door, delivery fee included (0 = nothing). */
  amountToCollectFromCustomer: number;
  /** The customer already paid the platform (no amount is ever sent). */
  customerPaidPlatform: boolean;
  deliveryFee: number;
}

/** Allow-listed checkout address fields (common/supplier-address.util.ts), or a legacy string. */
export interface SupplierAddress {
  fullName?: string;
  name?: string;
  phone?: string;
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
}

export interface TraderSubOrderItem {
  id: string;
  orderItemId: string;
  orderItem: {
    id: string;
    itemId: string;
    quantity: number;
    /** My own unit price. */
    unitSupplierPrice: Money | null;
    /** Paid the price locked at checkout («السعر المتفق عليه وقت الطلب»). */
    priceLocked?: boolean;
    item: { id: string; name: string; nameAr: string | null; image: string | null } | null;
  };
}

export interface TraderSubOrder {
  id: string;
  orderId: string;
  traderId: string | null;
  status: SubOrderStatus;
  internalPrice: Money | null;
  shippingCost: Money | null;
  shippingClass: ShippingClass | null;
  deliveryFee: Money | null;
  deliveryFeeSetAt: IsoDate | null;
  assignedAt: IsoDate | null;
  acceptedAt: IsoDate | null;
  shippedAt: IsoDate | null;
  deliveredAt: IsoDate | null;
  deliveryFailedAt: IsoDate | null;
  /** JSON object or a legacy string. */
  deliveryFailureReason: DeliveryFailureDetails | string | null;
  reScheduledAt: IsoDate | null;
  cancellationReason: string | null;
  /** Why this order came to you (supplier selection); null on older orders. */
  assignmentReason?: 'PRICED' | 'FALLBACK' | 'MANUAL' | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  order: {
    id: string;
    orderNumber: string;
    createdAt: IsoDate;
    status: string;
    paymentMethod: string | null;
    depositStatus: string | null;
    notes: string | null;
    shippingAddress: SupplierAddress | string | null;
    /** The phone is shown so the driver can reach the customer. */
    user: { name: string; phone: string | null } | null;
  };
  subOrderItems: TraderSubOrderItem[];
  supplierView: SupplierView;
}

export interface ShippingQuotes {
  suggestedClass: ShippingClass;
  quotes: Array<{ shippingClass: ShippingClass; cost: number }>;
}

/** Everything assigned to me, optionally one status (whole list: the orders tab counts per status). */
export async function listSubOrders(status?: SubOrderStatus): Promise<TraderSubOrder[]> {
  return toList(await http.get<ListOrPage<TraderSubOrder>>('/sub-orders/trader', { status }));
}

/**
 * One page of my sub-orders with per-status `counts` (+ `all`). `status`: one or several
 * (a tab such as "to ship" spans ASSIGNED, ACCEPTED, RE_SCHEDULED); `search`: order number,
 * customer name/phone, item name.
 */
export async function listSubOrdersPage(
  q: TraderListQuery & { status?: SubOrderStatus | readonly SubOrderStatus[] } = {},
  signal?: AbortSignal,
): Promise<TraderPage<TraderSubOrder>> {
  const params = pageParams(q);
  const query = { ...params, search: searchParam(q.search), status: statusParam(q.status) };
  return toTraderPage(await http.get<ListOrPage<TraderSubOrder>>('/sub-orders/trader', query, { signal }), params);
}

export function getSubOrder(id: string): Promise<TraderSubOrder> {
  return http.get(`/sub-orders/${encodeURIComponent(id)}`);
}

/**
 * ASSIGNED/ACCEPTED/RE_SCHEDULED → SHIPPED (shippingClass required),
 * SHIPPED → DELIVERED. 409 when the status moved meanwhile.
 */
export function updateSubOrderStatus(
  id: string,
  status: 'SHIPPED' | 'DELIVERED',
  shippingClass?: ShippingClass,
): Promise<{ message: string }> {
  return http.patch(`/sub-orders/${encodeURIComponent(id)}/status`, { status, ...(shippingClass ? { shippingClass } : {}) });
}

export function shippingQuotes(id: string): Promise<ShippingQuotes> {
  return http.get(`/sub-orders/${encodeURIComponent(id)}/shipping-quotes`);
}

/** SHIPPED / DELIVERY_FAILED only: correct the shipment size (and fee). */
export function repickDeliveryFee(id: string, shippingClass: ShippingClass): Promise<unknown> {
  return http.patch(`/sub-orders/${encodeURIComponent(id)}/delivery-fee`, { shippingClass });
}

/** SHIPPED only. `notes` is required when reason is OTHER (max 1000). */
export function reportDeliveryFailure(id: string, reason: DeliveryFailureReason, notes?: string): Promise<unknown> {
  return http.post(`/sub-orders/${encodeURIComponent(id)}/delivery-failed`, { reason, ...(notes ? { notes } : {}) });
}

export interface CannotSourceResult {
  subOrderId: string;
  /** Re-sourced to the next eligible supplier. */
  reassigned: boolean;
  /** No other supplier: joins the admin needs-sourcing queue. */
  needsSourcing: boolean;
}

/** «تعذّر التوفير»: ASSIGNED only, reason required (≤ 500). 400 when not ASSIGNED, 403 when not mine. */
export function cannotSource(id: string, reason: string): Promise<CannotSourceResult> {
  return http.post(`/sub-orders/${encodeURIComponent(id)}/cannot-source`, { reason });
}

// ---------------------------------------------------------------- returns

export type ReturnStatus = 'REQUESTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';
export type ReturnType = 'REFUND_ONLY' | 'EXCHANGE';
/** Statuses a supplier may move a return to (returns.service TRADER transitions). */
export type TraderReturnAction = 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'PROCESSING';

export interface ReturnCatalogItem {
  id: string;
  name: string;
  nameAr?: string | null;
  images?: unknown;
}

export interface TraderReturnOrderItem {
  id: string;
  itemId: string;
  quantity: number;
  /** My unit price (null for lines older than price capture). */
  supplierPrice: Money | null;
  supplierSubtotal: Money | null;
  item?: ReturnCatalogItem | null;
}

export interface TraderReturnItem {
  id: string;
  orderItemId: string;
  /** Quantity being returned. */
  quantity: number;
  reason?: string | null;
  exchangeQuantity?: number | null;
  exchangeItem?: ReturnCatalogItem | null;
  orderItem?: TraderReturnOrderItem | null;
}

export interface TraderReturn {
  id: string;
  returnNumber: string;
  orderId: string;
  returnType: ReturnType;
  status: ReturnStatus;
  reason: string;
  isShippingError?: boolean;
  notes?: string | null;
  requestedAt: IsoDate;
  reviewedAt?: IsoDate | null;
  approvedAt?: IsoDate | null;
  completedAt?: IsoDate | null;
  refundedAt?: IsoDate | null;
  user?: { id: string; name?: string | null } | null;
  order?: { id: string; orderNumber: string; status: string; createdAt: IsoDate } | null;
  returnItems: TraderReturnItem[];
  subOrder?: { id: string; status: string } | null;
}

/** Whole list, optionally one status. */
export async function listReturns(status?: ReturnStatus): Promise<TraderReturn[]> {
  return toList(await http.get<ListOrPage<TraderReturn>>('/returns/trader', { status }));
}

/**
 * One page of returns on my items with per-status `counts` (+ `all`). `status`: one or
 * several (a bucket); `search`: return number, order number, customer name/phone, item name.
 */
export async function listReturnsPage(
  q: TraderListQuery & { status?: ReturnStatus | readonly ReturnStatus[] } = {},
  signal?: AbortSignal,
): Promise<TraderPage<TraderReturn>> {
  const params = pageParams(q);
  const query = { ...params, search: searchParam(q.search), status: statusParam(q.status) };
  return toTraderPage(await http.get<ListOrPage<TraderReturn>>('/returns/trader', query, { signal }), params);
}

export function getReturn(id: string): Promise<TraderReturn> {
  return http.get(`/returns/${encodeURIComponent(id)}`);
}

/** 403 for platform-only steps; 409 if the return moved meanwhile. */
export function updateReturnStatus(id: string, input: { status: TraderReturnAction; notes?: string }): Promise<TraderReturn> {
  return http.patch(`/returns/${encodeURIComponent(id)}/status`, input);
}

// ---------------------------------------------------------- item requests

export type ItemRequestStatus = 'PENDING' | 'APPROVED' | 'MERGED' | 'REJECTED' | 'CANCELLED';
/** The portal UI allows 5 photos (API cap 10). */
export const MAX_ITEM_REQUEST_IMAGES = 5;

export interface ItemRequest {
  id: string;
  name: string;
  nameAr: string | null;
  description: string | null;
  categoryId: string;
  categoryNote: string | null;
  brand: string | null;
  images: string[] | null;
  status: ItemRequestStatus;
  rejectionReason: string | null;
  resultingItemId: string | null;
  /** The price / stock I proposed (listing created on approval). */
  price?: number | string | null;
  stock?: number | null;
  createdAt: IsoDate;
  category: CatalogCategory | null;
  resultingItem: { id: string; name: string; nameAr: string | null } | null;
}

/** At least one of name / nameAr. */
export interface CreateItemRequestInput {
  name?: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  categoryId: string;
  categoryNote?: string;
  brand?: string;
  images?: string[];
  /** Optional supplier price (EGP, > 0); with `stock` the listing is created on approval. */
  price?: number;
  /** Optional pieces in stock (default 0 when only a price is given). */
  stock?: number;
}

export function myItemRequests(): Promise<ItemRequest[]> {
  return http.get('/item-requests/mine');
}

export function createItemRequest(input: CreateItemRequestInput): Promise<ItemRequest> {
  return http.post('/item-requests', input);
}

/** PENDING only. */
export function cancelItemRequest(id: string): Promise<ItemRequest> {
  return http.patch(`/item-requests/${encodeURIComponent(id)}/cancel`);
}

/** Up to 8 existing catalog items that look like `q` (duplicate check). */
// --------------------------------------------------------------- printing

/** Printable HTML documents (rendered by the backend; print with expo-print). */
export function subOrderDeliveryNoteHtml(subOrderId: string): Promise<{ html: string }> {
  return http.get(`/sub-orders/${encodeURIComponent(subOrderId)}/delivery-note/html`);
}

/** Order details sheet for preparing the shipment (no prices), printable before shipping (portal «طباعة تفاصيل الطلب»). */
export function subOrderDetailsHtml(subOrderId: string): Promise<{ html: string }> {
  return http.get(`/sub-orders/${encodeURIComponent(subOrderId)}/order-details-html`);
}

export function similarItems(q: string): Promise<CatalogItem[]> {
  return http.get('/item-requests/similar', { q });
}

// --------------------------------------------------------------- bulk pricing (quick edit)

/** One row of POST /supplier/listings/bulk (same rules as the web quick-edit grid and the Excel import). */
export interface QuickEditRow {
  itemId: string;
  /** null = "I don't sell it" (row skipped). */
  supplierPrice: number | null;
  stock: number | null;
}

/** Saved result (backend ImportResults). */
export interface QuickEditResult {
  created: number;
  updated: number;
  flagged: number;
  unchanged: number;
  skipped: number;
  excluded: number;
  errors: string[];
  /** The rows behind `errors` (an older backend leaves them out). */
  rowErrors?: Array<{ itemId: string; code: string; message: string }>;
}

/** Dry-run preview (backend ImportPreview): per-row price-guard verdicts + totals. */
export interface QuickEditPreview {
  dryRun: true;
  total: number;
  summary: { ok: number; warn: number; review: number; errors: number; unchanged: number; skipped: number; excluded: number };
}

/** Max rows per request (backend QUICK_EDIT_MAX_ROWS). */
export const QUICK_EDIT_MAX_ROWS = 1000;

export function previewQuickEdit(rows: QuickEditRow[]): Promise<QuickEditPreview> {
  return http.post('/supplier/listings/bulk?dryRun=true', { rows });
}

export function saveQuickEdit(rows: QuickEditRow[]): Promise<QuickEditResult> {
  return http.post('/supplier/listings/bulk', { rows });
}

// --------------------------------------------------------------- coverage areas (/traders/me/sections)

/** A governorate (legacy Section, Egypt today) the store ships parts orders from/to. */
export interface CoverageSection {
  id: string;
  name: string;
  nameAr?: string | null;
  isActive?: boolean;
  ordersEnabled?: boolean;
  country?: { code: string; name?: string; nameAr?: string | null } | null;
}

export interface TraderCoverage {
  id: string;
  sectionId: string;
  isActive: boolean;
  section: CoverageSection;
}

/** Every active governorate, from the geo API (one delivery zone per region; docs/GEOGRAPHY.md). */
export async function allSections(signal?: AbortSignal): Promise<CoverageSection[]> {
  const zones = await http.get<DeliveryZone[]>('/geo/delivery-zones', undefined, { signal });
  return zones.map((z) => ({
    id: z.id,
    name: z.name,
    nameAr: z.nameAr ?? null,
    isActive: z.isActive,
    ordersEnabled: z.ordersEnabled,
    country: z.countryCode ? { code: z.countryCode } : null,
  }));
}

export function myCoverage(signal?: AbortSignal): Promise<TraderCoverage[]> {
  return http.get('/traders/me/sections', undefined, { signal });
}

/** Replaces the coverage (all active). An empty list means "every governorate" (backend default). */
export function setMyCoverage(sectionIds: string[]): Promise<TraderCoverage[]> {
  return http.post('/traders/me/sections', { sectionIds });
}

/** Pause / resume one governorate without removing it. */
export function toggleMyCoverage(sectionId: string): Promise<TraderCoverage> {
  return http.patch(`/traders/me/sections/${encodeURIComponent(sectionId)}/toggle`);
}

// --------------------------------------------------------------- opening hours (docs/API_V2.md §4)

/** One open range; day 0 = Sunday … 6 = Saturday; `HH:MM` 24 h, `close` may be "24:00"; close ≤ open runs past midnight. */
export interface OpeningRange {
  day: number;
  open: string;
  close: string;
}

/** Up to 2 ranges per day; a day without a range is closed; `days: []` = no fixed hours (note only). */
export interface OpeningHours {
  days: OpeningRange[];
  note?: string | null;
}

/** GET /traders/me → `openingHours` (null = never set). Only this field is typed here. */
export async function getOpeningHours(signal?: AbortSignal): Promise<OpeningHours | null> {
  const me = await http.get<{ openingHours?: OpeningHours | null }>('/traders/me', undefined, { signal });
  return me?.openingHours ?? null;
}

/** PATCH /traders/me { openingHours } (null clears). 400 codes: OPENING_HOURS_* (see docs/API_V2.md §4). */
export function setOpeningHours(openingHours: OpeningHours | null): Promise<unknown> {
  return http.patch('/traders/me', { openingHours });
}

// --------------------------------------------------------------- company profile (GET/PATCH /traders/me)

/**
 * The /traders/me fields the «بيانات الشركة» form and the inbox banners read (portal
 * settings CompanyForm and Verification/CreditStatusBanner read the same).
 */
export interface CompanyProfile {
  id: string;
  companyName: string;
  description?: string | null;
  descriptionAr?: string | null;
  commercialRecord?: string | null;
  taxId?: string | null;
  address?: string | null;
  city?: string | null;
  governorate?: string | null;
  phone?: string | null;
  logo?: string | null;
  pickupSectionId?: string | null;
  isVerified?: boolean;
  creditBlocked?: boolean;
  /** What the account owes the platform (Decimal string). */
  commissionBalance?: Money | null;
  creditLimit?: Money | null;
  /** creditLimit after the global default; preferred when present. */
  effectiveCreditLimit?: Money | null;
  user?: { name?: string | null; email?: string | null; phone?: string | null } | null;
}

/** Fields the owner may change (UpdateTraderDto); `logo: null` clears the logo. */
export interface CompanyProfileInput {
  companyName?: string;
  phone?: string;
  description?: string;
  descriptionAr?: string;
  commercialRecord?: string;
  taxId?: string;
  address?: string;
  city?: string;
  governorate?: string;
  pickupSectionId?: string;
  logo?: string | null;
}

export function getCompanyProfile(signal?: AbortSignal): Promise<CompanyProfile> {
  return http.get('/traders/me', undefined, { signal });
}

/** PATCH /traders/me (TRADER / CABIN_MANUFACTURER = the business owner; members get 403). */
export function updateCompanyProfile(input: CompanyProfileInput): Promise<CompanyProfile> {
  return http.patch('/traders/me', input);
}
