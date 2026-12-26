/**
 * OWNER: agent "customer-store".
 * Catalog (categories, items, brands, search), live cart availability,
 * checkout (bank transfer only), orders, returns, wallet and loyalty for the
 * customer app. Exported from @montra/core as the `storeApi` namespace.
 *
 * Mirrors the backend (source of truth):
 *   backend/src/client-items  — /client/items (public, priced by the pricing engine)
 *   backend/src/categories    — /categories
 *   backend/src/brands        — /brands/public, /brands/slug/:slug
 *   backend/src/orders        — /orders (+ dto/create-order.dto.ts)
 *   backend/src/settings      — /public/payment-options
 *   backend/src/sections      — /sections?ordersEnabled=true (Egypt governorates)
 *   backend/src/users         — /users/addresses
 *   backend/src/returns       — /returns
 *   backend/src/wallet        — /wallet, /wallet/transactions, /wallet/topups
 *   backend/src/loyalty       — /client/loyalty/me
 *   backend/src/quote-requests— /quote-requests/to-market (cart with unpriced lines)
 *   backend/src/upload        — /upload/receipt (private receipt images)
 *
 * Notes that shape the client:
 * - There is NO server cart: the web keeps it in localStorage, the app keeps
 *   it on the device and asks /client/items/availability for live stock+price.
 * - Supplier listings are never exposed to customers: an item has one
 *   `finalPrice` (0 = unpriced → open market) and aggregated stock.
 * - New orders are BANK_TRANSFER only (cash on delivery closed), either the
 *   FULL total or a DEPOSIT when the admin enabled it. Wallet is not a
 *   checkout payment method; it receives refunds/cashback and bank top-ups.
 * - Every store amount is EGP today (Order.currency / CustomerWallet.currency
 *   default "EGP"); screens format with the currency the API returns.
 */

import type { DeliveryZone } from './geo';
import { http, upload, type UploadFile } from './http';
import type { IsoDate, Money } from './types';

/** The store currency when a payload carries none (backend default). */
export const STORE_CURRENCY = 'EGP';

// ─────────────────────────────────────────────────────────── catalog

export interface StoreCategory {
  id: string;
  name: string;
  nameAr?: string | null;
  slug: string;
  description?: string | null;
  descriptionAr?: string | null;
  translations?: Record<string, string | null> | null;
  image?: string | null;
  parentId?: string | null;
  order?: number;
  /** GET /categories/:id returns inactive children too; filter on this. */
  isActive?: boolean;
  parent?: StoreCategory | null;
  children?: StoreCategory[];
  /** Active items; rolled up across children on /categories and /categories/parents. */
  _count?: { items?: number };
}

export interface BrandRef {
  slug: string;
  name: string;
  nameAr?: string | null;
}

export interface StoreBrand extends BrandRef {
  id: string;
  logo?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  country?: string | null;
  faq?: Array<{ q: string; a: string }> | null;
  /** Visible products (public endpoints only). */
  productCount?: number;
}

export interface StockAvailability {
  totalStock: number;
  /** Days; 999 when nothing is listed. */
  lowestLeadTime: number;
  isAvailable: boolean;
}

/** backend ClientItemDto — supplier identity is never included. */
export interface StoreItem {
  id: string;
  slug?: string | null;
  name: string;
  nameAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  category: { id: string; name: string; nameAr?: string | null; /** The shelf it stands on. */ slug?: string };
  /** Free-text brand name from the import. */
  brand?: string | null;
  /** Linked brand page (active brands only). */
  brandRef?: BrandRef | null;
  specifications?: Record<string, unknown> | null;
  images?: string[];
  /** Customer unit price; 0 means "no price yet" (ask traders on the open market). */
  finalPrice: number;
  /**
   * Verified pro discount (backend pricing-engine/pro-discount.ts): set for a
   * signed-in verified technician/company when Montra waives part of its
   * commission; finalPrice is then their price and regularPrice what others
   * pay. Suppliers are not involved.
   */
  proDiscountType?: 'TECHNICIAN' | 'COMPANY';
  regularPrice?: number;
  stockAvailability: StockAvailability;
}

export type ItemSort = 'recommended' | 'newest';

export interface ItemsQuery {
  page?: number;
  /** Server caps at 50. */
  limit?: number;
  search?: string;
  /** Includes the category's descendants. */
  categoryId?: string;
  /** Choices of that shelf («italian,10-hp»): only the products that answer to every one (getShelf). */
  facet?: string;
  /** Brand slug. */
  brand?: string;
  featured?: boolean;
  inStock?: boolean;
  sort?: ItemSort;
}

export interface ItemsPage {
  items: StoreItem[];
  total: number;
  page: number;
  limit: number;
  /** Spelling suggestion for a search with few/no hits. */
  didYouMean?: string;
}

export function listItems(q: ItemsQuery = {}, signal?: AbortSignal): Promise<ItemsPage> {
  return http.get<ItemsPage>(
    '/client/items',
    {
      page: q.page,
      limit: q.limit,
      search: q.search?.trim() || undefined,
      categoryId: q.categoryId,
      facet: q.facet,
      brand: q.brand,
      featured: q.featured ? 'true' : undefined,
      inStock: q.inStock ? 'true' : undefined,
      // Omitted = recommended (buyable and selling first), like the web.
      sort: q.sort === 'newest' ? 'newest' : undefined,
    },
    // Signed in when possible: a verified pro gets their pro price on every
    // listed item (optional auth server-side; guests unchanged).
    { signal },
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** By id, or by SEO slug (share links and the web use slugs). */
export function getItem(idOrSlug: string, signal?: AbortSignal): Promise<StoreItem> {
  const path = UUID.test(idOrSlug)
    ? `/client/items/${encodeURIComponent(idOrSlug)}`
    : `/client/items/slug/${encodeURIComponent(idOrSlug)}`;
  // Signed in when possible: a verified pro gets Montra's pro discount (optional auth server-side).
  return http.get<StoreItem>(path, undefined, { signal });
}

/** One way a shelf is asked for: a maker, an origin, a size (backend client-items/shelf-facets.ts). */
export interface ShelfChoice {
  kind: 'brand' | 'origin' | 'power' | 'speeds' | 'current' | 'diameter' | 'size' | 'load' | 'width' | 'design' | 'type' | 'poles' | 'series' | 'wires';
  slug: string;
  ar: string;
  en: string;
  count: number;
}

export interface Shelf {
  shelf: { id: string; slug: string; name: string; nameAr: string | null };
  total: number;
  facets: ShelfChoice[];
  /** Every product of the shelf by name, with its maker and the choices it answers to. */
  models: { id: string; slug: string | null; name: string; nameAr: string | null; brand: BrandRef | null; facets: string[] }[];
}

/** A shelf's choices and the names of all its products (public, no prices). Not found while it is empty. */
export function getShelf(slug: string, signal?: AbortSignal): Promise<Shelf> {
  return http.get<Shelf>(`/client/items/shelves/${encodeURIComponent(slug)}`, undefined, { signal, auth: false });
}

/** The products nearest to one: its maker's other sizes, and other makers' same size. */
export async function listSimilar(itemId: string, signal?: AbortSignal): Promise<StoreItem[]> {
  return (await http.get<{ items: StoreItem[] }>(`/client/items/similar/${encodeURIComponent(itemId)}`, { limit: 8 }, { signal })).items ?? [];
}

export interface CartLineAvailability {
  itemId: string;
  name: string;
  nameAr?: string;
  requested: number;
  available: number;
  /** The unit price the order endpoint will charge; null when unpriceable. */
  price: number | null;
  /** Set only when `price` is a verified pro price (Montra's commission discount). */
  regularPrice?: number;
  proDiscountType?: 'TECHNICIAN' | 'COMPANY';
  exists: boolean;
  isAvailable: boolean;
  isEnough: boolean;
}

/** Live stock + price for up to 50 cart lines (public). */
export function checkAvailability(
  items: Array<{ itemId: string; quantity: number }>,
  signal?: AbortSignal,
): Promise<{ items: CartLineAvailability[] }> {
  // Signed in when possible: the cart must show the price checkout charges (pro discount for verified pros).
  return http.post('/client/items/availability', { items }, { signal });
}

/** Parent categories with their (active) children. */
export function listCategories(signal?: AbortSignal): Promise<StoreCategory[]> {
  return http.get<StoreCategory[]>('/categories', undefined, { signal, auth: false });
}

/** One category with parent and children. */
export function getCategory(id: string, signal?: AbortSignal): Promise<StoreCategory> {
  return http.get<StoreCategory>(`/categories/${encodeURIComponent(id)}`, undefined, { signal, auth: false });
}

/** Active brands that have visible products. */
export function listBrands(signal?: AbortSignal): Promise<StoreBrand[]> {
  return http.get<StoreBrand[]>('/brands/public', undefined, { signal, auth: false });
}

export function getBrand(slug: string, signal?: AbortSignal): Promise<StoreBrand> {
  return http.get<StoreBrand>(`/brands/slug/${encodeURIComponent(slug)}`, undefined, { signal, auth: false });
}

// ─────────────────────────────────────────────────────────── checkout

/** Platform bank / InstaPay details customers transfer to. */
export interface CompanyAccount {
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  instapay?: string;
  /** Validated InstaPay payment link ("" when not set). */
  instapayLink?: string;
  notes?: string;
  /** True when the fields needed to transfer are filled. */
  isComplete?: boolean;
}

export interface PaymentOptions {
  depositEnabled: boolean;
  /** Fraction, e.g. 0.25; 0 when deposits are off. */
  depositPercent: number;
  bank: CompanyAccount | null;
  /** Holds can be paid (fully or partly) from the wallet (admin switch). */
  walletEnabled?: boolean;
  /** Methods checkout accepts; BANK_TRANSFER only today. */
  methods?: string[];
}

export function paymentOptions(signal?: AbortSignal): Promise<PaymentOptions> {
  return http.get<PaymentOptions>('/public/payment-options', undefined, { signal, auth: false });
}

/** A governorate Montra ships parts orders to. */
export interface ShippingSection {
  id: string;
  name: string;
  nameAr?: string | null;
  countryId: string;
  /** Geo region of this zone (docs/GEOGRAPHY.md). */
  regionId?: string | null;
  isActive: boolean;
  ordersEnabled: boolean;
}

/** Governorates the store ships to, from the geo API (docs/GEOGRAPHY.md); `id` is the zone the order sends. */
export async function shippingSections(signal?: AbortSignal): Promise<ShippingSection[]> {
  const zones = await http.get<DeliveryZone[]>('/geo/delivery-zones', { country: 'EG', ordersEnabled: 'true' }, { signal, auth: false });
  return zones.map((z) => ({
    id: z.id,
    regionId: z.regionId,
    name: z.name,
    nameAr: z.nameAr ?? null,
    countryId: z.countryId,
    isActive: z.isActive,
    ordersEnabled: z.ordersEnabled,
  }));
}

export interface SavedAddress {
  id: string;
  label: string;
  street: string;
  city: string;
  governorate: string;
  /** Geo region of the governorate (docs/GEOGRAPHY.md). */
  regionId?: string | null;
  zipCode?: string | null;
  phone?: string | null;
  country?: string;
  isDefault: boolean;
}

export interface SaveAddressInput {
  label: string;
  street: string;
  city: string;
  governorate: string;
  /** Geo region (ShippingSection.regionId); the backend also derives it from the governorate text. */
  regionId?: string;
  zipCode?: string;
  phone?: string;
  isDefault?: boolean;
}

export function savedAddresses(signal?: AbortSignal): Promise<SavedAddress[]> {
  return http.get<SavedAddress[]>('/users/addresses', undefined, { signal });
}

export function saveAddress(input: SaveAddressInput): Promise<SavedAddress> {
  return http.post<SavedAddress>('/users/addresses', input);
}

export function deleteAddress(id: string): Promise<unknown> {
  return http.delete(`/users/addresses/${encodeURIComponent(id)}`);
}

/** OrderAddressDto. `fullName`, `phone`, `street`, `city` are required. */
export interface OrderAddress {
  fullName: string;
  phone: string;
  email?: string;
  street: string;
  city: string;
  governorate?: string;
  postalCode?: string;
  destinationSectionId?: string;
  building?: string;
  floor?: string;
  apartment?: string;
  landmark?: string;
  notes?: string;
}

export type BankTransferAmount = 'FULL' | 'DEPOSIT';

export interface CreateOrderInput {
  items: Array<{ itemId: string; quantity: number; expectedPrice?: number }>;
  paymentMethod: 'BANK_TRANSFER';
  bankTransferAmount: BankTransferAmount;
  shippingAddress: OrderAddress;
  billingAddress?: OrderAddress;
  destinationSectionId?: string;
  notes?: string;
  /** Same value on every retry of one checkout attempt (16–100 url-safe chars). */
  idempotencyKey?: string;
  /** Pay the hold from the wallet first; the rest is the transfer (docs/STORE.md). */
  useWallet?: boolean;
  walletAmount?: number;
}

export interface CreateOrderResult {
  order: StoreOrder;
  paymentMethod: PaymentMethod;
  depositRequired: boolean;
  deposit: { percent: number; amount: number; balance: number; message: string; walletPaid?: number; transferDue?: number } | null;
  companyAccount: CompanyAccount | null;
  /** Paid from the wallet at checkout, and the transfer still due. */
  walletPaid?: number;
  transferDue?: number;
  shippingEstimate?: number | null;
}

/** Estimated delivery fees per supplier shipment — an ESTIMATE, confirmed after shipping. */
export interface ShippingEstimate {
  shipments: Array<{ index: number; itemIds: string[]; shippingClass: string | null; estimate: number; minCost: number | null; maxCost: number | null }>;
  total: number;
  currency: 'EGP';
  isEstimate: true;
  label: { ar: string; en: string };
}

export function shippingEstimate(
  items: Array<{ itemId: string; quantity: number }>,
  destinationSectionId: string,
  signal?: AbortSignal,
): Promise<ShippingEstimate> {
  return http.post('/shipping/estimate', { items, destinationSectionId }, { signal, auth: false });
}

export interface WalletPayResult {
  orderId: string;
  walletDebited: number;
  walletPaid: number;
  transferDue: number;
  paidInFull: boolean;
}

/** Pay (the rest of) a held order from the wallet balance. */
/** `idempotencyKey`: one per pay intent — a retried tap with it never debits twice. */
export function payOrderFromWallet(orderId: string, amount?: number, idempotencyKey?: string): Promise<WalletPayResult> {
  return http.post(`/orders/${encodeURIComponent(orderId)}/pay-from-wallet`, {
    ...(amount ? { amount } : {}),
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
}

/**
 * Place an order. Known 4xx bodies: `{ code: 'PRICE_CHANGED' }` (409) and
 * `{ code: 'INSUFFICIENT_STOCK', unavailableItems: [{ itemId, available }] }`.
 */
export function createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
  // Ordering can price many lines on a slow server: give it the upload timeout.
  return http.post<CreateOrderResult>('/orders', input, { timeoutMs: 90_000 });
}

/** Error body codes the checkout reacts to. */
export function orderErrorCode(body: unknown): 'PRICE_CHANGED' | 'INSUFFICIENT_STOCK' | 'IDEMPOTENCY_KEY_REUSED' | null {
  const code = body && typeof body === 'object' ? (body as { code?: unknown }).code : null;
  return code === 'PRICE_CHANGED' || code === 'INSUFFICIENT_STOCK' || code === 'IDEMPOTENCY_KEY_REUSED' ? code : null;
}

export function unavailableItems(body: unknown): Array<{ itemId: string; available: number }> {
  const list = body && typeof body === 'object' ? (body as { unavailableItems?: unknown }).unavailableItems : null;
  return Array.isArray(list) ? (list as Array<{ itemId: string; available: number }>) : [];
}

/** Private receipt image → `{ url }` under /files/receipts (only the owner and finance can open it). */
export function uploadReceipt(file: UploadFile): Promise<{ url: string }> {
  return upload('/upload/receipt', file);
}

// ─────────────────────────────────────────────────────────── orders

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'DELIVERY_FAILED';
export type PaymentStatus = 'PENDING' | 'PENDING_CONFIRMATION' | 'PAID' | 'FAILED' | 'REFUNDED';
export type PaymentMethod = 'CARD' | 'MOBILE_WALLET' | 'CASH_ON_DELIVERY' | 'BANK_TRANSFER' | 'MANUAL';
export type DepositStatus =
  | 'NOT_REQUIRED'
  | 'PENDING'
  | 'RECEIPT_SUBMITTED'
  | 'CONFIRMED'
  | 'SETTLED'
  | 'REFUNDED'
  | 'FORFEITED'
  | 'WAIVED';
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

/** Item as embedded in orders/returns (raw Prisma row, no pricing). */
export interface OrderItemProduct {
  id: string;
  slug?: string | null;
  name: string;
  nameAr?: string | null;
  images?: string[] | null;
  category?: { id: string; name: string; nameAr?: string | null } | null;
}

export interface StoreOrderItem {
  id: string;
  orderId: string;
  itemId: string | null;
  quantity: number;
  price: Money;
  subtotal: Money;
  item?: OrderItemProduct | null;
}

export interface StoreSubOrder {
  id: string;
  orderId: string;
  status: SubOrderStatus;
  total?: Money;
  /** Set later by Montra, paid to the courier on delivery. Null until priced. */
  deliveryFee?: Money | null;
  /** Checkout estimate for this shipment (shown until the real fee is set). */
  deliveryFeeEstimate?: Money | null;
  invoices?: Array<{ id: string; invoiceNumber: string; status: string; total: Money; paidAt: IsoDate | null }>;
  assignedAt?: IsoDate | null;
  shippedAt?: IsoDate | null;
  deliveredAt?: IsoDate | null;
  createdAt?: IsoDate;
  subOrderItems?: Array<{ id: string; orderItemId: string; orderItem?: StoreOrderItem | null }>;
}

export interface StoreOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  /** Products total after the loyalty discount (shipping is billed per shipment). */
  total: Money;
  currency: string;
  shippingCost?: Money;
  depositPercent?: Money;
  depositAmount?: Money;
  depositStatus?: DepositStatus;
  paymentReceiptUrl?: string | null;
  paymentReceiptRef?: string | null;
  paymentReceiptAt?: IsoDate | null;
  paymentReceiptRejectedReason?: string | null;
  loyaltyTier?: LoyaltyTier | null;
  loyaltyDiscount?: Money;
  notes?: string | null;
  shippingAddress?: Partial<OrderAddress> | string | null;
  createdAt: IsoDate;
  updatedAt?: IsoDate;
  orderItems?: StoreOrderItem[];
  subOrders?: StoreSubOrder[];
  /** Only on GET /orders/:id while money is still owed. */
  companyAccount?: CompanyAccount | null;
  /** Part of the hold paid from the wallet; the rest is the transfer. */
  walletPaidAmount?: Money;
  /** Delivery fee estimate at checkout (all shipments). */
  shippingEstimate?: Money | null;
  /** Waiting for the transfer: the order is cancelled at this time if no receipt arrives (null → hide). */
  paymentDueAt?: IsoDate | null;
}

/** All my orders, newest first (the API does not paginate this list). */
export function listOrders(signal?: AbortSignal): Promise<StoreOrder[]> {
  return http.get<StoreOrder[]>('/orders', undefined, { signal });
}

export function getOrder(id: string, signal?: AbortSignal): Promise<StoreOrder> {
  return http.get<StoreOrder>(`/orders/${encodeURIComponent(id)}`, undefined, { signal });
}

/** Allowed while PENDING or CONFIRMED; 400 once a supplier is packing. */
export function cancelOrder(id: string): Promise<unknown> {
  return http.patch(`/orders/${encodeURIComponent(id)}/cancel`);
}

/** receiptUrl must come from uploadReceipt(). Allowed while depositStatus is PENDING/RECEIPT_SUBMITTED. */
export function submitOrderReceipt(
  id: string,
  receiptUrl: string,
  reference?: string,
): Promise<{ id: string; orderNumber: string; paymentStatus: PaymentStatus; depositStatus: DepositStatus }> {
  return http.post(`/orders/${encodeURIComponent(id)}/payment-receipt`, { receiptUrl, reference: reference || undefined });
}

// ─────────────────────────────────────────────────────────── returns

export type ReturnStatus = 'REQUESTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';
export type StoreReturnType = 'EXCHANGE' | 'REFUND_ONLY';
export type ReturnRefundMethod = 'WALLET' | 'BANK_TRANSFER' | 'INSTAPAY' | 'CASH';

export interface ReturnLine {
  id: string;
  orderItemId: string;
  quantity: number;
  reason?: string | null;
  exchangeItemId?: string | null;
  exchangeQuantity?: number | null;
  orderItem?: StoreOrderItem | null;
  exchangeItem?: OrderItemProduct | null;
}

export interface StoreReturn {
  id: string;
  returnNumber: string;
  orderId: string;
  returnType: StoreReturnType;
  status: ReturnStatus;
  /** Grouped (split across suppliers) returns: the combined status. */
  aggregateStatus?: ReturnStatus;
  splitCount?: number;
  splitReturns?: Array<{ id: string; returnNumber: string; status: ReturnStatus; notes?: string | null }>;
  reason: string;
  isShippingError: boolean;
  notes?: string | null;
  requestedAt: IsoDate;
  reviewedAt?: IsoDate | null;
  approvedAt?: IsoDate | null;
  completedAt?: IsoDate | null;
  refundMethod?: ReturnRefundMethod | null;
  refundAmount?: Money | null;
  refundedAt?: IsoDate | null;
  order?: { id: string; orderNumber: string; currency?: string } | null;
  returnItems?: ReturnLine[];
  exchangeOrder?: { id: string; orderNumber: string } | null;
}

export interface CreateReturnInput {
  orderId: string;
  reason: string;
  isShippingError?: boolean;
  /** No exchangeItemId → money back (REFUND); with one → exchange. */
  items: Array<{ orderItemId: string; quantity: number; reason?: string; exchangeItemId?: string; exchangeQuantity?: number }>;
}

export function listReturns(signal?: AbortSignal): Promise<StoreReturn[]> {
  return http.get<StoreReturn[]>('/returns', undefined, { signal });
}

export function getReturn(id: string, signal?: AbortSignal): Promise<StoreReturn> {
  return http.get<StoreReturn>(`/returns/${encodeURIComponent(id)}`, undefined, { signal });
}

export function returnsForOrder(orderId: string, signal?: AbortSignal): Promise<StoreReturn[]> {
  return http.get<StoreReturn[]>(`/returns/order/${encodeURIComponent(orderId)}`, undefined, { signal });
}

/** Only for DELIVERED (and, except shipping errors, PAID) orders inside the return window. */
export function createReturn(input: CreateReturnInput): Promise<StoreReturn | StoreReturn[]> {
  return http.post('/returns', input);
}

/** Allowed while REQUESTED or UNDER_REVIEW. */
export function cancelReturn(id: string, notes?: string): Promise<unknown> {
  return http.patch(`/returns/${encodeURIComponent(id)}/cancel`, notes ? { notes } : {});
}

// ─────────────────────────────────────────────────────────── wallet

export interface WalletSummary {
  balance: number;
  currency: string;
  isInDebt: boolean;
}

export type WalletEntryType = 'CREDIT' | 'DEBIT';
export type WalletEntryReason =
  | 'CASHBACK'
  | 'COMPENSATION'
  | 'REFUND'
  | 'TOPUP'
  | 'PENALTY_FAILED_DELIVERY'
  | 'DEPOSIT_FORFEIT'
  | 'REFERRAL_REWARD'
  | 'ADJUSTMENT';

export interface WalletTransaction {
  id: string;
  type: WalletEntryType;
  reason: WalletEntryReason;
  amount: Money;
  balanceBefore: Money;
  balanceAfter: Money;
  reference?: string | null;
  description?: string | null;
  createdAt: IsoDate;
}

/** Note: this endpoint pages as `{ data, total, page, pageSize }` (20 per page). */
export interface WalletTransactionsPage {
  data: WalletTransaction[];
  total: number;
  page: number;
  pageSize: number;
}

export type WalletTopupMethod = 'BANK_TRANSFER' | 'INSTAPAY';
export type WalletTopupStatus = 'PENDING' | 'RECEIPT_SUBMITTED' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';

export interface WalletTopup {
  id: string;
  amount: Money;
  method: WalletTopupMethod;
  /** Write it in the transfer note so finance can match the money. */
  referenceCode: string;
  proofImageUrl?: string | null;
  status: WalletTopupStatus;
  rejectionReason?: string | null;
  createdAt: IsoDate;
  updatedAt?: IsoDate;
}

/** Backend MAX_TOPUP_AMOUNT. */
export const MAX_TOPUP_AMOUNT = 1_000_000;

export function wallet(signal?: AbortSignal): Promise<WalletSummary> {
  return http.get<WalletSummary>('/wallet', undefined, { signal });
}

export function walletTransactions(page = 1, signal?: AbortSignal): Promise<WalletTransactionsPage> {
  return http.get<WalletTransactionsPage>('/wallet/transactions', { page }, { signal });
}

export function walletTopups(signal?: AbortSignal): Promise<WalletTopup[]> {
  return http.get<WalletTopup[]>('/wallet/topups', undefined, { signal });
}

export function createTopup(amount: number, method: WalletTopupMethod): Promise<{ topup: WalletTopup; companyAccount: CompanyAccount | null }> {
  return http.post('/wallet/topups', { amount, method });
}

/** proofImageUrl must come from uploadReceipt(). */
export function submitTopupReceipt(id: string, proofImageUrl: string): Promise<WalletTopup> {
  return http.post(`/wallet/topups/${encodeURIComponent(id)}/receipt`, { proofImageUrl });
}

export function cancelTopup(id: string): Promise<WalletTopup> {
  return http.post(`/wallet/topups/${encodeURIComponent(id)}/cancel`, {});
}

// ─────────────────────────────────────────────────────────── withdrawals («سحب الرصيد»)

export type WithdrawalMethod = 'BANK_TRANSFER' | 'INSTAPAY' | 'MOBILE_WALLET';
export const WITHDRAWAL_METHODS: readonly WithdrawalMethod[] = ['BANK_TRANSFER', 'INSTAPAY', 'MOBILE_WALLET'];
export type WithdrawalStatus = 'PENDING' | 'PAID' | 'REJECTED';
/** Backend WITHDRAWAL_DETAILS_MAX (min 4). */
export const WITHDRAWAL_DETAILS_MAX = 500;

export interface WalletWithdrawal {
  id: string;
  amount: number;
  currency: string;
  method: WithdrawalMethod;
  accountDetails: string;
  status: WithdrawalStatus;
  /** Bank transfer reference once paid. */
  reference: string | null;
  rejectReason: string | null;
  paidAt: IsoDate | null;
  processedAt: IsoDate | null;
  createdAt: IsoDate;
}

export interface RequestWithdrawalInput {
  method: WithdrawalMethod;
  accountDetails: string;
  /** Default: the whole balance. */
  amount?: number;
}

/**
 * The amount is reserved from the balance at once; one PENDING request at a time
 * (409 WITHDRAWAL_PENDING), 400 WITHDRAWAL_BALANCE | WITHDRAWAL_AMOUNT | WITHDRAWAL_DETAILS. CUSTOMER accounts only.
 */
export function requestWithdrawal(input: RequestWithdrawalInput): Promise<WalletWithdrawal> {
  return http.post('/wallet/withdrawals', input);
}

/** My withdrawal requests, newest first. */
export function myWithdrawals(signal?: AbortSignal): Promise<WalletWithdrawal[]> {
  return http.get<WalletWithdrawal[]>('/wallet/withdrawals', undefined, { signal });
}

// ─────────────────────────────────────────────────────────── loyalty

export type LoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD';

/** Montra Rewards: a tier discount earned from delivered spend in a rolling window (not points). */
export interface LoyaltyProfile {
  enabled: boolean;
  tier: LoyaltyTier;
  /** Percent, e.g. 3 for 3%. */
  discountPercent: number;
  deliveredValueInWindow: number;
  windowDays: number;
  nextTier: LoyaltyTier | null;
  nextTierThreshold: number | null;
  amountToNextTier: number | null;
  /** 0..1 */
  progressToNextTier: number | null;
  monthlyCap: number;
  monthlyDiscountUsed: number;
  monthlyCapRemaining: number;
  tiers: Array<{ tier: LoyaltyTier; threshold: number; discountPercent: number }>;
}

export function loyalty(signal?: AbortSignal): Promise<LoyaltyProfile> {
  return http.get<LoyaltyProfile>('/client/loyalty/me', undefined, { signal });
}

// ─────────────────────────────────────────────────── unpriced lines → open market

/** Unpriced cart lines → one open-market multi-line request (sign-in required). */
export function cartToMarket(input: {
  items: Array<{ itemId: string; quantity: number }>;
  countryCode: string;
  regionId?: string;
  city?: string;
  notes?: string;
  source?: 'APP' | 'WEB';
}): Promise<{ requestId: string | null; reference: string | null; lines: number; skippedItemIds: string[] }> {
  return http.post('/quote-requests/to-market', input);
}

// ─────────────────────────────────────────────────────────── store countries

/**
 * Where the store ships (backend geo_countries.storeEnabled; Egypt for now).
 * Older APIs without the flag: Egypt only. Unknown country → available
 * (never block on a guess); the API refuses checkout elsewhere anyway
 * (code STORE_NOT_AVAILABLE).
 */
export function storeAvailableIn(
  countryCode: string | null | undefined,
  countries: Array<{ code: string; storeEnabled?: boolean }>,
): boolean {
  if (!countryCode) return true;
  const row = countries.find((c) => c.code === countryCode.toUpperCase());
  if (!row) return true;
  return row.storeEnabled ?? row.code === 'EG';
}

export const STORE_NOT_AVAILABLE = 'STORE_NOT_AVAILABLE';

// ─────────────────────────────────────────────────────────── favorites (backend/src/favorites)

export interface FavoriteRow {
  id: string;
  itemId: string;
  createdAt: IsoDate;
  item: StoreItem;
}

export function listFavorites(signal?: AbortSignal): Promise<FavoriteRow[]> {
  return http.get('/favorites', undefined, { signal });
}

export function addFavorite(itemId: string): Promise<unknown> {
  return http.post(`/favorites/${encodeURIComponent(itemId)}`);
}

export function removeFavorite(itemId: string): Promise<unknown> {
  return http.delete(`/favorites/${encodeURIComponent(itemId)}`);
}

// ─────────────────────────────────────────────────────────── order reviews (backend/src/reviews)

/** A delivered order not reviewed yet (supplier identity stripped server-side). */
export interface ReviewableOrder {
  id: string;
  orderNumber?: string | null;
  total?: Money;
  currency?: string | null;
  updatedAt: IsoDate;
  orderItems: Array<{ id: string; quantity: number; item?: { id: string; name: string; nameAr?: string | null } | null }>;
}

export interface OrderReview {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: IsoDate;
}

export function reviewableOrders(signal?: AbortSignal): Promise<ReviewableOrder[]> {
  return http.get('/reviews/reviewable-orders', undefined, { signal });
}

export function orderReviews(orderId: string, signal?: AbortSignal): Promise<OrderReview[]> {
  return http.get(`/reviews/order/${encodeURIComponent(orderId)}`, undefined, { signal });
}

/** One review per order: Montra is rated, never a named supplier. */
export function reviewOrder(input: { orderId: string; rating: number; comment?: string }): Promise<unknown> {
  return http.post('/reviews', input);
}

// ─────────────────────────────────────────────────────────── cart sharing (backend/src/cart-shares)

export interface SharedCartItem {
  itemId: string;
  slug: string | null;
  name: string;
  nameAr: string | null;
  image: string | null;
  price: number;
  quantity: number;
  inStock: boolean;
  /** v11: the line's cart section; absent (older links) = BUY. */
  mode?: 'BUY' | 'QUOTE';
}

export interface SharedCart {
  items: SharedCartItem[];
  droppedCount: number;
  expiresAt: IsoDate;
}

/** Ready cart link (7 days, ≤ 20 lines); `url` is the storefront /cart/share/<token> page. */
export function shareCart(items: Array<{ itemId: string; quantity: number; mode?: 'BUY' | 'QUOTE' }>): Promise<SharedCart & { token: string; url: string }> {
  return http.post('/client/cart-shares', { items });
}

export function getSharedCart(token: string, signal?: AbortSignal): Promise<SharedCart> {
  return http.get(`/client/cart-shares/${encodeURIComponent(token)}`, undefined, { signal, auth: false });
}

// ── Public Montra rating (GET /client/reviews/summary, backend reviews-public.controller.ts) ──

/** Montra's own rating from order reviews: never carries supplier identity. */
export interface ReviewSummary {
  average: number;
  count: number;
  recent: Array<{ rating: number; comment: string; name: string; governorate: string | null; date: string }>;
}

/** The rating only shows from this many reviews (same as the web lib/trust/types.ts). */
export const MIN_PUBLIC_REVIEWS = 3;

export function hasPublicRating(s: ReviewSummary | null | undefined): s is ReviewSummary {
  return !!s && s.count >= MIN_PUBLIC_REVIEWS && s.average > 0;
}

export function reviewSummary(signal?: AbortSignal): Promise<ReviewSummary> {
  return http.get<ReviewSummary>('/client/reviews/summary', undefined, { signal });
}

// ── Invoices (backend/src/payments/invoice.controller.ts; same calls as the web /orders/[id]/invoice → /invoice/[id]) ──
// A store order has one CLIENT invoice (orderId set) and one SHIPPING invoice per
// shipment (subOrderId set, orderId null; also listed in order.subOrders[].invoices).
// Amounts are VAT-inclusive; the documents show whole pounds (displayInvoiceTotals).

export type InvoiceType = 'CLIENT' | 'SHIPPING' | 'SUPPLIER_INTERNAL' | 'COMMISSION';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'PENDING' | 'OVERDUE' | 'CANCELLED';

/** One immutable line as captured on the invoice (legacy rows may carry `subtotal`). */
export interface InvoiceLine {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

/** Row of GET /invoices (CUSTOMER: own invoices, newest first). */
export interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  invoiceType: InvoiceType | string;
  orderId: string | null;
  subOrderId?: string | null;
  status: InvoiceStatus | string;
  total: Money;
  issuedAt?: IsoDate | null;
  createdAt: IsoDate;
  order?: { orderNumber?: string | null; total?: Money } | null;
}

/** GET /invoices/public/:id `invoice` (owner view: no supplier identity, no internal costs). */
export interface InvoiceDetail extends InvoiceRow {
  subtotal: Money;
  vatAmount: Money;
  vatPercentage: number;
  /** JSON column: an array, or a JSON string on legacy rows. Read with invoiceLines(). */
  items: unknown;
  clientName: string | null;
  clientPhone: string | null;
  clientAddress: string | null;
  paidAt: IsoDate | null;
  dueDate?: IsoDate | null;
  notes: string | null;
  order?: {
    orderNumber?: string | null;
    currency?: string | null;
    paymentMethod?: PaymentMethod | string | null;
    depositPercent?: Money | null;
    depositStatus?: DepositStatus | string | null;
    user?: { name?: string | null; email?: string | null; phone?: string | null } | null;
  } | null;
  user?: { name?: string | null; email?: string | null; phone?: string | null } | null;
  subOrder?: { order?: { orderNumber?: string | null } | null } | null;
}

/** The invoice and its server-rendered A4 document (letterhead included), as the web viewer shows it. */
export interface InvoiceDocument {
  invoice: InvoiceDetail;
  html: string;
}

export function listInvoices(signal?: AbortSignal): Promise<InvoiceRow[]> {
  return http.get<InvoiceRow[]>('/invoices', undefined, { signal });
}

export function invoiceDocument(id: string, signal?: AbortSignal): Promise<InvoiceDocument> {
  return http.get<InvoiceDocument>(`/invoices/public/${encodeURIComponent(id)}`, undefined, { signal });
}

/**
 * The order payload carries no invoice id: find it in my invoices, preferring the
 * customer-facing CLIENT invoice (same rule as the web /orders/[id]/invoice). Null when
 * none is issued yet.
 */
export async function orderInvoiceId(orderId: string, signal?: AbortSignal): Promise<string | null> {
  const rows = await listInvoices(signal);
  const list = Array.isArray(rows) ? rows : [];
  const hit = list.find((r) => r.orderId === orderId && r.invoiceType === 'CLIENT') ?? list.find((r) => r.orderId === orderId);
  return hit?.id ?? null;
}

/** Tolerant read of the immutable items JSON (new `lineTotal` and legacy `subtotal` shapes), like the server. */
export function invoiceLines(raw: unknown): InvoiceLine[] {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = raw ? JSON.parse(raw) : [];
    } catch {
      parsed = [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.map((it: Record<string, unknown>) => {
    const quantity = Number(it?.quantity) || 0;
    const unitPrice = Number(it?.unitPrice) || 0;
    const lineTotal = it?.lineTotal != null ? Number(it.lineTotal) : it?.subtotal != null ? Number(it.subtotal) : unitPrice * quantity;
    return { name: String(it?.name ?? '—'), quantity, unitPrice, lineTotal: Number.isFinite(lineTotal) ? lineTotal : 0 };
  });
}

/** Whole-unit totals exactly as the printed invoice shows them (backend displayVatBreakdown). */
export function displayInvoiceTotals(total: Money, vatAmount: Money): { subtotal: number; vatAmount: number; total: number } {
  const t = Number(total);
  const v = Number(vatAmount);
  const shownTotal = Math.round(Number.isFinite(t) ? t : 0);
  const shownVat = Math.round(Number.isFinite(v) ? v : 0);
  return { subtotal: shownTotal - shownVat, vatAmount: shownVat, total: shownTotal };
}

// ── Order updates on WhatsApp (customer) — backend/src/whatsapp/whatsapp-customer.controller.ts (CUSTOMER only) ──
// Same flow as the web WhatsAppLinkCard: the customer sends a 15-minute code from their
// own WhatsApp to the Montra number; the inbound message links the chat.

export interface CustomerWhatsAppStatus {
  /** Channel switched on by the admin AND the Montra number connected. */
  available: boolean;
  montraNumber: string | null;
  linked: boolean;
  phone: string | null;
  notify: boolean;
  linkedAt: IsoDate | null;
}

export function customerWhatsApp(signal?: AbortSignal): Promise<CustomerWhatsAppStatus> {
  return http.get('/client/whatsapp', undefined, { signal });
}

/** 409 when WhatsApp is not available right now. */
export function createCustomerWhatsAppLinkCode(): Promise<{ code: string; expiresAt: IsoDate; waLink: string }> {
  return http.post('/client/whatsapp/link-code', {});
}

export function setCustomerWhatsAppNotify(notify: boolean): Promise<CustomerWhatsAppStatus> {
  return http.patch('/client/whatsapp', { notify });
}

export function unlinkCustomerWhatsApp(): Promise<CustomerWhatsAppStatus> {
  return http.delete('/client/whatsapp');
}
