import axios, { AxiosError, AxiosInstance } from "axios";
import { ApiError, CabinOrder } from "../types/index";
import { LOGIN_PATH, shouldRedirectToLogin } from "../auth-redirect";

export type PriceGuardVerdict = "OK" | "WARN" | "REVIEW";

export interface ImportPreviewRow {
  item_id: string;
  item_name: string;
  supplier_price: number;
  stock: number;
  current_price?: number | null;
  verdict?: PriceGuardVerdict;
  deviationPct?: number | null;
  referencePrice?: number | null;
  basis?: string;
  error?: string;
}

export interface ImportPreview {
  dryRun: true;
  total: number;
  rows: ImportPreviewRow[];
  summary: { ok: number; warn: number; review: number; errors: number };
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

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    // SSR against a self-signed local backend needs relaxed TLS, but
    // production must always verify certificates.
    let httpsAgent = undefined;
    if (typeof window === "undefined" && process.env.NODE_ENV !== "production") {
      try {
        const https = require("https");
        httpsAgent = new https.Agent({ rejectUnauthorized: false });
      } catch (error) {
        // https module not available, continue without it
        console.warn("https module not available, continuing without httpsAgent");
      }
    }

    this.client = axios.create({
      baseURL: API_URL,
      headers: {
        "Content-Type": "application/json",
        // All three Montra apps share one API host, so they share one cookie
        // jar. This tells the API to read (and write) the trader dashboard's
        // own session cookie — without it, signing into the admin panel
        // replaced this session and every request came back 403.
        "X-Montra-App": "trader",
      },
      ...(httpsAgent && { httpsAgent }),
      withCredentials: true,
    });

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError<ApiError>) => {
        if (
          typeof window !== "undefined" &&
          shouldRedirectToLogin(error.response?.status, window.location.pathname)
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
              "Content-Type": "multipart/form-data",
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
              "Content-Type": "multipart/form-data",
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
  }) {
    const response = await this.client.patch("/traders/me", data);
    return response.data;
  }

  async updateUserProfile(data: {
    name?: string;
    email?: string;
    phone?: string;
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

  async confirmCashPayment(orderId: string, amount: number) {
    const response = await this.client.post(`/payments/confirm-cash/${orderId}`, {
      amount,
    });
    return response.data;
  }

  // Invoice methods
  async getInvoices() {
    const response = await this.client.get("/invoices");
    return response.data;
  }

  async getInvoice(invoiceId: string) {
    const response = await this.client.get(`/invoices/${invoiceId}`);
    return response.data;
  }

  async getInvoiceHTML(invoiceId: string) {
    const response = await this.client.get(`/invoices/${invoiceId}/html`);
    return response.data;
  }

  async sendInvoiceToCustomer(invoiceId: string) {
    const response = await this.client.post(`/invoices/${invoiceId}/send`);
    return response.data;
  }

  async getOrderInvoice(orderId: string) {
    // Get invoices for the order
    const invoices = await this.getInvoices();
    const orderInvoice = invoices.find((inv: any) => inv.order?.id === orderId || inv.orderId === orderId);
    return orderInvoice;
  }

  // Notifications methods
  async getNotifications(unreadOnly?: boolean) {
    const params = unreadOnly ? { unreadOnly: "true" } : {};
    const response = await this.client.get("/notifications", { params });
    return response.data;
  }

  async getUnreadNotificationsCount() {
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
  async createTicket(data: {
    title: string;
    message: string;
    category?: string;
    attachments?: string;
  }) {
    const response = await this.client.post("/support/tickets", data);
    return response.data;
  }

  async getTickets() {
    const response = await this.client.get("/support/tickets");
    return response.data;
  }

  async getTicket(id: string) {
    const response = await this.client.get(`/support/tickets/${id}`);
    return response.data;
  }

  async updateTicketStatus(id: string, status: string) {
    const response = await this.client.patch(`/support/tickets/${id}/status`, {
      status,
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

  async createItemRequest(data: {
    name: string;
    nameAr?: string;
    description?: string;
    descriptionAr?: string;
    categoryId: string;
    categoryNote?: string;
    brand?: string;
    images?: string[];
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

  async importListingsFromExcel(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post(
      "/supplier/listings/upload/excel",
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      }
    );
    return response.data as {
      created: number;
      updated: number;
      flagged: number;
      errors: string[];
    };
  }

  // Dry run: preview the price-guard verdicts for an Excel file without writing
  async previewListingsImport(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post(
      "/supplier/listings/upload/excel?dryRun=true",
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      }
    );
    return response.data as ImportPreview;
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

  // Supplier Orders methods (assignment workflow)
  // Note: getPendingAssignments now uses SubOrders endpoint
  async getPendingAssignments(params?: { page?: number; limit?: number }) {
    try {
      const response = await this.client.get("/supplier/orders/pending", {
        params,
      });
      return response.data;
    } catch (error: any) {
      // If endpoint returns 500 (e.g., Prisma client not regenerated), return empty array
      if (error.response?.status === 500) {
        console.warn("SubOrders endpoint returned 500, returning empty array. Prisma client may need regeneration.");
        return [];
      }
      throw error;
    }
  }

  async getAssignmentHistory(params?: {
    page?: number;
    limit?: number;
    status?: string;
  }) {
    const response = await this.client.get("/supplier/orders/history", {
      params,
    });
    return response.data;
  }

  // SubOrder methods (new system)
  async getPendingSubOrders() {
    // Alias for getPendingAssignments for clarity
    return this.getPendingAssignments();
  }

  async getAcceptedSubOrders() {
    try {
      const response = await this.client.get("/sub-orders/trader/accepted");
      return response.data;
    } catch (error: any) {
      // If endpoint returns 500, return empty array
      if (error.response?.status === 500) {
        console.warn("Accepted SubOrders endpoint returned 500, returning empty array.");
        return [];
      }
      throw error;
    }
  }

  async getTraderSubOrders(status?: string) {
    try {
      const params = status ? { status } : {};
      const response = await this.client.get("/sub-orders/trader", { params });
      return response.data;
    } catch (error: any) {
      // If endpoint returns 500, return empty array
      if (error.response?.status === 500) {
        console.warn("Trader SubOrders endpoint returned 500, returning empty array.");
        return [];
      }
      throw error;
    }
  }

  async getSubOrder(subOrderId: string) {
    const response = await this.client.get(`/sub-orders/${subOrderId}`);
    return response.data;
  }

  // DEPRECATED: Accept/reject endpoints removed - assignments are now automatic
  // Suborders are automatically accepted when stock is available
  async acceptSubOrder(subOrderId: string) {
    throw new Error("Accept endpoint is no longer available. Assignments are now automatic.");
  }

  async rejectSubOrder(subOrderId: string, reason: string) {
    throw new Error("Reject endpoint is no longer available. Traders cannot reject orders if stock is available.");
  }

  async updateSubOrderStatus(subOrderId: string, status: "SHIPPED" | "DELIVERED" | "CASH_RECEIVED", shippingClass?: string) {
    const response = await this.client.patch(`/sub-orders/${subOrderId}/status`, { status, shippingClass });
    return response.data;
  }

  async getSubOrderInvoice(subOrderId: string, type?: 'client' | 'supplier') {
    const params = type ? `?type=${type}` : '';
    const response = await this.client.get(`/sub-orders/${subOrderId}/invoice${params}`);
    return response.data;
  }

  async getSubOrderClientInvoice(subOrderId: string) {
    return this.getSubOrderInvoice(subOrderId, 'client');
  }

  async getSubOrderSupplierInvoice(subOrderId: string) {
    return this.getSubOrderInvoice(subOrderId, 'supplier');
  }

  async generateSubOrderInvoice(subOrderId: string) {
    // DEPRECATED: Manual invoice generation removed - invoices are auto-created on payment
    throw new Error("Manual invoice generation is no longer supported. Invoices are automatically created on payment confirmation.");
  }

  async getSubOrderDeliveryNote(subOrderId: string) {
    const response = await this.client.get(`/sub-orders/${subOrderId}/delivery-note`);
    return response.data;
  }

  async getSubOrderDeliveryNoteHTML(subOrderId: string) {
    const response = await this.client.get(`/sub-orders/${subOrderId}/delivery-note/html`);
    return response.data.html || response.data;
  }

  async generateSubOrderDeliveryNote(subOrderId: string) {
    const response = await this.client.post(`/sub-orders/${subOrderId}/delivery-note/generate`);
    return response.data;
  }

  async getSubOrderDetailsHTML(subOrderId: string) {
    const response = await this.client.get(`/sub-orders/${subOrderId}/order-details-html`);
    return response.data.html || response.data;
  }

  // DEPRECATED: Payment is now automatically logged when status becomes DELIVERED
  async confirmCashPaymentForSubOrder(subOrderId: string) {
    const response = await this.client.post(`/sub-orders/${subOrderId}/confirm-cash-payment`);
    return response.data;
  }

  async reportDeliveryFailure(subOrderId: string, reason: string, notes?: string) {
    const response = await this.client.post(`/sub-orders/${subOrderId}/delivery-failed`, {
      reason,
      notes,
    });
    return response.data;
  }

  async rescheduleFailedDelivery(subOrderId: string, newDeliveryDate?: Date, notes?: string) {
    const response = await this.client.post(`/sub-orders/${subOrderId}/reschedule`, {
      newDeliveryDate,
      notes,
    });
    return response.data;
  }

  // DEPRECATED: Legacy methods - accept/reject no longer available
  async acceptAssignment(assignmentId: string) {
    throw new Error("Accept assignment is no longer available. Assignments are now automatic.");
  }

  async rejectAssignment(assignmentId: string, reason?: string) {
    throw new Error("Reject assignment is no longer available. Traders cannot reject orders if stock is available.");
  }

  // Returns methods
  async getTraderReturns(status?: string) {
    const params = status ? { status } : {};
    const response = await this.client.get("/returns/trader", { params });
    return response.data;
  }

  async getReturn(id: string) {
    const response = await this.client.get(`/returns/${id}`);
    return response.data;
  }

  async updateReturnStatus(id: string, data: { status: string; notes?: string }) {
    const response = await this.client.patch(`/returns/${id}/status`, data);
    return response.data;
  }

  // Trader Payout methods
  async getMyPayoutBalance() {
    // Get trader profile first to get traderId
    const profile = await this.getMyTraderProfile();
    if (!profile?.id) {
      throw new Error("Trader profile not found");
    }
    const response = await this.client.get(`/payments/traders/${profile.id}/balance`);
    return response.data;
  }

  async getMyPayouts() {
    // Get trader profile first to get traderId
    const profile = await this.getMyTraderProfile();
    if (!profile?.id) {
      throw new Error("Trader profile not found");
    }
    const response = await this.client.get(`/payments/traders/${profile.id}/payouts`);
    return response.data;
  }

  async requestPayout(amount: number, notes?: string) {
    // Get trader profile first to get traderId
    const profile = await this.getMyTraderProfile();
    if (!profile?.id) {
      throw new Error("Trader profile not found");
    }
    const response = await this.client.post(`/payments/traders/${profile.id}/payouts/request`, {
      amount,
      notes,
    });
    return response.data;
  }

  async confirmPayout(paymentId: string) {
    const response = await this.client.post(`/payments/payouts/${paymentId}/confirm`);
    return response.data;
  }

  async getPayoutInvoice(paymentId: string) {
    const response = await this.client.get(`/payments/payouts/${paymentId}/invoice`);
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

  // Get all available sections (for selection)
  async getSections(countryId?: string) {
    const params = countryId ? { countryId } : {};
    const response = await this.client.get("/sections", { params });
    return response.data;
  }

  async getCountries() {
    const response = await this.client.get("/sections/countries/all");
    return response.data;
  }

  // Project Order methods
  async getProjectOrder(id: string) {
    const response = await this.client.get(`/trader/project-orders/${id}`);
    return response.data;
  }

  async updateProjectOrderStatus(id: string, status: string) {
    const response = await this.client.patch(`/trader/project-orders/${id}/status`, { status });
    return response.data;
  }

  async reportProjectOrderDeliveryFailure(id: string, reason: string, notes?: string) {
    const response = await this.client.post(`/trader/project-orders/${id}/delivery-failure`, {
      reason,
      notes,
    });
    return response.data;
  }

  async getProjectOrderInvoiceHTML(id: string) {
    const response = await this.client.get(`/trader/project-orders/${id}/invoice-html`);
    return response.data.html || response.data;
  }

  async getProjectOrderDeliveryNoteHTML(id: string) {
    const response = await this.client.get(`/trader/project-orders/${id}/delivery-note-html`);
    return response.data.html || response.data;
  }

  async generateProjectOrderDeliveryNote(id: string) {
    const response = await this.client.post(`/trader/project-orders/${id}/delivery-note`);
    return response.data;
  }

  // Commission methods
  async getMyCommissionRecords(startDate?: string, endDate?: string) {
    const params: any = {};
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    const response = await this.client.get("/trader/commissions/records", { params });
    return response.data;
  }

  async getMyCommissionBalance() {
    const response = await this.client.get("/trader/commissions/balance");
    return response.data;
  }

  /** Signed ledger movements, newest first (ACCRUED, PAID, DEPOSIT_PAYABLE, PAYOUT, …). */
  async getMyLedgerEntries(limit = 50) {
    const response = await this.client.get("/trader/commissions/ledger-entries", {
      params: { limit },
    });
    return response.data;
  }

  async getMyCommissionLedger(year?: string, month?: string, limit?: number) {
    const params: any = {};
    if (year) params.year = year;
    if (month) params.month = month;
    if (limit) params.limit = limit;
    const response = await this.client.get("/trader/commissions/ledger", { params });
    return response.data;
  }

  // Generic HTTP methods for flexibility
  async get(url: string, config?: any) {
    const response = await this.client.get(url, config);
    return response.data;
  }

  async post(url: string, data?: any, config?: any) {
    const response = await this.client.post(url, data, config);
    return response.data;
  }

  async patch(url: string, data?: any, config?: any) {
    const response = await this.client.patch(url, data, config);
    return response.data;
  }

  async delete(url: string, config?: any) {
    const response = await this.client.delete(url, config);
    return response.data;
  }

  // ─────────────── Cabin manufacturer (Design Your Cabin) ───────────────
  async getCabinMaterials() {
    return (await this.client.get("/cabin/manufacturer/materials")).data;
  }
  async createCabinMaterial(data: any) {
    return (await this.client.post("/cabin/manufacturer/materials", data)).data;
  }
  async updateCabinMaterial(id: string, data: any) {
    return (await this.client.patch(`/cabin/manufacturer/materials/${id}`, data)).data;
  }
  async deleteCabinMaterial(id: string) {
    return (await this.client.delete(`/cabin/manufacturer/materials/${id}`)).data;
  }

  async getCabinFloors() {
    return (await this.client.get("/cabin/manufacturer/floors")).data;
  }
  async createCabinFloor(data: any) {
    return (await this.client.post("/cabin/manufacturer/floors", data)).data;
  }
  async updateCabinFloor(id: string, data: any) {
    return (await this.client.patch(`/cabin/manufacturer/floors/${id}`, data)).data;
  }
  async deleteCabinFloor(id: string) {
    return (await this.client.delete(`/cabin/manufacturer/floors/${id}`)).data;
  }

  async getCabinDoorStyles() {
    return (await this.client.get("/cabin/manufacturer/door-styles")).data;
  }
  async createCabinDoorStyle(data: any) {
    return (await this.client.post("/cabin/manufacturer/door-styles", data)).data;
  }
  async updateCabinDoorStyle(id: string, data: any) {
    return (await this.client.patch(`/cabin/manufacturer/door-styles/${id}`, data)).data;
  }
  async deleteCabinDoorStyle(id: string) {
    return (await this.client.delete(`/cabin/manufacturer/door-styles/${id}`)).data;
  }

  // ── Price book: my prices against the admin-owned standard catalog ──
  async getCabinPriceBook() {
    return (await this.client.get("/cabin/manufacturer/price-book")).data;
  }
  async saveCabinPrices(prices: any[]) {
    return (await this.client.put("/cabin/manufacturer/price-book", { prices })).data;
  }

  // ── Orders offered to me, awaiting accept or decline ──
  async getOfferedCabinOrders() {
    return (await this.client.get("/cabin/manufacturer/orders/offered")).data;
  }
  async acceptCabinOrder(id: string) {
    return (await this.client.patch(`/cabin/manufacturer/orders/${id}/accept`)).data;
  }
  async rejectCabinOrder(id: string, reason: string) {
    return (await this.client.patch(`/cabin/manufacturer/orders/${id}/reject`, { reason })).data;
  }

  async getCabinPricing() {
    return (await this.client.get("/cabin/manufacturer/pricing")).data;
  }
  async upsertCabinPricing(data: any) {
    return (await this.client.put("/cabin/manufacturer/pricing", data)).data;
  }

  async getCabinOrders(status?: string): Promise<CabinOrder[]> {
    return (await this.client.get("/cabin/manufacturer/orders", { params: status ? { status } : {} })).data;
  }
  async getCabinOrder(id: string): Promise<CabinOrder> {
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

  async updateCabinOrderStatus(id: string, status: string, cancellationReason?: string): Promise<CabinOrder> {
    return (await this.client.patch(`/cabin/manufacturer/orders/${id}/status`, { status, cancellationReason })).data;
  }
}

export const apiClient = new ApiClient();
