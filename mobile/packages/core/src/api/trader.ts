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
  /**
   * Optional price for verified technicians/companies («سعر الفنيين»), same
   * basis as supplierPrice and lower than it; null = none
   * (backend pricing-engine/pro-pricing.ts).
   */
  proPrice?: Money | null;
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
  /** Optional, < supplierPrice. */
  proPrice?: number | null;
  stock: number;
  leadTimeDays: number;
  status?: 'ACTIVE' | 'INACTIVE';
}

export interface UpdateListingInput {
  supplierPrice?: number;
  /** null clears it; must stay below supplierPrice (400 otherwise). */
  proPrice?: number | null;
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
  depositHeldByPlatform: number;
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

// --------------------------------------------------------- projects (RFQ)
// Suppliers do not quote projects: the platform builds offers from live
// listings (POST /projects/:id/generate-offers is ADMIN-only) and the
// customer's acceptance creates a project order for each awarded supplier.

export type ProjectStatus = 'DRAFT' | 'PENDING_QUOTES' | 'QUOTED' | 'ORDERED' | 'CANCELLED';
export type ProjectOrderStatus = 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type ProjectFailureReason = 'CUSTOMER_UNREACHABLE' | 'CUSTOMER_REFUSED' | 'WRONG_ADDRESS' | 'DAMAGED_ITEMS' | 'OTHER';
export const PROJECT_FAILURE_REASONS: ProjectFailureReason[] = [
  'CUSTOMER_UNREACHABLE',
  'CUSTOMER_REFUSED',
  'WRONG_ADDRESS',
  'DAMAGED_ITEMS',
  'OTHER',
];

export interface ProjectCatalogItem {
  id: string;
  name?: string | null;
  nameAr?: string | null;
  code?: string | null;
  category?: { id?: string; name?: string | null; nameAr?: string | null } | null;
}

export interface ProjectOrderLine {
  id: string;
  itemId?: string | null;
  quantity: number;
  /** My unit price; older backends send unitPrice. */
  supplierPrice?: Money | null;
  supplierSubtotal?: Money | null;
  unitPrice?: Money | null;
  totalPrice?: Money | null;
  item?: ProjectCatalogItem | null;
}

export interface ProjectSpecification {
  id: string;
  elevatorIndex: number;
  capacityKg?: number | null;
  speedMps?: number | null;
  stops?: number | null;
  doorType?: string | null;
  machineType?: string | null;
  controlType?: string | null;
  cabinType?: string | null;
  notes?: string | null;
}

export interface TraderProjectOrderSummary {
  id: string;
  orderNumber: string;
  /** Total of my own lines at my prices. */
  total: Money;
  currency?: string | null;
  status: ProjectOrderStatus | string;
  shippedAt?: IsoDate | null;
  deliveredAt?: IsoDate | null;
  cancellationReason?: string | null;
  itemsCount: number;
  items: ProjectOrderLine[];
  createdAt?: IsoDate | null;
}

export interface TraderProject {
  id: string;
  name: string;
  description?: string | null;
  status: ProjectStatus | string;
  buildingsCount?: number | null;
  floorsPerBuilding?: number | null;
  elevatorsCount?: number | null;
  city?: string | null;
  specifications?: ProjectSpecification[];
  /** My awarded order in this project (null before award / after cancel). */
  order: TraderProjectOrderSummary | null;
  createdAt: IsoDate;
}

export interface TraderProjectsPage {
  data: TraderProject[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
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
  shippingAddress?: SupplierAddress | string | null;
  shippedAt?: IsoDate | null;
  deliveredAt?: IsoDate | null;
  deliveryFailedAt?: IsoDate | null;
  deliveryFailureReason?: DeliveryFailureDetails | string | null;
  cancellationReason?: string | null;
  createdAt: IsoDate;
  supplierTotal?: Money | null;
  supplierView?: { amountOwedToSupplier?: Money | null; amountToCollectFromCustomer?: Money | null } | null;
  items: ProjectOrderLine[];
  user?: { name?: string | null; phone?: string | null } | null;
  project?: { id: string; name: string; description?: string | null } | null;
}

/** Projects where I have a project order. `status` filters the PROJECT status. */
export async function myProjects(q: { status?: ProjectStatus; page?: number; limit?: number } = {}): Promise<TraderProjectsPage> {
  const body = await http.get<Partial<TraderProjectsPage> & { projects?: TraderProject[] }>('/traders/projects/my-projects', {
    status: q.status,
    page: q.page,
    limit: q.limit,
  });
  // Older backends answered { projects } instead of { data }.
  const data = body.data ?? body.projects ?? [];
  return {
    data,
    total: body.total ?? data.length,
    page: body.page ?? q.page ?? 1,
    limit: body.limit ?? q.limit ?? 20,
    totalPages: body.totalPages ?? 1,
  };
}

export function myProject(id: string): Promise<TraderProject> {
  return http.get(`/traders/projects/my-projects/${encodeURIComponent(id)}`);
}

export function getProjectOrder(id: string): Promise<ProjectOrderDetail> {
  return http.get(`/trader/project-orders/${encodeURIComponent(id)}`);
}

/** PENDING → CONFIRMED → SHIPPED → DELIVERED; CANCELLED from any non-terminal status. */
export function updateProjectOrderStatus(
  id: string,
  status: 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED',
  cancellationReason?: string,
): Promise<{ message: string }> {
  return http.patch(`/trader/project-orders/${encodeURIComponent(id)}/status`, {
    status,
    ...(status === 'CANCELLED' && cancellationReason ? { cancellationReason } : {}),
  });
}

/** SHIPPED only; cancels the order. `notes` required when reason is OTHER. */
export function reportProjectOrderDeliveryFailure(id: string, reason: ProjectFailureReason, notes?: string): Promise<unknown> {
  return http.post(`/trader/project-orders/${encodeURIComponent(id)}/delivery-failure`, { reason, ...(notes ? { notes } : {}) });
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

export function projectOrderInvoiceHtml(projectOrderId: string): Promise<{ html: string }> {
  return http.get(`/trader/project-orders/${encodeURIComponent(projectOrderId)}/invoice-html`);
}

/** 400 while the project order is not in a status that has a delivery note. */
export function projectOrderDeliveryNoteHtml(projectOrderId: string): Promise<{ html: string }> {
  return http.get(`/trader/project-orders/${encodeURIComponent(projectOrderId)}/delivery-note-html`);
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

export function allSections(signal?: AbortSignal): Promise<CoverageSection[]> {
  return http.get('/sections', { isActive: 'true' }, { signal });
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
