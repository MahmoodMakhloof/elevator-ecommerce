/**
 * OWNER: agent "customer-projects".
 * Customer projects (BOM, Montra quotation / awarding = ترسية), quote requests
 * (طلبات عرض السعر), Cabin Studio designs and cabin orders, service /
 * maintenance requests, and the chat assistant.
 *
 * Exported from @montra/core as the `projectsApi` namespace. Every type mirrors
 * the backend controller + DTO named in its section header. Prisma Decimals are
 * turned into plain numbers by the backend's DecimalSerializationInterceptor,
 * so money fields are typed `Money` (number | string) and always rendered via
 * formatMoney / <Price/>.
 *
 * Privacy note (backend/src/projects/project-privacy.ts): a customer never sees
 * supplier offers or supplier identity. "Supplier offers" for a project reach
 * the customer as ONE Montra quotation (GET /projects/:id/quote); awarding the
 * project (ترسية) = accepting that quotation, which creates the project orders.
 */

import { http, upload, type UploadFile } from './http';
import type { IsoDate, Money, Paged } from './types';

/**
 * Projects, quote requests, services and maintenance contracts are Egypt-only
 * services today (their tables carry no currency), so EGP is their real
 * currency. A row that carries `currency` (project orders) must use it.
 */
export const DEFAULT_CURRENCY = 'EGP';

// ===================================================================== projects
// backend/src/projects/projects.controller.ts, dto/create-project.dto.ts, dto/bom-item.dto.ts

export type ProjectStatus = 'DRAFT' | 'PENDING_QUOTES' | 'QUOTED' | 'ORDERED' | 'CANCELLED';
export type DoorType = 'SEMI_AUTOMATIC' | 'AUTOMATIC';
export type MachineType = 'GEARED' | 'GEARLESS';
export type ControlType = 'PLC' | 'MICROPROCESSOR';
export type CabinType = 'STAINLESS' | 'WOOD' | 'CUSTOM';
export type OriginPreference = 'EGYPT' | 'TURKEY' | 'CHINA' | 'EUROPE' | 'ITALY' | 'OTHER';
export type BomUnit = 'PCS' | 'SET' | 'M' | 'KG';
export type BomCategory =
  | 'DOOR'
  | 'MACHINE'
  | 'CONTROLLER'
  | 'RAIL'
  | 'CABLE'
  | 'ACCESSORY'
  | 'SAFETY'
  | 'ELECTRICAL'
  | 'CABIN_FIXTURES';
/** Shared OrderStatus enum (project orders and cabin orders). */
export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'DELIVERY_FAILED';
export type PaymentStatus = 'PENDING' | 'PENDING_CONFIRMATION' | 'PAID' | 'FAILED' | 'REFUNDED';

/** Mirrors create-project.dto.ts bounds so the form refuses what the API would 400 on. */
export const PROJECT_LIMITS = {
  buildings: { min: 1, max: 200 },
  floors: { min: 2, max: 200 },
  elevators: { min: 1, max: 500 },
  stops: { min: 2, max: 200 },
  capacityKg: { min: 100, max: 10000 },
  speedMps: { min: 0.1, max: 10 },
  doorWidthCm: { min: 50, max: 300 },
  floorHeightM: { min: 2, max: 10 },
  pitDepthM: { min: 0.3, max: 5 },
  overheadM: { min: 2, max: 8 },
} as const;

export interface ProjectSpecInput {
  capacityKg: number;
  speedMps: number;
  stops: number;
  doorType: DoorType;
  doorOriginPreference?: OriginPreference;
  machineType: MachineType;
  machineOriginPreference?: OriginPreference;
  controlType: ControlType;
  /** Extra features such as ARD, VVVF. */
  features?: string[];
  cabinType?: CabinType;
  doorWidthCm?: number;
  floorHeightM?: number;
  pitDepthM?: number;
  overheadM?: number;
  notes?: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  /** Optional BOM pattern; the backend uses the highest-priority active one otherwise. */
  patternId?: string;
  spec: ProjectSpecInput;
}

export type UpdateProjectInput = Partial<CreateProjectInput>;

export interface ProjectSpecification extends Omit<ProjectSpecInput, 'features'> {
  id: string;
  projectId: string;
  elevatorIndex: number;
  features?: string[] | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** GET /projects row (raw project + BOM line count). */
export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  status: ProjectStatus;
  bomConfirmedAt: IsoDate | null;
  patternId: string | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  _count?: { bomItems: number };
}

/**
 * The catalog material on a BOM line. Before the project is awarded its id is
 * a project-scoped opaque token (still valid for BOM edits), never a catalog id.
 */
export interface BomMaterial {
  id: string;
  categoryId?: string;
  category?: { id: string; name: string; nameAr: string | null };
  name: string;
  nameAr: string | null;
  images: string[];
  masked?: boolean;
}

export interface BomItem {
  id: string;
  projectId: string;
  specId: string;
  category: BomCategory;
  /** Generic role ("Landing door"), shown when no material is resolved. */
  productRole: string;
  quantity: number;
  unit: BomUnit;
  requiredAttributes?: Record<string, unknown> | null;
  itemId?: string | null;
  item?: BomMaterial | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface ProjectOrderLine {
  id: string;
  itemId?: string;
  bomItemId?: string | null;
  quantity: number;
  /** What the customer pays (re-priced server-side; lines add up to the order total). */
  unitPrice: Money;
  totalPrice: Money;
  item?: { id: string; name: string; nameAr?: string | null; images?: string[] | null } | null;
}

/** One supply order per awarded supplier (supplier identity is never sent). */
export interface ProjectOrder {
  id: string;
  orderNumber: string;
  projectId: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: Money;
  currency: string;
  shippingCost?: Money;
  tax?: Money;
  notes?: string | null;
  shippedAt?: IsoDate | null;
  deliveredAt?: IsoDate | null;
  createdAt: IsoDate;
  items: ProjectOrderLine[];
}

export interface ProjectDetail extends ProjectSummary {
  specifications: ProjectSpecification[];
  bomItems: BomItem[];
  projectOrders: ProjectOrder[];
}

export type ProjectQuoteStatus = 'PUBLISHED' | 'ACCEPTED' | 'REJECTED' | 'SUPERSEDED';

/** The one Montra quotation: a price and a delivery estimate. Nothing about suppliers. */
export interface ProjectQuote {
  id: string;
  customerPrice: Money;
  deliveryDays: number;
  status: ProjectQuoteStatus;
  publishedAt: IsoDate;
}

export interface AcceptProjectQuoteResult {
  success: boolean;
  message: string;
  orders: Array<Pick<ProjectOrder, 'id' | 'orderNumber' | 'total' | 'currency' | 'status' | 'items'>>;
  project: { id: string; status: ProjectStatus };
}

export interface BomPattern {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  priority: number;
}

export interface AddBomItemInput {
  /** Catalog item id (from searchCatalogItems) or a BOM material token. */
  itemId: string;
  quantity: number;
  unit: BomUnit;
}

export interface UpdateBomItemInput {
  /** Send only on a real swap: the backend pins the line whenever the item changes. */
  itemId?: string;
  quantity?: number;
  unit?: BomUnit;
}

/** 409 code when a newer quotation replaced the one on screen. */
export const QUOTE_CHANGED_CODE = 'QUOTE_CHANGED';

export function listProjects(signal?: AbortSignal): Promise<ProjectSummary[]> {
  return http.get('/projects', undefined, { signal });
}

export function getProject(id: string, signal?: AbortSignal): Promise<ProjectDetail> {
  return http.get(`/projects/${encodeURIComponent(id)}`, undefined, { signal });
}

/** Creates the project and generates its BOM from the active pattern. Returns the detail. */
export function createProject(input: CreateProjectInput): Promise<ProjectDetail> {
  return http.post('/projects', input);
}

export function updateProject(id: string, input: UpdateProjectInput): Promise<ProjectDetail> {
  return http.patch(`/projects/${encodeURIComponent(id)}`, input);
}

export function deleteProject(id: string): Promise<{ success: boolean }> {
  return http.delete(`/projects/${encodeURIComponent(id)}`);
}

export function activePatterns(signal?: AbortSignal): Promise<BomPattern[]> {
  return http.get('/projects/patterns/active', undefined, { signal });
}

/** The Montra quotation, or null while it is being prepared (the API answers `{}`). */
export async function getProjectQuote(id: string, signal?: AbortSignal): Promise<ProjectQuote | null> {
  const res = await http.get<Partial<ProjectQuote>>(`/projects/${encodeURIComponent(id)}/quote`, undefined, { signal });
  return res && typeof res === 'object' && 'id' in res && res.id ? (res as ProjectQuote) : null;
}

// Montra-managed awarding is retired (backend/src/projects/managed-awarding.ts):
// POST /projects/:id/quote/accept|reject answer 410 PROJECT_AWARDING_RETIRED.
// getProjectQuote above stays for history.
export const PROJECT_AWARDING_RETIRED_CODE = 'PROJECT_AWARDING_RETIRED';

// ----------------------------------------------------- free BOM tool (docs/BOM_TOOL.md)

/** The project's BOM sheet (.xlsx) as base64 — GET /projects/:id/bom-export. */
export interface BomExportFile {
  filename: string;
  mime: string;
  size: number;
  base64: string;
}

export function exportBom(projectId: string, lang?: string): Promise<BomExportFile> {
  return http.get(`/projects/${encodeURIComponent(projectId)}/bom-export`, lang ? { lang } : undefined);
}

/** POST /projects/bom/preview line (guest tool; nothing saved). `itemId` is a public catalog id. */
export interface BomPreviewLine {
  key: string;
  category: BomCategory | string;
  productRole: string;
  quantity: number;
  unit: BomUnit | string;
  requiredAttributes: Record<string, unknown>;
  itemId: string | null;
  item: { id: string; name: string; nameAr: string | null; image: string | null } | null;
}

export function previewBom(input: CreateProjectInput): Promise<{ lines: BomPreviewLine[] }> {
  return http.post('/projects/bom/preview', input);
}

/** A guest line kept on the device and sent to the guest export / estimate. */
export interface GuestBomLine {
  itemId?: string | null;
  productRole: string;
  itemName?: string;
  category?: string;
  quantity: number;
  unit: string;
  requiredAttributes?: Record<string, unknown>;
}

/** Guest Excel export as base64 (POST /projects/bom/export-excel?format=base64), for the share sheet. */
export function exportGuestBom(body: { name?: string; lang?: string; lines: GuestBomLine[] }): Promise<BomExportFile> {
  return http.post('/projects/bom/export-excel', body, { query: { format: 'base64' } });
}

/** «تقديري» estimate (backend projects/bom-tool/bom-estimate.ts). */
export interface BomEstimate {
  lines: Array<{
    key: string;
    itemId: string | null;
    source: 'CATALOG' | 'NONE';
    unitPrice: number | null;
    total: number | null;
    inStock: boolean;
  }>;
  summary: {
    currency: string;
    subtotal: number;
    low: number;
    high: number;
    spread: number;
    pricedLines: number;
    unpricedLines: number;
    totalLines: number;
    marketHistory: 'UNAVAILABLE';
  };
}

export function estimateGuestBom(lines: Array<{ key: string; itemId?: string | null; quantity: number }>): Promise<BomEstimate> {
  return http.post('/projects/bom/estimate', { lines });
}

/** My saved project's estimate: lines keyed by bom item id, with raw catalog ids. */
export function projectBomEstimate(projectId: string, signal?: AbortSignal): Promise<BomEstimate> {
  return http.get(`/projects/${encodeURIComponent(projectId)}/bom-estimate`, undefined, { signal });
}

export interface TenderAttachmentRef {
  /** TenderFile id (tenders module). */
  id?: string;
  url: string;
  name: string;
  size: number;
  mime: string;
}

/** POST /projects/:id/tender-prefill — what «حوّلها لمناقصة» pre-fills the tender form with. */
export interface TenderPrefill {
  sourceProjectId?: string;
  title: string;
  description: string;
  services: string[];
  items: Array<{ itemId?: string; name: string; specs?: string; quantity: number; unit?: string }>;
  attachments: TenderAttachmentRef[];
  bomExcel?: { downloadPath: string; name: string; mime: string };
}

export function tenderPrefill(projectId: string, input: { includeLines?: boolean; lang?: string } = {}): Promise<TenderPrefill> {
  return http.post(`/projects/${encodeURIComponent(projectId)}/tender-prefill`, input);
}

export function addBomItem(projectId: string, input: AddBomItemInput): Promise<BomItem> {
  return http.post(`/projects/${encodeURIComponent(projectId)}/bom-items`, input);
}

export function updateBomItem(projectId: string, bomItemId: string, input: UpdateBomItemInput): Promise<BomItem> {
  return http.put(`/projects/${encodeURIComponent(projectId)}/bom-items/${encodeURIComponent(bomItemId)}`, input);
}

export function removeBomItem(projectId: string, bomItemId: string): Promise<{ success: boolean }> {
  return http.delete(`/projects/${encodeURIComponent(projectId)}/bom-items/${encodeURIComponent(bomItemId)}`);
}

/** Marks the BOM final (free tool: no offers are generated; the project stays DRAFT). */
export function confirmBom(projectId: string): Promise<ProjectSummary> {
  return http.post(`/projects/${encodeURIComponent(projectId)}/confirm-bom`);
}

/** Back to editing; supersedes any published quotation. */
export function unconfirmBom(projectId: string): Promise<ProjectSummary> {
  return http.post(`/projects/${encodeURIComponent(projectId)}/unconfirm-bom`);
}

/** Supply orders created by the award. 404 until the project is awarded. */
export function projectOrders(projectId: string, signal?: AbortSignal): Promise<ProjectOrder[]> {
  return http.get(`/projects/${encodeURIComponent(projectId)}/orders`, undefined, { signal });
}

// ----------------------------------------------------- catalog picker (read-only)
// backend/src/client-items/client-items.controller.ts — used to add BOM lines and
// to build a quote request without depending on the store agent's cart.

export interface CatalogItem {
  id: string;
  slug?: string;
  name: string;
  nameAr: string | null;
  category: { id: string; name: string; nameAr: string | null };
  brand?: string | null;
  images: string[];
  /** 0 when no supplier offers it (price on request). */
  finalPrice: Money;
  stockAvailability: { totalStock: number; lowestLeadTime: number; isAvailable: boolean };
}

export function searchCatalogItems(
  query: { search?: string; categoryId?: string; page?: number; limit?: number },
  signal?: AbortSignal,
): Promise<Paged<CatalogItem>> {
  return http.get('/client/items', { limit: 20, ...query }, { signal });
}

// =============================================================== quote requests
// backend/src/quote-requests/quote-requests.controller.ts, dto/quote-request.dto.ts

export type QuoteRequestStatus = 'NEW' | 'QUOTED' | 'ACCEPTED' | 'DECLINED' | 'PREPARING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type QuotePaymentPreference = 'BANK_TRANSFER' | 'INSTAPAY' | 'DEPOSIT';

export const MAX_QUOTE_LINES = 100;
export const MAX_QUOTE_LINE_QUANTITY = 9999;
/** The backend only accepts Egyptian mobiles (01xxxxxxxxx) for quote requests. */
export const EGYPTIAN_MOBILE = /^01[0125]\d{8}$/;

export interface CreateQuoteRequestInput {
  items: Array<{ itemId: string; quantity: number }>;
  contactName: string;
  phone: string;
  email?: string;
  governorate: string;
  city?: string;
  address: string;
  /** https only. */
  locationUrl?: string;
  notes?: string;
  paymentPreference: QuotePaymentPreference;
}

export interface QuoteRequestCreated {
  reference: string;
  /** Private access token (also usable to open the request later). */
  token: string;
}

/** Link token, reference + mobile, or id (signed in, own request). */
export type QuoteAccess = { token: string } | { reference: string; phone: string } | { id: string };

export interface QuoteRequestLine {
  id: string;
  itemId: string | null;
  name: string;
  nameAr: string | null;
  image: string | null;
  quantity: number;
  unitPrice: number | null;
  lineTotal: number | null;
}

export interface QuoteRequestView {
  id: string;
  reference: string;
  status: QuoteRequestStatus;
  createdAt: IsoDate;
  contactName: string;
  phone: string;
  governorate: string;
  city: string | null;
  address: string;
  paymentPreference: QuotePaymentPreference;
  notes: string | null;
  items: QuoteRequestLine[];
  subtotal: number | null;
  shippingFee: number | null;
  total: number | null;
  deliveryDays: number | null;
  validUntil: IsoDate | null;
  customerNote: string | null;
  quotedAt: IsoDate | null;
  respondedAt: IsoDate | null;
  paid: boolean;
  expired: boolean;
  canAccept: boolean;
  canDecline: boolean;
}

export interface MyQuoteRequest {
  id: string;
  reference: string;
  status: QuoteRequestStatus;
  createdAt: IsoDate;
  lineCount: number;
  total: number | null;
  expired: boolean;
}

export interface PaymentOptions {
  depositEnabled: boolean;
  /** Fraction (0.25). */
  depositPercent: number;
}

// POST /quote-requests is retired (410 QUOTE_REQUESTS_RETIRED): unpriced cart
// items go to the open market through store.cartToMarket. History stays readable.

export function viewQuoteRequest(access: QuoteAccess, signal?: AbortSignal): Promise<QuoteRequestView> {
  return http.post('/quote-requests/access', access, { signal });
}

export function acceptQuoteRequest(access: QuoteAccess): Promise<QuoteRequestView> {
  return http.post('/quote-requests/access/accept', access);
}

/** Declines a quote, or withdraws a request not priced yet. */
export function declineQuoteRequest(access: QuoteAccess, reason?: string): Promise<QuoteRequestView> {
  return http.post('/quote-requests/access/decline', { ...access, reason: reason || undefined });
}

export function myQuoteRequests(signal?: AbortSignal): Promise<MyQuoteRequest[]> {
  return http.get('/quote-requests/mine', undefined, { signal });
}

/** Whether the deposit payment choice is offered right now. */
export function paymentOptions(signal?: AbortSignal): Promise<PaymentOptions> {
  return http.get('/public/payment-options', undefined, { signal });
}

// ================================================================ payment proof
// backend/src/upload/upload.controller.ts (POST /upload/receipt) — receipts are
// stored privately; cabin deposits, service fees and maintenance invoices only
// accept URLs this endpoint produced.

/** Platform bank / InstaPay details (common/platform-settings.util.ts PlatformBankDetails). */
export interface PlatformBankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instapay: string;
  /** Validated InstaPay payment link, or "". */
  instapayLink?: string;
  notes?: string;
  isConfigured?: boolean;
}

/** Upload an already-compressed receipt photo (see media.compressImage). */
export function uploadReceipt(file: UploadFile): Promise<{ url: string }> {
  return upload('/upload/receipt', file);
}

export interface ReceiptInput {
  receiptUrl: string;
  reference?: string;
}

// ================================================================== cabin (customer)
// backend/src/cabin/cabin-client.controller.ts (role CUSTOMER), dto/deposit.dto.ts

export type CabinDesignStatus = 'DRAFT' | 'SUBMITTED';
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

export interface CabinDesign {
  id: string;
  name: string | null;
  elevatorType: ElevatorType;
  ratedLoadKg: number | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  /** Advisory last server quote. */
  estimatedPrice: Money;
  currency: string;
  status: CabinDesignStatus;
  shareToken: string | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  model?: { id: string; name?: string; nameAr?: string | null } | null;
}

/** One priced line of the frozen order snapshot (new catalog) — legacy orders carry `selections`. */
export interface CabinSnapshotLine {
  groupCode?: string;
  groupName?: string;
  groupNameAr?: string | null;
  optionName?: string;
  optionNameAr?: string | null;
  amount?: Money;
}

export interface CabinOrderSnapshot {
  elevatorType?: ElevatorType;
  dimensions?: { widthMm: number; depthMm: number; heightMm: number };
  lines?: CabinSnapshotLine[];
  selections?: Record<string, { name?: string; nameAr?: string | null; price?: Money } | null>;
  [key: string]: unknown;
}

export interface CabinOrder {
  id: string;
  orderNumber: string;
  cabinDesignId: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: Money;
  currency: string;
  shippingCost?: Money;
  tax?: Money;
  configSnapshot: CabinOrderSnapshot;
  notes: string | null;
  createdAt: IsoDate;
  shippedAt: IsoDate | null;
  deliveredAt: IsoDate | null;
  cancellationReason?: string | null;
  /** Fraction (0.4 = 40%). */
  depositPercent: Money;
  depositAmount: Money;
  depositStatus: CabinDepositStatus;
  depositReceiptUrl: string | null;
  depositReference: string | null;
  depositReceiptAt: IsoDate | null;
  depositSettledAt: IsoDate | null;
  cabinDesign?: CabinDesign | null;
  /** Part of the deposit paid from the wallet (rest by transfer). */
  walletPaidAmount?: Money;
  /** «استلمت الكابينة» — escrow releases after the dispute window unless disputed. */
  customerConfirmedAt?: IsoDate | null;
  disputeOpenedAt?: IsoDate | null;
  disputeReason?: string | null;
}

export interface CabinDeliveryState {
  id: string;
  status: OrderStatus;
  depositStatus: CabinDepositStatus;
  customerConfirmedAt: IsoDate | null;
  disputeOpenedAt: IsoDate | null;
  disputeReason: string | null;
  walletPaidAmount: number;
  depositAmount: number;
  transferDue: number;
  disputeWindowDays: number;
  releaseAt: IsoDate | null;
}

export function cabinDelivery(id: string, signal?: AbortSignal): Promise<CabinDeliveryState> {
  return http.get(`/cabin/orders/${encodeURIComponent(id)}/delivery`, undefined, { signal });
}

/** «استلمت الكابينة» (SHIPPED or DELIVERED orders). */
export function confirmCabinReceived(id: string): Promise<CabinDeliveryState> {
  return http.post(`/cabin/orders/${encodeURIComponent(id)}/confirm-received`);
}

/** Report a problem: stops the automatic release; Montra reviews it. */
export function disputeCabinOrder(id: string, reason: string): Promise<CabinDeliveryState> {
  return http.post(`/cabin/orders/${encodeURIComponent(id)}/dispute`, { reason });
}

/** Pay (the rest of) the deposit from the wallet. */
export function payCabinDepositFromWallet(
  id: string,
  amount?: number,
  idempotencyKey?: string,
): Promise<{ orderId: string; walletDebited: number; walletPaid: number; transferDue: number; depositConfirmed: boolean; replayed?: boolean }> {
  return http.post(`/cabin/orders/${encodeURIComponent(id)}/pay-from-wallet`, {
    ...(amount ? { amount } : {}),
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });
}

/** «اطلب عروض من مصانع»: a tender draft (category cabin-manufacturing) from a design. */
export function requestCabinFactoryOffers(designId: string, input: { countryCode?: string; deadlineDays?: number } = {}): Promise<{ tenderId: string }> {
  return http.post(`/cabin/designs/${encodeURIComponent(designId)}/factory-offers`, input);
}

export function cabinDesigns(signal?: AbortSignal): Promise<CabinDesign[]> {
  return http.get('/cabin/designs', undefined, { signal });
}

export function deleteCabinDesign(id: string): Promise<unknown> {
  return http.delete(`/cabin/designs/${encodeURIComponent(id)}`);
}

/** Read-only public link token; the web page is `${webUrl}/studio/shared/<token>`. */
export function shareCabinDesign(id: string): Promise<{ token: string }> {
  return http.post(`/cabin/designs/${encodeURIComponent(id)}/share`);
}

/** Turns a saved design into a cabin order (re-priced server-side). */
export function submitCabinDesign(id: string, input: { notes?: string } = {}): Promise<CabinOrder> {
  return http.post(`/cabin/designs/${encodeURIComponent(id)}/submit`, input);
}

/**
 * One-time, 10-minute token for the Cabin Studio WebView (backend
 * cabin/studio-session.ts). The page trades it at POST /auth/exchange for a
 * studio-scoped cookie, so the 30-day session token never enters the page.
 */
export function studioToken(): Promise<{ token: string; expiresIn: number }> {
  return http.post('/cabin/studio-token');
}

export function cabinOrders(signal?: AbortSignal): Promise<CabinOrder[]> {
  return http.get('/cabin/orders', undefined, { signal });
}

export function cabinOrder(id: string, signal?: AbortSignal): Promise<CabinOrder> {
  return http.get(`/cabin/orders/${encodeURIComponent(id)}`, undefined, { signal });
}

export function cabinPaymentDetails(signal?: AbortSignal): Promise<PlatformBankDetails | null> {
  return http.get('/cabin/payment-details', undefined, { signal });
}

/** reference is required for cabin deposits (max 120). Returns the updated order. */
export function submitCabinDepositReceipt(id: string, input: { receiptUrl: string; reference: string }): Promise<CabinOrder> {
  return http.post(`/cabin/orders/${encodeURIComponent(id)}/deposit-receipt`, input);
}

// ============================================================ service requests
// backend/src/service-requests/{service-requests,services-config}.controller.ts, dto/service-request.dto.ts

export type ServiceType = 'NEW_INSTALLATION' | 'REPAIR' | 'MAINTENANCE_CONTRACT' | 'MODERNIZATION';
export type ServiceRequestStatus =
  | 'PENDING_PAYMENT'
  | 'RECEIPT_SUBMITTED'
  | 'PAID'
  | 'SCHEDULED'
  | 'INSPECTED'
  | 'QUOTED'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';
export type ServiceDepositStatus = 'NOT_DUE' | 'PENDING' | 'RECEIPT_SUBMITTED' | 'CONFIRMED';
export type ServiceBuildingType = 'RESIDENTIAL' | 'COMMERCIAL' | 'MEDICAL' | 'HOTEL' | 'OTHER';
export type VisitSlot = 'MORNING' | 'AFTERNOON' | 'EVENING';

export const SERVICE_TYPES: ServiceType[] = ['NEW_INSTALLATION', 'REPAIR', 'MAINTENANCE_CONTRACT', 'MODERNIZATION'];
export const BUILDING_TYPES: ServiceBuildingType[] = ['RESIDENTIAL', 'COMMERCIAL', 'MEDICAL', 'HOTEL', 'OTHER'];
export const VISIT_SLOTS: VisitSlot[] = ['MORNING', 'AFTERNOON', 'EVENING'];
export const MAX_SERVICE_PHOTOS = 8;
/** Customer may cancel only before the inspection fee is confirmed (service-request.state.ts). */
export const SERVICE_CANCELLABLE: ServiceRequestStatus[] = ['PENDING_PAYMENT', 'RECEIPT_SUBMITTED'];

export interface ServicesConfig {
  fees: Record<ServiceType, number>;
  /** Lowest fee across served governorates; null when the type has no coverage. */
  minFees: Record<ServiceType, number | null>;
  depositPercent: number;
  emergencyPhone: string;
}

export interface ServiceCoverageRow {
  sectionId: string;
  name: string;
  nameAr: string | null;
  fee: number;
}

export interface CreateServiceRequestInput {
  type: ServiceType;
  buildingType: ServiceBuildingType;
  floors: number;
  stops?: number;
  capacityKg?: number;
  doorType?: string;
  existingBrand?: string;
  problemDescription?: string;
  /** From uploadImage (max 8). */
  photoUrls?: string[];
  /** Governorate (Section) id from serviceCoverage(); the server resolves the fee. */
  sectionId: string;
  city: string;
  street: string;
  landmark?: string;
  mapUrl?: string;
  contactName: string;
  contactPhone: string;
  altPhone?: string;
  whatsapp?: string;
  /** ISO date. */
  preferredDate?: string;
  preferredSlot?: VisitSlot;
}

export interface ServiceQuoteLine {
  description: string;
  quantity: number;
  unitPrice: number;
  /** Stored as a string (toFixed(2)) in the quote's JSON column. */
  lineTotal: string;
}

export interface ServiceQuote {
  id: string;
  requestId: string;
  lines: ServiceQuoteLine[];
  subtotal: Money;
  inspectionCredit: Money;
  total: Money;
  depositPercent: Money;
  depositAmount: Money;
  validUntil: IsoDate;
  notes: string | null;
  contractMonths: number | null;
  visitsPerMonth: number | null;
  /** Accepting sends the revision on screen; a revised quote answers 409 QUOTE_CHANGED. */
  revision: number;
  acceptedAt: IsoDate | null;
  declinedAt: IsoDate | null;
  declineReason: string | null;
}

export interface ServiceRequest {
  id: string;
  referenceCode: string;
  type: ServiceType;
  status: ServiceRequestStatus;
  buildingType: ServiceBuildingType;
  floors: number;
  stops: number | null;
  capacityKg: number | null;
  doorType: string | null;
  existingBrand: string | null;
  problemDescription: string | null;
  photoUrls: string[] | null;
  governorate: string;
  city: string;
  street: string;
  landmark: string | null;
  mapUrl: string | null;
  contactName: string;
  contactPhone: string;
  preferredDate: IsoDate | null;
  preferredSlot: VisitSlot | null;
  inspectionFee: Money;
  receiptUrl: string | null;
  receiptReference: string | null;
  receiptAt: IsoDate | null;
  receiptRejectedReason: string | null;
  paidAt: IsoDate | null;
  scheduledAt: IsoDate | null;
  engineerName: string | null;
  engineerPhone: string | null;
  reportFindings: string | null;
  reportAttachmentUrls: string[] | null;
  inspectedAt: IsoDate | null;
  depositStatus: ServiceDepositStatus;
  depositAmount: Money | null;
  depositReceiptUrl: string | null;
  depositReference: string | null;
  depositReceiptAt: IsoDate | null;
  depositRejectedReason: string | null;
  depositConfirmedAt: IsoDate | null;
  cancelReason: string | null;
  cancelledAt: IsoDate | null;
  completedAt: IsoDate | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  quote: ServiceQuote | null;
}

export function servicesConfig(signal?: AbortSignal): Promise<ServicesConfig> {
  return http.get('/public/services/config', undefined, { signal, auth: false });
}

/** Governorates served for a type, each with its resolved inspection fee. */
export function serviceCoverage(type: ServiceType, signal?: AbortSignal): Promise<ServiceCoverageRow[]> {
  return http.get('/public/services/coverage', { type }, { signal, auth: false });
}

export function servicePaymentDetails(signal?: AbortSignal): Promise<PlatformBankDetails | null> {
  return http.get('/service-requests/payment-details', undefined, { signal });
}

export function createServiceRequest(input: CreateServiceRequestInput): Promise<ServiceRequest> {
  return http.post('/service-requests', input);
}

export function serviceRequests(signal?: AbortSignal): Promise<ServiceRequest[]> {
  return http.get('/service-requests', undefined, { signal });
}

export function serviceRequest(id: string, signal?: AbortSignal): Promise<ServiceRequest> {
  return http.get(`/service-requests/${encodeURIComponent(id)}`, undefined, { signal });
}

/** Inspection-fee transfer proof. */
export function submitServiceReceipt(id: string, input: ReceiptInput): Promise<ServiceRequest> {
  return http.post(`/service-requests/${encodeURIComponent(id)}/receipt`, input);
}

export function acceptServiceQuote(id: string, revision: number): Promise<ServiceRequest> {
  return http.post(`/service-requests/${encodeURIComponent(id)}/quote/accept`, { revision });
}

export function declineServiceQuote(id: string, reason?: string): Promise<ServiceRequest> {
  return http.post(`/service-requests/${encodeURIComponent(id)}/quote/decline`, { reason: reason || undefined });
}

/** Execution-deposit transfer proof (after accepting the quote). */
export function submitServiceDepositReceipt(id: string, input: ReceiptInput): Promise<ServiceRequest> {
  return http.post(`/service-requests/${encodeURIComponent(id)}/deposit-receipt`, input);
}

export function cancelServiceRequest(id: string): Promise<ServiceRequest> {
  return http.post(`/service-requests/${encodeURIComponent(id)}/cancel`);
}

// ======================================================= maintenance contracts
// backend/src/maintenance/maintenance.controller.ts (CUSTOMER_SUBSCRIPTION_SELECT)

export type MaintenanceStatus = 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'CANCELLED';
export type MaintenanceInvoiceStatus = 'UNPAID' | 'RECEIPT_SUBMITTED' | 'PAID' | 'VOID';
export type MaintenanceVisitStatus = 'SCHEDULED' | 'DONE' | 'MISSED' | 'CANCELLED';

export interface MaintenanceInvoice {
  id: string;
  periodIndex: number;
  periodStart: IsoDate;
  periodEnd: IsoDate;
  amount: Money;
  creditApplied: Money;
  amountDue: Money;
  dueDate: IsoDate;
  status: MaintenanceInvoiceStatus;
  receiptReference: string | null;
  receiptAt: IsoDate | null;
  receiptRejectedReason: string | null;
  paidAt: IsoDate | null;
}

export interface MaintenanceVisit {
  id: string;
  scheduledFor: IsoDate;
  status: MaintenanceVisitStatus;
  technicianName: string | null;
  report: string | null;
  photoUrls: string[] | null;
  completedAt: IsoDate | null;
}

export interface MaintenanceContract {
  id: string;
  referenceCode: string;
  serviceRequestId: string;
  monthlyPrice: Money;
  contractTotal: Money;
  upfrontPaid: Money;
  contractMonths: number;
  visitsPerMonth: number;
  startDate: IsoDate;
  endDate: IsoDate;
  status: MaintenanceStatus;
  autoRenew: boolean;
  governorate: string;
  city: string;
  street: string;
  landmark: string | null;
  pausedAt: IsoDate | null;
  cancelledAt: IsoDate | null;
  cancelReason: string | null;
  createdAt: IsoDate;
  serviceRequest: { referenceCode: string };
  invoices: MaintenanceInvoice[];
  visits: MaintenanceVisit[];
}

export function maintenanceContracts(signal?: AbortSignal): Promise<MaintenanceContract[]> {
  return http.get('/maintenance', undefined, { signal });
}

export function maintenanceContract(id: string, signal?: AbortSignal): Promise<MaintenanceContract> {
  return http.get(`/maintenance/${encodeURIComponent(id)}`, undefined, { signal });
}

export function submitInvoiceReceipt(id: string, invoiceId: string, input: ReceiptInput): Promise<MaintenanceContract> {
  return http.post(`/maintenance/${encodeURIComponent(id)}/invoices/${encodeURIComponent(invoiceId)}/receipt`, input);
}

/** Asks Montra to arrange a renewal (sets autoRenew; an admin follows up). */
export function requestMaintenanceRenewal(id: string): Promise<MaintenanceContract> {
  return http.post(`/maintenance/${encodeURIComponent(id)}/renewal-request`);
}

// ========================================================================= chat
// backend/src/chat/chat.controller.ts, dto/chat-message.dto.ts (guest or signed in)

export const CHAT_TURN_MAX_CHARS = 2000;
export const CHAT_MAX_TURNS = 50;

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface ChatPart {
  itemId: string;
  name: string;
  nameAr: string | null;
  /** 0 when there is no purchasable offer (show "price on request"). */
  price: number;
  inStock: boolean;
  image: string | null;
  category: string | null;
  slug?: string | null;
}

export interface ChatAction {
  type: 'add_to_cart';
  itemId: string;
  price: number;
  quantity: number;
}

export interface RecentProduct {
  name: string;
  slug: string | null;
}

export interface ChatResponse {
  reply: string;
  parts: ChatPart[];
  actions: ChatAction[];
  conversationId: string;
  /** Server summary to send back next turn. */
  summary?: string | null;
  /** How many leading turns of the SENT array the summary now covers. */
  summarizedCount?: number;
  recentProducts?: RecentProduct[];
}

export interface ChatMemoryInput {
  conversationId?: string;
  /** Always sent (null before the first one): it opts in to server summaries. */
  summary: string | null;
  recentProducts?: RecentProduct[];
}

export function sendChatMessage(messages: ChatTurn[], memory: ChatMemoryInput): Promise<ChatResponse> {
  return http.post('/chat/message', {
    messages,
    conversationId: memory.conversationId,
    summary: memory.summary,
    ...(memory.recentProducts?.length ? { recentProducts: memory.recentProducts } : {}),
  });
}

/** A part photo plus optional caption; `history` excludes the new turn. Field name is "image". */
export function sendChatImage(
  image: UploadFile,
  text: string,
  history: ChatTurn[],
  memory: ChatMemoryInput,
): Promise<ChatResponse> {
  const form = new FormData();
  // RN's FormData accepts a { uri, name, type } file part.
  form.append('image', { uri: image.uri, name: image.name, type: image.type } as unknown as Blob);
  form.append('text', text);
  form.append('history', JSON.stringify(history));
  if (memory.conversationId) form.append('conversationId', memory.conversationId);
  // '' = opted in with no summary yet (the server maps '' to null).
  form.append('summary', memory.summary ?? '');
  if (memory.recentProducts?.length) form.append('recentProducts', JSON.stringify(memory.recentProducts));
  return http.post('/chat/image', form, { timeoutMs: 120_000 });
}

// ─────────────────────────────────────────────────────────── price calculator (backend/src/calculator)
// Public. The rate card never leaves the server: /config says which choices
// are priced, /estimate turns one set of choices into a total range (EGP).

export const CALC_TIERS = ['ECONOMY', 'STANDARD', 'PREMIUM'] as const;
export type CalcTier = (typeof CALC_TIERS)[number];
export const CALC_CAPACITIES = [320, 450, 630, 1000] as const;
export type CalcCapacity = (typeof CALC_CAPACITIES)[number];
export const CALC_BUILDINGS = ['RESIDENTIAL', 'VILLA', 'COMMERCIAL', 'HOSPITAL'] as const;
export type CalcBuilding = (typeof CALC_BUILDINGS)[number];
export type CalcDoor = 'SEMI_AUTOMATIC' | 'AUTOMATIC';
export type CalcMachine = 'GEARED' | 'GEARLESS';
/** Persons per capacity (kg), as on the web calculator. */
export const CALC_PERSONS: Record<CalcCapacity, number> = { 320: 4, 450: 6, 630: 8, 1000: 13 };

export type CalculatorConfig =
  | { enabled: false }
  | {
      enabled: true;
      elevatorEnabled: boolean;
      maintenanceEnabled: boolean;
      options: Record<CalcTier, Record<string, { doors: CalcDoor[]; machines: CalcMachine[] }>>;
    };

export type CalculatorQuery =
  | { mode: 'installation'; buildingType: CalcBuilding; floors: number; capacity: CalcCapacity; tier: CalcTier; doorType: CalcDoor; machineType: CalcMachine }
  | { mode: 'maintenance'; buildingType: CalcBuilding; floors: number; tier: CalcTier };

export type CalculatorEstimate =
  | { priced: false }
  | { priced: true; stops: number; low: number; high: number; band?: 'upTo5' | 'from6To10' | 'from11' };

export function calculatorConfig(signal?: AbortSignal): Promise<CalculatorConfig> {
  return http.get('/client/calculator/config', undefined, { signal, auth: false });
}

export function calculatorEstimate(q: CalculatorQuery, signal?: AbortSignal): Promise<CalculatorEstimate> {
  return http.get('/client/calculator/estimate', { ...q }, { signal, auth: false });
}

// ─────────────────────────────────────────────────────────── projects gallery (backend/src/completed-projects)

/** A published completed project (public showcase; Egypt governorates). */
export interface CompletedProject {
  id: string;
  title: string;
  titleAr: string | null;
  governorate: string;
  buildingType: string;
  floors: number;
  elevatorsCount: number | null;
  description: string;
  images: string[];
  completedAt: IsoDate | null;
}

export async function completedProjects(signal?: AbortSignal): Promise<CompletedProject[]> {
  const res = await http.get<{ items?: CompletedProject[] }>('/client/completed-projects', undefined, { signal, auth: false });
  return Array.isArray(res?.items) ? res.items : [];
}

export function completedProject(id: string, signal?: AbortSignal): Promise<CompletedProject> {
  return http.get(`/client/completed-projects/${encodeURIComponent(id)}`, undefined, { signal, auth: false });
}
