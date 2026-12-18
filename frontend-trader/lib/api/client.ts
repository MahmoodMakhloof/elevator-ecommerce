import axios, { AxiosError, AxiosInstance, type AxiosRequestConfig } from "axios";
import type { SaveRow } from "@/lib/quick-edit";
import type { ChatActionResult, ChatResponse, ChatTurn } from "@/lib/chat/types";
import type {
  ApiError,
  AppNotification,
  AuthResponse,
  CabinOffer,
  CabinOptionPriceInput,
  CabinOrder,
  CabinOrderDetail,
  CabinPriceBook,
  CabinPricingInput,
  CabinPricingProfile,
  CabinOrderStatus,
  DeliveryFailureReason,
  ShippingClass,
  SubOrderStatus,
  TraderSubOrder,
} from "../types/index";
import { LOGIN_PATH, shouldRedirectToLogin } from "../auth-redirect";
import type { ReturnStatus, TraderReturn, TraderReturnAction } from "../types/returns";
import type {
  BusinessHome,
  BusinessInboxPage,
  BusinessMe,
  MemberBusiness,
  BusinessMember,
  TeamActivityPage,
  InboxBucket,
  InboxKind,
  TeamRole,
} from "../types/business";
import type { CreateTicketInput, SupportTicket, SupportTicketMessage } from "../types/support";
import type {
  PlatformPaymentDetails,
  Statement,
  TraderInvoiceDetail,
  TraderInvoiceSummary,
  TraderPosition,
} from "../types/balance";

/**
 * Requests used to have no timeout at all (axios default 0 = wait forever), so
 * a stalled API or proxy left checkout, receipt upload and confirmation
 * spinners up indefinitely. Uploads (multipart) get longer for slow mobile
 * links; everything else fails within REQUEST_TIMEOUT_MS and surfaces as a
 * normal network error the page can retry.
 */
const REQUEST_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 180_000;


export type PriceGuardVerdict = "OK" | "WARN" | "REVIEW";

/** Stable per-row Excel import error codes (backend supplier-listings.service). */
export type ImportRowErrorCode =
  | "PRICE_NOT_POSITIVE"
  | "INVALID_STOCK"
  | "DUPLICATE_ROW"
  | "ITEM_NOT_FOUND"
  | "STOCK_CHANGED"
  | "PROCESSING_FAILED";

export interface ImportRowError {
  row: number;
  itemId: string;
  itemName: string;
  code: ImportRowErrorCode;
  message: string;
}

export interface ImportPreviewRow {
  /** 1-based data-row number in the file; the key for edits and unticks. */
  row: number;
  /** The catalog item's photos (Item.images JSON), for the thumbnail. */
  images?: unknown;
  item_id: string;
  item_name: string;
  supplier_price: number;
  stock: number;
  change?: "NEW" | "UPDATE";
  current_price?: number | null;
  current_stock?: number | null;
  verdict?: PriceGuardVerdict;
  deviationPct?: number | null;
  referencePrice?: number | null;
  basis?: string;
  /** English fallback; prefer errorCode. */
  error?: string;
  errorCode?: ImportRowErrorCode;
}

export interface ImportPreview {
  dryRun: true;
  total: number;
  rows: ImportPreviewRow[];
  summary: {
    ok: number;
    warn: number;
    review: number;
    errors: number;
    /** Rows identical to the current listing (left out of `rows`). */
    unchanged: number;
    /** Rows with an empty price — items the supplier doesn't sell. */
    skipped: number;
    excluded: number;
  };
}

/** What the supplier changed in the preview, applied on top of the file. */
export interface ImportEdits {
  /** Row numbers to leave out. */
  exclude?: number[];
  /** Edited price/stock per row number. */
  overrides?: Record<number, { supplierPrice?: number; stock?: number }>;
}

export interface ImportResult {
  created: number;
  updated: number;
  flagged: number;
  unchanged: number;
  skipped: number;
  excluded: number;
  errors: string[];
  rowErrors?: ImportRowError[];
}

function importForm(file: File, edits?: ImportEdits): FormData {
  const formData = new FormData();
  formData.append("file", file);
  if (edits?.exclude?.length) formData.append("exclude", JSON.stringify(edits.exclude));
  if (edits?.overrides && Object.keys(edits.overrides).length > 0) {
    formData.append("overrides", JSON.stringify(edits.overrides));
  }
  return formData;
}

export interface ListingPriceHistoryEntry {
  id: string;
  source: string;
  oldPrice: number | null;
  newPrice: number;
  deviationPct: number | null;
  verdict: PriceGuardVerdict;
  createdAt: string;
}

/** `GET /trader/whatsapp` — the signed-in portal user's WhatsApp link. */
export interface TraderWhatsAppStatus {
  /** Channel switched on by the admin AND the Montra number is connected. */
  available: boolean;
  montraNumber: string | null;
  linked: boolean;
  phone: string | null;
  notify: boolean;
  linkedAt: string | null;
}

/** `POST /trader/whatsapp/link-code` — one-time code the trader sends us. */
export interface TraderWhatsAppLinkCode {
  code: string;
  expiresAt: string;
  waLink: string;
}

// Use server-side API_URL for SSR, fallback to client-side NEXT_PUBLIC_API_URL
const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4422/api/v1";

export type DeclineReason = "OUT_OF_STOCK" | "NOT_MY_CATEGORY" | "PRICE_UNKNOWN" | "OTHER";
export type TraderDealOutcome = "SOLD" | "NOT_SOLD";

class ApiClient {
  private client: AxiosInstance;
  /** Business a delegated team member acts for (sent as X-Business-Id); null for owners. */
  private businessId: string | null = null;

  constructor() {
    // Every caller is a client component that fetches in effects/handlers, so
    // requests always run in the browser; no Node https agent is needed.
    this.client = axios.create({
      baseURL: API_URL,
      timeout: REQUEST_TIMEOUT_MS,
      headers: {
        "Content-Type": "application/json",
        // All three Montra apps share one API host, so they share one cookie
        // jar. This tells the API to read (and write) the trader dashboard's
        // own session cookie — without it, signing into the admin panel
        // replaced this session and every request came back 403.
        "X-Montra-App": "trader",
      },
      withCredentials: true,
    });
    this.client.interceptors.request.use((config) => {
      if (this.businessId) config.headers.set("X-Business-Id", this.businessId);
      if (typeof FormData !== "undefined" && config.data instanceof FormData && config.timeout === REQUEST_TIMEOUT_MS) {
        config.timeout = UPLOAD_TIMEOUT_MS;
      }
      return config;
    });

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError<ApiError>) => {
        if (
          typeof window !== "undefined" &&
          shouldRedirectToLogin(
            error.response?.status,
            window.location.pathname,
            error.config?.url,
          )
        ) {
          window.location.href = LOGIN_PATH;
        }
        return Promise.reject(error);
      }
    );
  }

  async login(data: { email: string; password: string }) {
    const response = await this.client.post("/auth/login", data);
    return response.data;
  }

  async logout() {
    const response = await this.client.post("/auth/logout", {});
    return response.data;
  }

  // No registerTrader here: supplier and manufacturer accounts are created by
  // an admin, and /auth/register-trader is admin-only. Kept out deliberately so
  // a future page cannot reintroduce self-signup by reaching for the client.

  async getCurrentUser() {
    const response = await this.client.get("/auth/me");
    return response.data;
  }

  async getProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    traderId?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
    isFeatured?: boolean;
    isActive?: boolean;
  }) {
    const response = await this.client.get("/supplier/listings", { params });
    return response.data;
  }

  async getProduct(id: string) {
    const response = await this.client.get(`/supplier/listings/${id}`);
    return response.data;
  }

  async createProduct(data: FormData | Record<string, unknown>) {
    const response = await this.client.post("/supplier/listings", data, {
      headers:
        data instanceof FormData
          ? {
              "Content-Type": undefined, // the browser sets multipart/form-data with its boundary
            }
          : {
              "Content-Type": "application/json",
            },
    });
    return response.data;
  }

  async updateProduct(
    id: string,
    data: FormData | Partial<Record<string, unknown>>
  ) {
    const response = await this.client.patch(`/supplier/listings/${id}`, data, {
      headers:
        data instanceof FormData
          ? {
              "Content-Type": undefined, // the browser sets multipart/form-data with its boundary
            }
          : {
              "Content-Type": "application/json",
            },
    });
    return response.data;
  }

  async deleteProduct(id: string) {
    const response = await this.client.delete(`/supplier/listings/${id}`);
    return response.data;
  }

  async getCategories(includeChildren: boolean = true) {
    const endpoint = includeChildren ? "/categories" : "/categories/flat";
    const response = await this.client.get(endpoint);
    return response.data;
  }

  async getParentCategories() {
    const response = await this.client.get("/categories/parents");
    return response.data;
  }

  async getMyTraderProfile() {
    const response = await this.client.get("/traders/me");
    return response.data;
  }

  async getMyAnalytics(days?: number) {
    const params = days ? { days: days.toString() } : {};
    const response = await this.client.get("/traders/me/analytics", { params });
    return response.data;
  }

  /** Public site settings; the portal only reads `market.mode` (managed vs open market). */
  async getPublicSiteConfig(): Promise<import("@/lib/market-mode").SiteConfigMarket> {
    const response = await this.client.get("/public/site-config");
    return response.data;
  }

  /** Sections the admin has closed for the pilot (public, cached by the API). */
  async getPilotScope(): Promise<unknown> {
    const response = await this.client.get("/public/pilot");
    return response.data;
  }

  async getMyBalance() {
    const response = await this.client.get("/traders/me/balance");
    return response.data;
  }

  async getMyBalanceBreakdown() {
    const response = await this.client.get("/traders/me/balance/breakdown");
    return response.data;
  }

  async updateTraderProfile(data: {
    companyName?: string;
    description?: string;
    descriptionAr?: string;
    commercialRecord?: string;
    taxId?: string;
    address?: string;
    city?: string;
    governorate?: string;
    phone?: string;
    logo?: string;
    pickupSectionId?: string;
    /** docs/API_V2.md §4; null clears. */
    openingHours?: import("@/lib/opening-hours").OpeningHours | null;
  }) {
    const response = await this.client.patch("/traders/me", data);
    return response.data;
  }

  /**
   * PATCH /auth/me. `currentPassword` is required by the backend only when
   * `email` changes — send it only then.
   */
  async updateUserProfile(data: {
    name?: string;
    email?: string;
    phone?: string;
    currentPassword?: string;
  }) {
    const response = await this.client.patch("/auth/me", data);
    return response.data;
  }

  async changePassword(data: { currentPassword: string; newPassword: string }) {
    const response = await this.client.patch("/auth/change-password", data);
    return response.data;
  }

  async forgotPassword(email: string) {
    const response = await this.client.post("/auth/forgot-password", { email });
    return response.data;
  }

  async resetPassword(token: string, newPassword: string) {
    const response = await this.client.post("/auth/reset-password", {
      token,
      newPassword,
    });
    return response.data;
  }

  // Deprecated: Traders should not see orders, only SubOrders
  async getOrders() {
    console.warn("getOrders() is deprecated for traders. Use getAcceptedSubOrders() instead.");
    return [];
  }

  // Deprecated: Traders should not see orders, only SubOrders
  async getOrder(id: string) {
    console.warn("getOrder() is deprecated for traders. Use getSubOrder() instead.");
    throw new Error("Traders cannot view orders. Use SubOrders instead.");
  }

  // Deprecated: PATCH /orders/:id/status is admin-only. Cancelling the parent
  // order cancels EVERY supplier's sub-order and releases their stock, and
  // DELIVERED marks it paid and accrues commission — none of which a single
  // supplier may decide. Traders move their own shipment with
  // updateSubOrderStatus(), which is scoped to their assignment.
  async updateOrderStatus(_id: string, _status: string): Promise<never> {
    console.warn(
      "updateOrderStatus() is not available to traders. Use updateSubOrderStatus() instead.",
    );
    throw new Error(
      "Traders cannot change an order's status. Use updateSubOrderStatus() instead.",
    );
  }

  // Invoice methods
  // Notifications (backend: src/notifications/notifications.controller.ts)
  /** Newest first, capped at 100 by the backend. */
  async getNotifications(unreadOnly?: boolean): Promise<AppNotification[]> {
    const params = unreadOnly ? { unreadOnly: "true" } : {};
    const response = await this.client.get("/notifications", { params });
    const data = response.data;
    return Array.isArray(data) ? data : (data?.notifications ?? []);
  }

  async getUnreadNotificationsCount(): Promise<{ count: number }> {
    const response = await this.client.get("/notifications/unread-count");
    return response.data;
  }

  async markNotificationAsRead(id: string) {
    const response = await this.client.patch(`/notifications/${id}/read`);
    return response.data;
  }

  async markAllNotificationsAsRead() {
    const response = await this.client.patch("/notifications/mark-all-read");
    return response.data;
  }

  // Support ticket methods
  async createTicket(data: CreateTicketInput): Promise<SupportTicket> {
    const response = await this.client.post("/support/tickets", data);
    return response.data;
  }

  async getTickets(): Promise<SupportTicket[]> {
    const response = await this.client.get("/support/tickets");
    return Array.isArray(response.data) ? response.data : [];
  }

  async getTicket(id: string): Promise<SupportTicket> {
    const response = await this.client.get(`/support/tickets/${id}`);
    return response.data;
  }

  /** Conversation, oldest first. */
  async getTicketMessages(id: string): Promise<SupportTicketMessage[]> {
    const response = await this.client.get(`/support/tickets/${id}/messages`);
    return Array.isArray(response.data) ? response.data : [];
  }

  /**
   * Reply (up to 5000 chars) with up to 4 photo URLs from /upload/image; text
   * may be empty when photos are attached. 400 when the ticket is CLOSED.
   */
  async addTicketMessage(id: string, body: string, attachments: string[] = []): Promise<SupportTicketMessage> {
    const response = await this.client.post(`/support/tickets/${id}/messages`, {
      body,
      ...(attachments.length ? { attachments } : {}),
    });
    return response.data;
  }

  async uploadImage(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post("/upload/image", formData, {
      headers: {
        "Content-Type": undefined,
      },
    });
    return response.data;
  }

  // Item Requests methods (supplier proposes new catalog items)
  async getMyItemRequests() {
    const response = await this.client.get("/item-requests/mine");
    return response.data;
  }

  /** At least one of name / nameAr is required. */
  async createItemRequest(data: {
    name?: string;
    nameAr?: string;
    description?: string;
    descriptionAr?: string;
    categoryId: string;
    categoryNote?: string;
    brand?: string;
    images?: string[];
    /** Optional: my price (store currency); with `stock`, approval also creates my listing. */
    price?: number;
    /** Optional: pieces in stock for that listing. */
    stock?: number;
  }) {
    const response = await this.client.post("/item-requests", data);
    return response.data;
  }

  async cancelItemRequest(id: string) {
    const response = await this.client.patch(`/item-requests/${id}/cancel`);
    return response.data;
  }

  async getSimilarItems(q: string) {
    const response = await this.client.get("/item-requests/similar", {
      params: { q },
    });
    return response.data;
  }

  // Commission quote: banded platform commission + supplier net for a price

  // Supplier Listings methods
  async getListings() {
    const response = await this.client.get("/supplier/listings");
    return response.data;
  }

  async getAvailableItemsForListing() {
    const response = await this.client.get(
      "/supplier/listings/available-items"
    );
    return response.data;
  }

  async getListing(id: string) {
    const response = await this.client.get(`/supplier/listings/${id}`);
    return response.data;
  }

  async createListing(data: {
    itemId: string;
    supplierPrice: number;
    stock: number;
    leadTimeDays: number;
    status?: string;
  }) {
    const response = await this.client.post("/supplier/listings", data);
    return response.data;
  }

  async updateListing(
    id: string,
    data: {
      supplierPrice?: number;
      stock?: number;
      leadTimeDays?: number;
      status?: string;
      /** Stock value the form loaded; the backend answers 409 if it moved since. */
      expectedStock?: number;
    }
  ) {
    const response = await this.client.patch(`/supplier/listings/${id}`, data);
    return response.data;
  }

  async deleteListing(id: string) {
    const response = await this.client.delete(`/supplier/listings/${id}`);
    return response.data;
  }

  async exportListingsToExcel(): Promise<Blob> {
    const response = await this.client.get("/supplier/listings/export/excel", {
      responseType: "blob",
    });
    return response.data;
  }

  // Every catalog item in one sheet (id, Arabic name, price, stock) to price in bulk
  async exportCatalogToExcel(): Promise<Blob> {
    const response = await this.client.get("/supplier/listings/export/catalog", {
      responseType: "blob",
    });
    return response.data;
  }

  async importListingsFromExcel(file: File, edits?: ImportEdits) {
    const response = await this.client.post(
      "/supplier/listings/upload/excel",
      importForm(file, edits),
      {
        headers: {
          "Content-Type": undefined, // the browser sets multipart/form-data with its boundary
        },
      }
    );
    return response.data as ImportResult;
  }

  // Dry run: preview the price-guard verdicts for an Excel file without writing
  async previewListingsImport(file: File, edits?: ImportEdits) {
    const response = await this.client.post(
      "/supplier/listings/upload/excel?dryRun=true",
      importForm(file, edits),
      {
        headers: {
          "Content-Type": undefined, // the browser sets multipart/form-data with its boundary
        },
      }
    );
    return response.data as ImportPreview;
  }

  // Quick edit: the on-page price/stock grid, checked like an Excel import.
  // One request per batch (see QUICK_EDIT_BATCH); row numbers are per batch.
  async previewQuickEdit(rows: SaveRow[]) {
    const response = await this.client.post("/supplier/listings/bulk?dryRun=true", { rows });
    return response.data as ImportPreview;
  }

  async saveQuickEdit(rows: SaveRow[]) {
    const response = await this.client.post("/supplier/listings/bulk", { rows });
    return response.data as ImportResult;
  }

  // Price audit trail for one of the supplier's own listings
  async getListingPriceHistory(id: string) {
    const response = await this.client.get(
      `/supplier/listings/${id}/price-history`
    );
    return response.data as ListingPriceHistoryEntry[];
  }

  // Items methods (to get available items for listing)
  async getItems() {
    const response = await this.client.get("/client/items");
    return response.data;
  }

  async getItem(id: string) {
    const response = await this.client.get(`/client/items/${id}`);
    return response.data;
  }

  // Supplier orders (SubOrders, trader view — no customer prices or margin).
  // Errors (including 500s) propagate so pages can render <ErrorState />.
  async getTraderSubOrders(status?: SubOrderStatus): Promise<TraderSubOrder[]> {
    const params = status ? { status } : {};
    const response = await this.client.get("/sub-orders/trader", { params });
    return Array.isArray(response.data) ? response.data : [];
  }

  async getSubOrder(subOrderId: string): Promise<TraderSubOrder> {
    const response = await this.client.get(`/sub-orders/${subOrderId}`);
    return response.data;
  }

  /** ASSIGNED/ACCEPTED → SHIPPED (with shipment size), SHIPPED → DELIVERED. 409 if it changed meanwhile. */
  async updateSubOrderStatus(subOrderId: string, status: "SHIPPED" | "DELIVERED", shippingClass?: ShippingClass) {
    const response = await this.client.patch(`/sub-orders/${subOrderId}/status`, {
      status,
      ...(shippingClass ? { shippingClass } : {}),
    });
    return response.data;
  }

  async getShippingQuotes(subOrderId: string): Promise<{ suggestedClass: ShippingClass; quotes: Array<{ shippingClass: ShippingClass; cost: number }> }> {
    const response = await this.client.get(`/sub-orders/${subOrderId}/shipping-quotes`);
    return response.data;
  }

  /** SHIPPED / DELIVERY_FAILED only. */
  async repickDeliveryFee(subOrderId: string, shippingClass: ShippingClass) {
    const response = await this.client.patch(`/sub-orders/${subOrderId}/delivery-fee`, { shippingClass });
    return response.data;
  }

  /** SHIPPED only. `notes` is required by the API when reason is OTHER. */
  async reportDeliveryFailure(subOrderId: string, reason: DeliveryFailureReason, notes?: string) {
    const response = await this.client.post(`/sub-orders/${subOrderId}/delivery-failed`, {
      reason,
      ...(notes ? { notes } : {}),
    });
    return response.data;
  }

  /** Creates the delivery note if needed and returns its printable HTML. */
  async generateSubOrderDeliveryNote(subOrderId: string): Promise<{ html?: string }> {
    const response = await this.client.post(`/sub-orders/${subOrderId}/delivery-note/generate`);
    return response.data;
  }

  async getSubOrderDeliveryNoteHTML(subOrderId: string): Promise<string> {
    const response = await this.client.get(`/sub-orders/${subOrderId}/delivery-note/html`);
    return response.data.html || response.data;
  }

  async getSubOrderDetailsHTML(subOrderId: string): Promise<string> {
    const response = await this.client.get(`/sub-orders/${subOrderId}/order-details-html`);
    return response.data.html || response.data;
  }

  // Business account: unified inbox + team (docs/BUSINESS_ACCOUNT.md)
  async getBusinessInbox(params: { page?: number; limit?: number; status?: InboxBucket; kind?: InboxKind } = {}): Promise<BusinessInboxPage> {
    const response = await this.client.get("/business/inbox", { params });
    return response.data;
  }

  async getBusinessInboxCounts(): Promise<Record<InboxBucket | "all", number>> {
    const response = await this.client.get("/business/inbox/counts");
    return response.data;
  }

  /** GET /business/home (docs/API_V2.md §5): chip counts + kind × status matrix, same numbers as the inbox. */
  async getBusinessHome(): Promise<BusinessHome> {
    const response = await this.client.get("/business/home");
    return response.data;
  }

  /** GET /business/me: my role (OWNER / SALES / ACCOUNTS) and the business's capabilities. */
  async getBusinessMe(): Promise<BusinessMe> {
    const response = await this.client.get("/business/me");
    return response.data;
  }

  /** Act for this business on every call (team members); null = the account's own business. */
  setBusinessId(id: string | null) {
    this.businessId = id;
  }

  /** The business a team member acts for (null for owners): other axios instances send it too. */
  getBusinessId(): string | null {
    return this.businessId;
  }

  /** GET /business-invitations/access: businesses I may act for as a team member, most recent first. */
  async getBusinessAccess(): Promise<MemberBusiness[]> {
    const response = await this.client.get("/business-invitations/access");
    return Array.isArray(response.data?.memberships) ? response.data.memberships : [];
  }

  async getBusinessTeam(): Promise<BusinessMember[]> {
    const response = await this.client.get("/business/team");
    return Array.isArray(response.data) ? response.data : [];
  }

  /** GET /business/team/activity (owner only): what team members did for the business, newest first. */
  async getTeamActivity(page = 1, limit = 20): Promise<TeamActivityPage> {
    const response = await this.client.get("/business/team/activity", { params: { page, limit } });
    const d = response.data ?? {};
    return { items: Array.isArray(d.items) ? d.items : [], total: Number(d.total) || 0, page: Number(d.page) || page, limit: Number(d.limit) || limit };
  }

  async inviteBusinessMember(data: { phone: string; role: TeamRole }): Promise<BusinessMember> {
    const response = await this.client.post("/business/team/invite", data);
    return response.data;
  }

  async changeBusinessMemberRole(memberId: string, role: TeamRole): Promise<BusinessMember> {
    const response = await this.client.patch(`/business/team/${memberId}`, { role });
    return response.data;
  }

  async removeBusinessMember(memberId: string): Promise<BusinessMember> {
    const response = await this.client.delete(`/business/team/${memberId}`);
    return response.data;
  }

  // Returns methods (supplier view: own lines at own prices only)
  async getTraderReturns(status?: ReturnStatus): Promise<TraderReturn[]> {
    const params = status ? { status } : {};
    const response = await this.client.get("/returns/trader", { params });
    return Array.isArray(response.data) ? response.data : [];
  }

  async getReturn(id: string): Promise<TraderReturn> {
    const response = await this.client.get(`/returns/${id}`);
    return response.data;
  }

  /**
   * Supplier transitions only: REQUESTED→UNDER_REVIEW/APPROVED/REJECTED,
   * UNDER_REVIEW→APPROVED/REJECTED, APPROVED→PROCESSING. 403 for anything
   * reserved to the platform; 409 if the return moved meanwhile.
   */
  async updateReturnStatus(
    id: string,
    data: { status: TraderReturnAction; notes?: string },
  ): Promise<TraderReturn> {
    const response = await this.client.patch(`/returns/${id}/status`, data);
    return response.data;
  }

  // Financial Transfer methods
  // Financial transfer methods removed - use ledger entries instead

  // Sections methods (for trader to manage their service areas)
  async getMySections() {
    const response = await this.client.get("/traders/me/sections");
    return response.data;
  }

  async updateMySections(sectionIds: string[]) {
    const response = await this.client.post("/traders/me/sections", { sectionIds });
    return response.data;
  }

  async toggleMySection(sectionId: string) {
    const response = await this.client.patch(`/traders/me/sections/${sectionId}/toggle`);
    return response.data;
  }

  /**
   * Delivery zones from the geo API (docs/GEOGRAPHY.md): one per region, `id`
   * is the zone (legacy section) id used for pickup and coverage.
   */
  async getDeliveryZones(country = "EG"): Promise<
    Array<{ id: string; regionId: string | null; name: string; nameAr?: string | null; countryCode: string; ordersEnabled: boolean; isActive: boolean }>
  > {
    const response = await this.client.get("/geo/delivery-zones", { params: { country } });
    return response.data;
  }

  // DEPRECATED: use getDeliveryZones (geo API). Get all available sections (for selection)
  async getSections(countryId?: string) {
    const params = countryId ? { countryId } : {};
    const response = await this.client.get("/sections", { params });
    return response.data;
  }

  /** Currency, VAT, payment methods of a country (GET /geo/countries/:code/commerce). */
  async getCountryCommerce(code: string): Promise<{ code: string; currency: string; currencyDecimals: number }> {
    const response = await this.client.get(`/geo/countries/${encodeURIComponent(code)}/commerce`);
    return response.data;
  }

  async getCountries() {
    const response = await this.client.get("/sections/countries/all");
    return response.data;
  }

  // ─────────────── Account with the platform (both audiences) ───────────────
  // backend: src/commissions/trader-commission.controller.ts. Margin-free.

  /** What I owe / am owed, credit usage, unpaid invoices, latest statement lines. */
  async getMyPosition(): Promise<TraderPosition> {
    return (await this.client.get("/trader/commissions/position")).data;
  }

  /** Statement lines, newest first. */
  async getMyStatement(page = 1, limit = 20): Promise<Statement> {
    return (await this.client.get("/trader/commissions/statement", { params: { page, limit } })).data;
  }

  async getMyCommissionInvoices(): Promise<TraderInvoiceSummary[]> {
    return (await this.client.get("/trader/commissions/invoices")).data;
  }

  async getMyCommissionInvoice(id: string): Promise<TraderInvoiceDetail> {
    return (await this.client.get(`/trader/commissions/invoices/${id}`)).data;
  }

  /** «سدّد المستحقات»: amount, held money, pending payment for one invoice. */
  async getDuesPayOptions(id: string): Promise<DuesPayOptions> {
    return (await this.client.get(`/trader/commissions/invoices/${id}/pay-options`)).data;
  }

  /** Private receipt upload (served to the owner and finance only). */
  async uploadReceipt(file: File): Promise<{ url: string }> {
    const formData = new FormData();
    formData.append("file", file);
    return (await this.client.post("/upload/receipt", formData, { headers: { "Content-Type": undefined } })).data;
  }

  /** Transfer receipt for one invoice; finance confirms it in admin. */
  async payDuesByTransfer(id: string, input: { receiptUrl: string; reference?: string }) {
    return (await this.client.post(`/trader/commissions/invoices/${id}/pay`, input)).data;
  }

  /** Close one invoice against money the platform holds for this account. */
  async payDuesFromHeld(id: string) {
    return (await this.client.post(`/trader/commissions/invoices/${id}/pay-from-held`)).data;
  }

  async downloadMyCommissionInvoicePdf(id: string): Promise<Blob> {
    return (await this.client.get(`/trader/commissions/invoices/${id}/pdf`, { responseType: "blob" })).data;
  }

  /**
   * Where to transfer money to the platform. `null` until an admin fills the
   * account in — the caller shows its empty state rather than half an account.
   */
  async getPlatformPaymentDetails(): Promise<PlatformPaymentDetails | null> {
    // An unconfigured account comes back as an empty body, which axios hands
    // over as "" — not null — so check for a real object.
    const data = (await this.client.get("/platform/payment-details")).data;
    return data && typeof data === "object" ? (data as PlatformPaymentDetails) : null;
  }

  // Generic HTTP methods for flexibility
  async get(url: string, config?: AxiosRequestConfig) {
    const response = await this.client.get(url, config);
    return response.data;
  }

  async post(url: string, data?: unknown, config?: AxiosRequestConfig) {
    const response = await this.client.post(url, data, config);
    return response.data;
  }

  async patch(url: string, data?: unknown, config?: AxiosRequestConfig) {
    const response = await this.client.patch(url, data, config);
    return response.data;
  }

  async delete(url: string, config?: AxiosRequestConfig) {
    const response = await this.client.delete(url, config);
    return response.data;
  }

  // ─────────────── Cabin factory (CABIN_MANUFACTURER) ───────────────
  // The per-factory materials/floors/door-styles catalog is retired (writes are
  // 410 Gone): the platform owns the catalog and factories only price it.

  /** My price for every standard option; unpriced ones come back price: null. */
  async getCabinPriceBook(): Promise<CabinPriceBook> {
    return (await this.client.get("/cabin/manufacturer/price-book")).data;
  }
  /** Offered rows need price > 0; switching an option off sends isOffered: false. */
  async saveCabinPrices(prices: CabinOptionPriceInput[]): Promise<{ saved: number }> {
    return (await this.client.put("/cabin/manufacturer/price-book", { prices })).data;
  }

  /** Base rates, size range and capacity. null until saved once. */
  async getCabinPricing(): Promise<CabinPricingProfile | null> {
    return (await this.client.get("/cabin/manufacturer/pricing")).data || null;
  }
  async upsertCabinPricing(data: CabinPricingInput): Promise<CabinPricingProfile> {
    return (await this.client.put("/cabin/manufacturer/pricing", data)).data;
  }

  /** Jobs offered to me and waiting on my answer. */
  async getOfferedCabinOrders(): Promise<CabinOffer[]> {
    return (await this.client.get("/cabin/manufacturer/orders/offered")).data;
  }
  /** 400 = offer expired; 409 = blocked / at capacity / pricing switched off. */
  async acceptCabinOrder(id: string): Promise<CabinOrderDetail> {
    return (await this.client.patch(`/cabin/manufacturer/orders/${id}/accept`)).data;
  }
  async rejectCabinOrder(id: string, reason: string): Promise<{ ok: boolean }> {
    return (await this.client.patch(`/cabin/manufacturer/orders/${id}/reject`, { reason })).data;
  }

  async getCabinOrders(status?: CabinOrderStatus): Promise<CabinOrder[]> {
    return (await this.client.get("/cabin/manufacturer/orders", { params: status ? { status } : {} })).data;
  }
  async getCabinOrder(id: string): Promise<CabinOrderDetail> {
    return (await this.client.get(`/cabin/manufacturer/orders/${id}`)).data;
  }
  // ── WhatsApp notifications (link my WhatsApp, toggle, unlink) ──
  async getWhatsAppStatus(): Promise<TraderWhatsAppStatus> {
    return (await this.client.get("/trader/whatsapp")).data;
  }
  async createWhatsAppLinkCode(): Promise<TraderWhatsAppLinkCode> {
    return (await this.client.post("/trader/whatsapp/link-code")).data;
  }
  async setWhatsAppNotify(notify: boolean): Promise<TraderWhatsAppStatus> {
    return (await this.client.patch("/trader/whatsapp", { notify })).data;
  }
  async unlinkWhatsApp() {
    return (await this.client.delete("/trader/whatsapp")).data;
  }

  /** Cancelling always refunds the customer's deposit and costs reliability points. */
  async updateCabinOrderStatus(
    id: string,
    status: CabinOrderStatus,
    cancellationReason?: string,
    /** SHIPPED only (optional): the factory's note and the expected arrival (YYYY-MM-DD). */
    shipping?: { shippingNote?: string; shippingEta?: string },
  ): Promise<CabinOrder> {
    return (await this.client.patch(`/cabin/manufacturer/orders/${id}/status`, { status, cancellationReason, ...(status === "SHIPPED" ? shipping ?? {} : {}) })).data;
  }

  // ── Open market (part requests answered with offers) ──────────────────────

  /** One page (limit ≤ 50 on the server) with `total` and optional per-tab `counts`. */
  async getMarketInbox(tab: "new" | "offered" | "closed" | "history", page = 1, limit?: number) {
    return (await this.client.get("/trader/market/requests", { params: limit ? { tab, page, limit } : { tab, page } })).data;
  }

  async getMarketStats(): Promise<import("@/lib/market").MarketStats> {
    return (await this.client.get("/trader/market/stats")).data;
  }

  /** The monthly performance report (growth item 6): this month or last month. */
  async getMarketReport(period: "current" | "previous"): Promise<import("@/lib/market").TraderMonthReport | null> {
    const data = (await this.client.get("/trader/market/stats", { params: { period } })).data;
    return data?.month ?? null;
  }

  /** Receive the monthly summary message (WhatsApp / email / in-app) or not. */
  async setMonthlyReport(enabled: boolean): Promise<{ monthlyReportOptOut: boolean }> {
    return (await this.client.put("/trader/market/monthly-report", { enabled })).data;
  }

  /** Profit switch: phase, usage meter (shown when phase ≠ OPEN), subscription price and history. */
  async getMarketPlan(): Promise<import("@/lib/market").TraderMarketPlan> {
    return (await this.client.get("/trader/market/plan")).data;
  }

  async subscribeMarket(months: number, method: "WALLET" | "BANK_TRANSFER") {
    return (await this.client.post("/trader/market/subscription", { months, method })).data;
  }

  async submitMarketReceipt(subscriptionId: string, proofImageUrl: string) {
    return (await this.client.post(`/trader/market/subscription/${encodeURIComponent(subscriptionId)}/receipt`, { proofImageUrl })).data;
  }

  async cancelMarketSubscription(subscriptionId: string) {
    return (await this.client.post(`/trader/market/subscription/${encodeURIComponent(subscriptionId)}/cancel`)).data;
  }

  // «ظهور مميز» (growth item 8): GET answers { enabled: false } while the feature is off.
  async getMarketFeatured(): Promise<import("@/lib/market").TraderFeaturedPlan> {
    return (await this.client.get("/trader/market/featured")).data;
  }

  async buyFeatured(categoryId: string, months: number, method: "WALLET" | "BANK_TRANSFER") {
    return (await this.client.post("/trader/market/featured", { categoryId, months, method })).data;
  }

  async submitFeaturedReceipt(id: string, proofImageUrl: string) {
    return (await this.client.post(`/trader/market/featured/${encodeURIComponent(id)}/receipt`, { proofImageUrl })).data;
  }

  async cancelFeatured(id: string) {
    return (await this.client.post(`/trader/market/featured/${encodeURIComponent(id)}/cancel`)).data;
  }

  // «فواتير مونترا» (backend/src/platform-charges): invoices for paid services, owner only.
  async getPlatformCharges(): Promise<import("@/lib/charges").ChargesResponse> {
    return (await this.client.get("/me/platform-charges")).data;
  }

  async payChargeFromWallet(id: string) {
    return (await this.client.post(`/me/platform-charges/${encodeURIComponent(id)}/pay-wallet`)).data;
  }

  async submitChargeReceipt(id: string, proofImageUrl: string) {
    return (await this.client.post(`/me/platform-charges/${encodeURIComponent(id)}/receipt`, { proofImageUrl })).data;
  }

  async cancelCharge(id: string) {
    return (await this.client.post(`/me/platform-charges/${encodeURIComponent(id)}/cancel`)).data;
  }

  async requestUsedFeatured(listingId: string) {
    return (await this.client.post("/me/platform-charges/used-featured", { listingId })).data;
  }

  async getMarketRequest(id: string) {
    return (await this.client.get(`/trader/market/requests/${encodeURIComponent(id)}`)).data;
  }

  async submitMarketOffer(
    id: string,
    data: {
      /** @deprecated Legacy several prices per part: no longer sent (a single-part request is one line). */
      options?: Array<{ label?: string; price: number }>;
      /** Per-line prices for any subset of lines (a single-part request is one line). */
      lines?: Array<{ line: number; unitPrice: number; alternative?: boolean; note?: string; leadTimeDays?: number }>;
      /** Defaults to the sum of priced lines; may be lower, never higher. */
      total?: number;
      attachments?: string[];
      isAgent?: boolean;
      origin?: string;
      warrantyMonths?: number;
      deliveryDays?: number;
      note?: string;
      validUntil?: string;
      /** v2 «سعر PRO»: send only when the request has `proPriceAllowed`. */
      proPrice?: boolean;
    },
  ) {
    return (await this.client.put(`/trader/market/requests/${encodeURIComponent(id)}/offer`, data)).data;
  }

  /** Managed market: invoices sent in the chat. The customer pays Montra, never the trader. */
  marketInvoices = {
    get: async (id: string): Promise<import("@/lib/market-chat/invoice").TraderInvoice> =>
      (await this.client.get(`/market/chat/invoices/${encodeURIComponent(id)}`)).data,
    issue: async (threadId: string, input: import("@/lib/market-chat/invoice").InvoiceInput) =>
      (await this.client.post(`/market/chat/threads/${encodeURIComponent(threadId)}/invoices`, input)).data,
    withdraw: async (id: string) => (await this.client.post(`/market/chat/invoices/${encodeURIComponent(id)}/withdraw`)).data,
    ship: async (id: string, input: { note?: string; photos?: string[] }) =>
      (await this.client.post(`/market/chat/invoices/${encodeURIComponent(id)}/ship`, input)).data,
  };

  /** Managed market: the real-time chat with the customer (the same routes the storefront uses). */
  marketChat: import("@/lib/market-chat/types").ChatApi = {
    threads: async (params) => (await this.client.get("/market/chat/threads", { params })).data,
    unread: async () => (await this.client.get("/market/chat/unread")).data,
    openThread: async (offerId) => (await this.client.post(`/market/chat/offers/${encodeURIComponent(offerId)}/thread`)).data,
    thread: async (id) => (await this.client.get(`/market/chat/threads/${encodeURIComponent(id)}`)).data,
    history: async (id, before) => (await this.client.get(`/market/chat/threads/${encodeURIComponent(id)}/messages`, { params: before ? { before } : {} })).data,
    send: async (id, input) => (await this.client.post(`/market/chat/threads/${encodeURIComponent(id)}/messages`, input)).data,
    read: async (id) => (await this.client.post(`/market/chat/threads/${encodeURIComponent(id)}/read`)).data,
    uploadPhoto: async (file) => {
      const formData = new FormData();
      formData.append("file", file);
      return (await this.client.post("/market/files/photo", formData, { headers: { "Content-Type": undefined } })).data;
    },
  };

  /** A private file for an offer (Excel/CSV/PDF/Word/images, 10 MB). */
  async uploadMarketFile(file: File): Promise<import("@/lib/market").MarketFileRef> {
    const formData = new FormData();
    formData.append("file", file, file.name);
    return (await this.client.post("/market/files", formData, { headers: { "Content-Type": undefined } })).data;
  }

  /** Opens a private market file through a 5-minute plain link (the browser cannot send the token). */
  async openMarketFile(url: string): Promise<void> {
    const name = url.slice(url.lastIndexOf("/") + 1);
    const w = typeof window !== "undefined" ? window.open("", "_blank") : null;
    if (w) w.opener = null;
    let link: { path: string };
    try {
      link = (await this.client.post(`/market/files/${encodeURIComponent(name)}/link`)).data;
    } catch (err) {
      w?.close();
      throw err;
    }
    const base = String(this.client.defaults.baseURL ?? "").replace(/\/+$/, "");
    if (w) w.location.href = `${base}${link.path}`;
    else window.location.assign(`${base}${link.path}`);
  }

  async withdrawMarketOffer(id: string) {
    return (await this.client.delete(`/trader/market/requests/${encodeURIComponent(id)}/offer`)).data;
  }

  /** Report a request sent to me, or its customer (POST /market/reports). */
  async reportMarket(input: MarketReportInput): Promise<{ id: string; status: string }> {
    return (await this.client.post("/market/reports", input)).data;
  }

  /** «غير متاح»: hides the request; the reason (and an OTHER note) feeds supply analytics. */
  async declineMarketRequest(id: string, why?: { reason: DeclineReason; note?: string }) {
    return (await this.client.post(`/trader/market/requests/${encodeURIComponent(id)}/decline`, why ?? {})).data;
  }

  /** «هل تمت الصفقة؟» on an offer a customer revealed (from 48 h after the reveal; 400 DEAL_REPORT_TOO_SOON before). */
  async reportTraderDeal(offerId: string, input: { outcome: TraderDealOutcome; amount?: number }): Promise<{ offerId: string; outcome: TraderDealOutcome; amount: number | null; currency: string | null }> {
    return (await this.client.post(`/trader/market/offers/${encodeURIComponent(offerId)}/deal`, input)).data;
  }

  /** «تعذّر التوفير»: the assigned supplier cannot source this sub-order (ASSIGNED only). */
  async cannotSourceSubOrder(id: string, reason: string): Promise<{ subOrderId: string; reassigned: boolean; needsSourcing: boolean }> {
    return (await this.client.post(`/sub-orders/${encodeURIComponent(id)}/cannot-source`, { reason })).data;
  }

  async getMarketCategories(): Promise<Array<{ id: string; name: string; nameAr: string | null; parentId: string | null }>> {
    return (await this.client.get("/trader/market/categories")).data;
  }

  async setMarketCategories(categoryIds: string[]) {
    return (await this.client.put("/trader/market/categories", { categoryIds })).data;
  }

  async getMarketCountries(): Promise<{ home: string | null; exportsTo: string[] }> {
    return (await this.client.get("/trader/market/countries")).data;
  }

  async setMarketCountries(countryCodes: string[]) {
    return (await this.client.put("/trader/market/countries", { countryCodes })).data;
  }

  async requestPhoneOtp(phone: string, countryCode: string, channel?: "whatsapp" | "sms") {
    return (await this.client.post("/auth/otp/request", channel ? { phone, countryCode, channel } : { phone, countryCode })).data as {
      sent: true;
      resendInSeconds: number;
      expiresInSeconds?: number;
      channel?: "whatsapp" | "sms";
      smsAvailable?: boolean;
    };
  }

  /**
   * Sign in with a phone and its WhatsApp code (POST /auth/otp/verify, the app's sign-in).
   * `audience: business`: an unknown number gets 404 instead of a new customer account.
   * Web client: the session goes in the httpOnly cookie; the body carries the user.
   */
  async verifyPhoneOtp(input: { phone: string; countryCode: string; code: string; locale?: string }) {
    return (await this.client.post("/auth/otp/verify", { ...input, audience: "business" })).data as AuthResponse;
  }

  // ── Account deletion (self-service; backend: auth.controller me/deletion) ──

  async getAccountDeletionPreview() {
    return (await this.client.get("/auth/me/deletion")).data as {
      canDelete: boolean;
      confirmWith: "otp" | "password";
      phone: string | null;
      issues: Array<{ code: string; severity: "BLOCK" | "WARN"; count: number; message: string }>;
    };
  }

  async sendAccountDeletionCode(channel?: "whatsapp" | "sms") {
    return (await this.client.post("/auth/me/deletion/code", channel ? { channel } : {})).data as {
      sent: true;
      resendInSeconds: number;
      channel?: "whatsapp" | "sms";
      smsAvailable?: boolean;
    };
  }

  /** Phone accounts confirm with `code`, email-only accounts with `password`. Clears the session cookie. */
  async deleteMyAccount(input: { code?: string; password?: string }) {
    return (await this.client.post("/auth/me/delete", input)).data as { deleted: true };
  }

  async linkLoginPhone(phone: string, countryCode: string, code: string) {
    return (await this.client.post("/auth/otp/link", { phone, countryCode, code })).data as { linked: true; phone: string };
  }

  async getGeoCountries(all = true): Promise<Array<{ code: string; nameAr: string; nameEn: string; dialCode: string; currency: string; currencyDecimals: number; isEnabled: boolean }>> {
    return (await this.client.get("/geo/countries", { params: all ? { all: "true" } : {} })).data;
  }

  // ── «مساعد مونترا» (backend/src/chat): acts for this business; members send X-Business-Id ──

  async sendChatMessage(messages: ChatTurn[], conversationId: string | undefined, locale: "ar" | "en"): Promise<ChatResponse> {
    return (await this.client.post("/chat/message", { messages, conversationId, locale }, { timeout: 90_000 })).data;
  }

  /** «تأكيد» on an assistant confirm card: the only way such an action runs. */
  async confirmChatAction(actionId: string): Promise<ChatActionResult> {
    return (await this.client.post(`/chat/actions/${encodeURIComponent(actionId)}/confirm`)).data;
  }

  /** «إلغاء» on an assistant confirm card. */
  async cancelChatAction(actionId: string): Promise<ChatActionResult> {
    return (await this.client.post(`/chat/actions/${encodeURIComponent(actionId)}/cancel`)).data;
  }
}

export const API_BASE_URL = API_URL;
export const apiClient = new ApiClient();

/** POST /market/reports body (trader side: REQUEST or CUSTOMER, anchored on a request). */
export interface MarketReportInput {
  targetType: "OFFER" | "TRADER" | "REQUEST" | "CUSTOMER";
  reason: "SPAM" | "MISLEADING" | "ABUSIVE" | "FRAUD" | "NO_RESPONSE" | "PROHIBITED" | "OTHER";
  note?: string;
  offerId?: string;
  requestId?: string;
  traderId?: string;
}


/** GET /trader/commissions/invoices/:id/pay-options */
export interface DuesPayOptions {
  invoiceId: string;
  invoiceNumber: string;
  status: string;
  amount: number;
  payable: boolean;
  heldForYou: number;
  canPayFromHeld: boolean;
  pendingPayment: { id: string; status: string; amount: number; createdAt: string } | null;
  lastRejection: { reason: string | null; at: string | null } | null;
}
