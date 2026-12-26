import type { ReferralMe } from "@/lib/referral/types";
import { attributionPayload } from "@/lib/attribution/capture";
import axios, { AxiosError, AxiosInstance } from "axios";
import { trackEvent, trackLead } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import type {
  ApiError,
  CartLineAvailability,
  Project,
  CreateProjectPayload,
  LoyaltyProfile,
  PaymentOptions,
} from "@/lib/types";
import type {
  CabinCatalog,
  CabinModel,
  CabinDesignInput,
  CabinQuote,
  CabinDesign,
  CabinOrder,
  CabinPaymentDetails,
  ElevatorTypeProfile,
  CabinStyle,
  SharedCabinDesign,
} from "@/lib/cabin/types";
import type { EstimateResponse } from "@/lib/calculator/types";
import type { BomEstimate, BomPreviewLine, GuestBomLine, TenderPrefill } from "@/lib/projects/bom-tool";
import type { ChatTurn, ChatResponse, ChatActionResult, ChatAgentContext, RecentProduct } from "@/lib/chat/types";
import type { MaintenanceSubscription } from "@/lib/maintenance/types";
import type {
  ServicesConfig,
  ServiceRequest,
  ServiceCoverageRow,
  ServiceType,
  CreateServiceRequestInput,
} from "@/lib/services/types";
import type { PartnerApplicationInput, PartnerApplicationResult } from "@/lib/join/application";
import type { ChatApi } from "@/lib/market-chat/types";
import type {
  Country,
  CreatePartRequestInput,
  CreateBatchRequestInput,
  CreateBatchRequestResult,
  RequestBatch,
  MarketFileRef,
  MyVerification,
  Paged,
  PartRequestDetail,
  PartRequestSummary,
  UpdatePartRequestInput,
  ProType,
  Region,
  TraderContact,
} from "@/lib/market/types";

/**
 * Requests used to have no timeout at all (axios default 0 = wait forever), so
 * a stalled API or proxy left checkout, receipt upload and confirmation
 * spinners up indefinitely. Uploads (multipart) get longer for slow mobile
 * links; everything else fails within REQUEST_TIMEOUT_MS and surfaces as a
 * normal network error the page can retry.
 */
const REQUEST_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 120_000;


// Use server-side API_URL for SSR, fallback to client-side NEXT_PUBLIC_API_URL
const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4422/api/v1";

/** What a person says they are at sign-up (User.declaredRole, unverified). */
export type DeclaredRole = "TECHNICIAN" | "COMPANY" | "OWNER";

export type WithdrawalMethod = "BANK_TRANSFER" | "INSTAPAY" | "MOBILE_WALLET";
export interface WalletWithdrawal {
  id: string;
  amount: number;
  currency: string;
  method: WithdrawalMethod;
  accountDetails: string;
  status: "PENDING" | "PAID" | "REJECTED";
  reference: string | null;
  rejectReason: string | null;
  paidAt: string | null;
  processedAt: string | null;
  createdAt: string;
}

export type PendingAnswerType = "MARKET_DEAL" | "JOB_DEAL" | "PROFILE_DEAL" | "USED_DEAL" | "RATE_TRADER" | "RATE_PROVIDER" | "RATE_TENDER";
export interface PendingAnswer {
  type: PendingAnswerType;
  /** The id the answer endpoint takes (request, job, reveal, offer or tender id). */
  id: string;
  title: string;
  /** Web path of the page that answers it. */
  link: string;
  dueAt: string;
  context?: Record<string, string>;
}
export interface PendingAnswers {
  items: PendingAnswer[];
  total: number;
  counts: Record<PendingAnswerType, number>;
}

export interface OtpRequestResult {
  sent: true;
  expiresInSeconds: number;
  resendInSeconds: number;
  /** Where the code went (older APIs omit it: WhatsApp). */
  channel?: "whatsapp" | "sms";
  /** SMS can be offered after the cooldown. */
  smsAvailable?: boolean;
}

export interface AccountDeletionIssue {
  code: string;
  severity: "BLOCK" | "WARN";
  count: number;
  message: string;
}

export interface AccountDeletionPreview {
  canDelete: boolean;
  confirmWith: "otp" | "password";
  phone: string | null;
  issues: AccountDeletionIssue[];
}

/**
 * `isInMontraApp()` (lib/studio/app-bridge.ts) without importing that
 * client-only module: this client also runs during SSR.
 */
function inMontraAppWebView(): boolean {
  return typeof window !== "undefined" && !!(window as { __MONTRA_APP__?: unknown }).__MONTRA_APP__;
}

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    // SSR against a self-signed local backend needs relaxed TLS, but browser
    // bundles must not pull in node's https module and production must always
    // verify certificates.
    let httpsAgent: unknown;
    if (typeof window === "undefined" && process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const https = require("https");
      httpsAgent = new https.Agent({ rejectUnauthorized: false });
    }

    this.client = axios.create({
      baseURL: API_URL,
      timeout: REQUEST_TIMEOUT_MS,
      headers: {
        "Content-Type": "application/json",
        // All three Montra apps share one API host, so they share one cookie
        // jar. This tells the API to read (and write) the storefront's own
        // session cookie, leaving the dashboards' sessions untouched.
        "X-Montra-App": "client",
      },
      ...(httpsAgent ? { httpsAgent } : {}),
      withCredentials: true,
    });
    this.client.interceptors.request.use((config) => {
      if (typeof FormData !== "undefined" && config.data instanceof FormData && config.timeout === REQUEST_TIMEOUT_MS) {
        config.timeout = UPLOAD_TIMEOUT_MS;
      }
      return config;
    });

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError<ApiError>) => {
        // /auth/me is how every page asks "is anyone signed in?". For an
        // anonymous visitor its 401 is the expected answer, and redirecting on
        // it would bounce people off the homepage. Pages that need a session
        // redirect themselves once the store says the visitor is anonymous.
        const url = error.config?.url ?? "";
        // A used or expired sign-in link says so on its own page (app/enter).
        const isSessionProbe = url.endsWith("/auth/me") || url.endsWith("/auth/link/consume");
        // Inside the Montra app (the Cabin Studio WebView) the session is a
        // studio-scoped cookie that only authenticates /cabin/* and GET
        // /auth/me (backend cabin/studio-session.ts): any other route answers
        // 401 although the customer IS signed in. A full-page jump to /login
        // there is caught by the app as "the studio refused your session"
        // (and remounts the WebView), so in the app a 401 is just an error for
        // the caller; flows that really need a session ask the app natively
        // (lib/studio/app-bridge.ts, `auth-required`).
        if (error.response?.status === 401 && !isSessionProbe && !inMontraAppWebView()) {
          // Unauthorized - redirect to login, preserving the current location
          // so the user returns here after login. The access token lives in an
          // httpOnly cookie and is cleared by the backend logout endpoint.
          if (typeof window !== "undefined") {
            if (!window.location.pathname.startsWith("/login")) {
              const current =
                window.location.pathname + window.location.search;
              window.location.href = `/login?redirect=${encodeURIComponent(current)}`;
            }
          }
        }
        return Promise.reject(error);
      }
    );
  }

  // Auth methods
  async login(data: { email: string; password: string }) {
    const response = await this.client.post("/auth/login", data);
    return response.data;
  }

  async logout() {
    const response = await this.client.post("/auth/logout", {});
    return response.data;
  }

  async getNotifications(unreadOnly?: boolean) {
    return (await this.client.get('/notifications', { params: unreadOnly ? { unreadOnly: 'true' } : {} })).data;
  }
  async getUnreadNotifications(): Promise<{ count: number }> {
    return (await this.client.get('/notifications/unread-count')).data;
  }
  async markNotificationAsRead(id: string) {
    return (await this.client.patch(`/notifications/${id}/read`)).data;
  }
  async markAllNotificationsAsRead() {
    return (await this.client.patch('/notifications/mark-all-read')).data;
  }
  async getSavedAddresses(): Promise<Array<{ id: string; label: string; street: string; city: string; governorate: string; phone?: string; zipCode?: string; isDefault: boolean }>> {
    return (await this.client.get('/users/addresses')).data;
  }
  async saveAddress(data: { label: string; street: string; city: string; governorate: string; regionId?: string; phone?: string; zipCode?: string; isDefault?: boolean }) {
    return (await this.client.post('/users/addresses', data)).data;
  }
  async deleteSavedAddress(id: string) {
    return (await this.client.delete(`/users/addresses/${id}`)).data;
  }

  async register(data: {
    name: string;
    email: string;
    password: string;
    phone: string;
  }) {
    const response = await this.client.post("/auth/register", data);
    return response.data;
  }

  async registerTrader(data: {
    name: string;
    email: string;
    password: string;
    phone: string;
    companyName: string;
    description?: string;
    commercialRecord?: string;
    taxId?: string;
    address?: string;
    city?: string;
    governorate?: string;
  }) {
    const response = await this.client.post("/auth/register-trader", data);
    return response.data;
  }

  /** The one-time sign-in link the WhatsApp bot sent (app/enter): sets the session cookie, returns the page to open. */
  async consumeLoginLink(token: string): Promise<{ user: { id: string }; path: string }> {
    return (await this.client.post("/auth/link/consume", { token })).data;
  }

  async getCurrentUser() {
    const response = await this.client.get("/auth/me");
    return response.data;
  }

  async updateUserProfile(data: {
    name?: string;
    email?: string;
    phone?: string;
    /** What the user says they are (unverified); null clears it. */
    declaredRole?: DeclaredRole | null;
  }) {
    const response = await this.client.patch("/auth/me", data);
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

  // Item methods (new system with pricing engine)
  async getItems(params?: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    /** Choices of that category («italian,10-hp»): only the products that answer to every one. */
    facet?: string;
    /** Only products with purchasable stock. Decided server-side over the
     *  whole catalogue — a client-side tick only ever saw the loaded page. */
    inStock?: boolean;
    /** Omit for the recommended (buyable + selling first) order. */
    sort?: "recommended" | "newest";
    /** Exactly these ids (comma-separated, ≤ 50): re-price a server-rendered
     *  grid for the signed-in account (lib/catalog/use-pro-prices.ts). */
    ids?: string;
  }) {
    // Sent with the session cookie: a verified pro gets pro prices
    // (optional auth server-side; the response is then Cache-Control private).
    const response = await this.client.get("/client/items", { params });
    return response.data;
  }

  async getItem(id: string) {
    const response = await this.client.get(`/client/items/${id}`);
    return response.data;
  }

  /**
   * Live stock for the cart lines. The cart lives in localStorage, so its stock
   * figures can be days old by the time the customer checks out — this is what
   * lets the cart flag a sold-out line before the order is rejected.
   */
  async checkCartAvailability(
    items: Array<{ itemId: string; quantity: number }>
  ): Promise<{ items: CartLineAvailability[] }> {
    const response = await this.client.post("/client/items/availability", {
      items,
    });
    return response.data;
  }

  async sendChatMessage(
    messages: ChatTurn[],
    conversationId?: string,
    memory?: { summary: string | null; recentProducts: RecentProduct[] },
    agent?: ChatAgentContext,
  ): Promise<ChatResponse> {
    // `summary` is always present (null before the first one): it is how the
    // server knows this caller speaks the memory protocol and may summarize.
    const res = await this.client.post("/chat/message", {
      messages,
      conversationId,
      summary: memory?.summary ?? null,
      ...(memory?.recentProducts?.length ? { recentProducts: memory.recentProducts } : {}),
      ...(agent?.locale ? { locale: agent.locale } : {}),
      ...(agent?.cart?.length ? { cart: agent.cart.slice(0, 50) } : {}),
    });
    return res.data;
  }

  /** «تأكيد» on an assistant confirm card: the only way such an action runs. */
  async confirmChatAction(actionId: string): Promise<ChatActionResult> {
    const res = await this.client.post(`/chat/actions/${encodeURIComponent(actionId)}/confirm`);
    return res.data;
  }

  /** «إلغاء» on an assistant confirm card. */
  async cancelChatAction(actionId: string): Promise<ChatActionResult> {
    const res = await this.client.post(`/chat/actions/${encodeURIComponent(actionId)}/cancel`);
    return res.data;
  }

  async sendChatImage(
    image: Blob,
    text: string,
    history: ChatTurn[],
    conversationId?: string,
    memory?: { summary: string | null; recentProducts: RecentProduct[] },
    agent?: ChatAgentContext,
  ): Promise<ChatResponse> {
    const form = new FormData();
    form.append("image", image, "part.jpg");
    form.append("text", text);
    form.append("history", JSON.stringify(history));
    if (conversationId) form.append("conversationId", conversationId);
    // '' = opted in with no summary yet (server maps ''/'null' to null).
    form.append("summary", memory?.summary ?? "");
    if (memory?.recentProducts?.length) form.append("recentProducts", JSON.stringify(memory.recentProducts));
    if (agent?.locale) form.append("locale", agent.locale);
    if (agent?.cart?.length) form.append("cart", JSON.stringify(agent.cart.slice(0, 50)));
    const res = await this.client.post("/chat/image", form, {
      headers: { "Content-Type": undefined } /* browser sets the boundary */,
    });
    return res.data;
  }

  // Category methods
  async getCategories() {
    const response = await this.client.get("/categories");
    return response.data;
  }

  async getCategory(id: string) {
    const response = await this.client.get(`/categories/${id}`);
    return response.data;
  }

  // Order methods
  async createOrder(data: {
    items: Array<{ itemId: string; quantity: number; expectedPrice?: number }>;
    paymentMethod: "BANK_TRANSFER";
    shippingAddress: Record<string, unknown>;
    billingAddress?: Record<string, unknown>;
    destinationSectionId?: string;
    notes?: string;
    bankTransferAmount: "FULL" | "DEPOSIT";
    /** Same value on every retry of one checkout attempt (see lib/checkout/checkout-key). */
    idempotencyKey?: string;
    /** Pay the hold from the wallet first; the rest is the transfer (docs/STORE.md). */
    useWallet?: boolean;
  }) {
    const response = await this.client.post("/orders", data);
    return response.data;
  }

  /** How customers pay (full transfer / optional deposit) plus the platform bank & InstaPay details. Anonymous. */
  async getPaymentOptions(): Promise<PaymentOptions> {
    const response = await this.client.get("/public/payment-options");
    return response.data;
  }

  /** Estimated delivery fee per supplier shipment — an estimate («تقديري، يتأكد بعد الشحن»). Anonymous. */
  async getShippingEstimate(items: Array<{ itemId: string; quantity: number }>, destinationSectionId: string): Promise<ShippingEstimate> {
    return (await this.client.post("/shipping/estimate", { items, destinationSectionId })).data;
  }

  /** Pay (the rest of) a held order from the wallet balance. */
  /** `idempotencyKey`: one per pay intent — a retried tap with it never debits twice. */
  async payOrderFromWallet(orderId: string, amount?: number, idempotencyKey?: string): Promise<{ walletDebited: number; walletPaid: number; transferDue: number; paidInFull: boolean; replayed?: boolean }> {
    return (await this.client.post(`/orders/${orderId}/pay-from-wallet`, { ...(amount ? { amount } : {}), ...(idempotencyKey ? { idempotencyKey } : {}) })).data;
  }

  /** Unpriced cart items → one open-market multi-line request (sign-in required). */
  async cartToMarket(input: { items: Array<{ itemId: string; quantity: number }>; countryCode: string; notes?: string; source?: "WEB" }): Promise<{ requestId: string | null; reference: string | null; lines: number; skippedItemIds?: string[] }> {
    return (await this.client.post("/quote-requests/to-market", input)).data;
  }

  async getOrders() {
    const response = await this.client.get("/orders");
    return response.data;
  }

  /**
   * Call off your own order while it is still PENDING or CONFIRMED. The server
   * refuses (400) once a supplier is packing or has shipped.
   */
  async cancelOrder(id: string) {
    const response = await this.client.patch(`/orders/${id}/cancel`);
    return response.data;
  }

  async getOrder(id: string) {
    const response = await this.client.get(`/orders/${id}`);
    return response.data;
  }

  async submitOrderPaymentReceipt(
    orderId: string,
    receiptUrl: string,
    reference?: string
  ) {
    const response = await this.client.post(`/orders/${orderId}/payment-receipt`, {
      receiptUrl,
      reference,
    });
    return response.data;
  }


  // Loyalty (Montra Rewards) methods
  async getMyLoyalty(): Promise<LoyaltyProfile> {
    const response = await this.client.get("/client/loyalty/me");
    return response.data;
  }

  /** «هات زميلك» (growth item 4): my invite code, share links, invited friends, rewards. */
  async getMyReferral(locale: "ar" | "en"): Promise<ReferralMe> {
    const response = await this.client.get("/referral/me", { params: { locale } });
    return response.data;
  }

  // Admin side lives in frontend-admin.

  // Favorite methods
  async getFavorites() {
    const response = await this.client.get("/favorites");
    return response.data;
  }

  async addFavorite(itemId: string) {
    const response = await this.client.post(`/favorites/${itemId}`);
    return response.data;
  }

  async removeFavorite(itemId: string) {
    const response = await this.client.delete(`/favorites/${itemId}`);
    return response.data;
  }

  // Banner methods
  async getBanners() {
    const response = await this.client.get("/banners");
    return response.data;
  }

  // Projects (RFQ) methods
  async createProject(data: CreateProjectPayload): Promise<Project> {
    const response = await this.client.post("/projects", data);
    trackEvent(CONVERSION_EVENTS.rfqSubmitted);
    trackLead("project");
    return response.data;
  }

  async getProjects(): Promise<Project[]> {
    const response = await this.client.get("/projects");
    return response.data;
  }

  async getProject(id: string): Promise<
    Project & {
      specifications?: any[];
      bomItems?: any[];
    }
  > {
    const response = await this.client.get(`/projects/${id}`);
    return response.data;
  }

  async updateProject(
    id: string,
    data: Partial<CreateProjectPayload>
  ): Promise<Project> {
    const response = await this.client.patch(`/projects/${id}`, data);
    return response.data;
  }

  async deleteProject(id: string): Promise<void> {
    await this.client.delete(`/projects/${id}`);
  }

  // Montra-managed awarding (quotations, project orders) is removed and its
  // data archived (docs/ARCHIVE.md).

  // ── Free BOM tool (docs/BOM_TOOL.md) ──
  /** Guest preview: specs → BOM lines, nothing saved. */
  async previewBom(data: CreateProjectPayload): Promise<{ lines: BomPreviewLine[] }> {
    const response = await this.client.post("/projects/bom/preview", data);
    return response.data;
  }

  /** Guest export: lines from local state → .xlsx. */
  async exportGuestBom(body: { name?: string; lang?: string; lines: GuestBomLine[] }): Promise<Blob> {
    const response = await this.client.post("/projects/bom/export-excel", body, { responseType: "blob" });
    return response.data as Blob;
  }

  /** «تقديري» cost of guest BOM lines (public catalog prices). */
  async estimateGuestBom(lines: Array<{ key: string; itemId?: string | null; quantity: number }>): Promise<BomEstimate> {
    const response = await this.client.post("/projects/bom/estimate", { lines });
    return response.data;
  }

  /** «تقديري» cost of my saved project's BOM (lines keyed by bom item id, raw catalog ids). */
  async getProjectBomEstimate(projectId: string): Promise<BomEstimate> {
    const response = await this.client.get(`/projects/${projectId}/bom-estimate`);
    return response.data;
  }

  /** My saved project's BOM → .xlsx. */
  async exportProjectBom(projectId: string, lang?: string): Promise<Blob> {
    const response = await this.client.get(`/projects/${projectId}/bom.xlsx`, {
      params: lang ? { lang } : undefined,
      responseType: "blob",
    });
    return response.data as Blob;
  }

  /** «حوّلها لمناقصة»: pre-fill for the tender form (title, description, services, lines, BOM sheet attachment). */
  async getTenderPrefill(projectId: string, body: { includeLines?: boolean; lang?: string } = {}): Promise<TenderPrefill> {
    const response = await this.client.post(`/projects/${projectId}/tender-prefill`, body);
    return response.data;
  }

  // BOM Item Management methods
  async addBomItem(projectId: string, data: {
    itemId: string;
    quantity: number;
    unit: string;
    category?: string;
    productRole?: string;
    requiredAttributes?: Record<string, any>;
  }) {
    const response = await this.client.post(`/projects/${projectId}/bom-items`, data);
    return response.data;
  }

  async updateBomItem(
    projectId: string,
    bomItemId: string,
    data: {
      itemId?: string;
      quantity?: number;
      unit?: string;
      category?: string;
      productRole?: string;
      requiredAttributes?: Record<string, any>;
    }
  ) {
    const response = await this.client.put(
      `/projects/${projectId}/bom-items/${bomItemId}`,
      data
    );
    return response.data;
  }

  async deleteBomItem(projectId: string, bomItemId: string) {
    const response = await this.client.delete(
      `/projects/${projectId}/bom-items/${bomItemId}`
    );
    return response.data;
  }

  async confirmBom(projectId: string) {
    const response = await this.client.post(`/projects/${projectId}/confirm-bom`);
    trackEvent(CONVERSION_EVENTS.bomUploaded);
    return response.data;
  }

  async unconfirmBom(projectId: string) {
    const response = await this.client.post(`/projects/${projectId}/unconfirm-bom`);
    return response.data;
  }

  // Upload methods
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

  // Payment receipts are stored privately server-side and served only to the
  // owner and finance/admin — never use uploadImage (public) for receipts.
  async uploadReceipt(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post("/upload/receipt", formData, {
      headers: {
        "Content-Type": undefined,
      },
    });
    return response.data;
  }

  // Services (installation / maintenance inspections)
  /** Fees, deposit percent and emergency phone. Anonymous — no payment details here. */
  /** Price calculator total range for one set of choices (anonymous; no breakdown). */
  async getCalculatorEstimate(search: string, signal?: AbortSignal): Promise<EstimateResponse> {
    const response = await this.client.get(`/client/calculator/estimate?${search}`, { signal });
    return response.data;
  }

  async getServicesConfig(): Promise<ServicesConfig> {
    const response = await this.client.get("/public/services/config");
    return response.data;
  }

  /** Governorates Montra serves for `type`, each with its resolved fee. Anonymous. */
  async getServiceCoverage(type: ServiceType): Promise<ServiceCoverageRow[]> {
    const response = await this.client.get("/public/services/coverage", { params: { type } });
    return response.data;
  }

  /** Platform bank / InstaPay details for the inspection/deposit transfer. Customer login required. */
  async getServicePaymentDetails(): Promise<CabinPaymentDetails | null> {
    const response = await this.client.get("/service-requests/payment-details");
    return response.data;
  }

  async createServiceRequest(input: CreateServiceRequestInput): Promise<ServiceRequest> {
    const response = await this.client.post("/service-requests", input);
    trackEvent(CONVERSION_EVENTS.quoteRequested, { quote_type: "service", service_type: input.type });
    trackLead("service");
    return response.data;
  }

  async getMyServiceRequests(): Promise<ServiceRequest[]> {
    const response = await this.client.get("/service-requests");
    return response.data;
  }

  async getServiceRequest(id: string): Promise<ServiceRequest> {
    const response = await this.client.get(`/service-requests/${id}`);
    return response.data;
  }

  async submitServiceReceipt(
    id: string,
    payload: { receiptUrl: string; reference?: string },
  ): Promise<ServiceRequest> {
    const response = await this.client.post(`/service-requests/${id}/receipt`, payload);
    return response.data;
  }

  /** revision: the quote revision on screen; a revised quote makes this a 409 QUOTE_CHANGED. */
  async acceptServiceQuote(id: string, revision: number): Promise<ServiceRequest> {
    const response = await this.client.post(`/service-requests/${id}/quote/accept`, { revision });
    return response.data;
  }

  async declineServiceQuote(id: string, reason?: string): Promise<ServiceRequest> {
    const response = await this.client.post(`/service-requests/${id}/quote/decline`, { reason });
    return response.data;
  }

  async submitServiceDepositReceipt(
    id: string,
    payload: { receiptUrl: string; reference?: string },
  ): Promise<ServiceRequest> {
    const response = await this.client.post(`/service-requests/${id}/deposit-receipt`, payload);
    return response.data;
  }

  async cancelServiceRequest(id: string): Promise<ServiceRequest> {
    const response = await this.client.post(`/service-requests/${id}/cancel`);
    return response.data;
  }

  // Maintenance contracts (monthly subscriptions born from a maintenance quote)
  async getMyMaintenanceContracts(): Promise<MaintenanceSubscription[]> {
    const response = await this.client.get("/maintenance");
    return response.data;
  }

  async submitMaintenanceInvoiceReceipt(
    id: string,
    invoiceId: string,
    payload: { receiptUrl: string; reference?: string },
  ): Promise<MaintenanceSubscription> {
    const response = await this.client.post(`/maintenance/${id}/invoices/${invoiceId}/receipt`, payload);
    return response.data;
  }

  async requestMaintenanceRenewal(id: string): Promise<MaintenanceSubscription> {
    const response = await this.client.post(`/maintenance/${id}/renewal-request`);
    return response.data;
  }

  // Support ticket methods
  async createTicket(data: {
    title: string;
    message: string;
    category?: string;
    attachments?: string;
    /** What the ticket is about (validated for ownership by the API). */
    ref?: { type: "ORDER" | "PART_REQUEST" | "JOB" | "TENDER" | "CABIN_ORDER"; id: string };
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

  /** Ticket conversation, oldest first. */
  async getTicketMessages(id: string) {
    const response = await this.client.get(`/support/tickets/${id}/messages`);
    return Array.isArray(response.data) ? response.data : [];
  }

  /**
   * Reply with text and/or up to 4 photo URLs from /upload/image.
   * 400 when the ticket is CLOSED.
   */
  async addTicketMessage(id: string, body: string, attachments: string[] = []) {
    const response = await this.client.post(`/support/tickets/${id}/messages`, {
      body,
      ...(attachments.length ? { attachments } : {}),
    });
    return response.data;
  }

  async updateTicketStatus(id: string, status: string) {
    const response = await this.client.patch(`/support/tickets/${id}/status`, {
      status,
    });
    return response.data;
  }

  // Payment methods
  async getPayments() {
    const response = await this.client.get("/payments");
    return response.data;
  }

  async getPayment(id: string) {
    const response = await this.client.get(`/payments/${id}`);
    return response.data;
  }

  // Invoice methods
  async getInvoices() {
    const response = await this.client.get("/invoices");
    return response.data;
  }

  async getInvoice(id: string) {
    const response = await this.client.get(`/invoices/${id}`);
    return response.data;
  }

  async getInvoiceHTML(id: string) {
    const response = await this.client.get(`/invoices/${id}/html`);
    return response.data;
  }

  // Returns methods
  async createReturnRequest(data: {
    orderId: string;
    reason: string;
    isShippingError?: boolean;
    items: Array<{
      orderItemId: string;
      quantity: number;
      reason?: string;
      exchangeItemId?: string;
      exchangeQuantity?: number;
    }>;
  }) {
    const response = await this.client.post("/returns", data);
    return response.data;
  }

  async getMyReturns() {
    const response = await this.client.get("/returns");
    return response.data;
  }

  /**
   * Withdraw your own return request. Only allowed while it is still
   * REQUESTED or UNDER_REVIEW — once the supplier is processing it, the
   * server refuses (400) and it has to go through support.
   */
  async cancelReturn(id: string) {
    const response = await this.client.patch(`/returns/${id}/cancel`);
    return response.data;
  }

  async getReturn(id: string) {
    const response = await this.client.get(`/returns/${id}`);
    return response.data;
  }

  async getReturnsByOrder(orderId: string) {
    const response = await this.client.get(`/returns/order/${orderId}`);
    return response.data;
  }

  async getPublicInvoice(invoiceId: string) {
    const response = await this.client.get(`/invoices/public/${invoiceId}`);
    return response.data;
  }

  async downloadInvoicePdf(invoiceId: string): Promise<Blob> {
    const response = await this.client.get(`/invoices/${invoiceId}/pdf`, {
      responseType: "blob",
    });
    return response.data as Blob;
  }

  /**
   * Delivery zones from the geo API (docs/GEOGRAPHY.md): one per region, `id`
   * is the zone (legacy section) id checkout sends as destinationSectionId.
   */
  async getDeliveryZones(country = "EG", ordersEnabled = true): Promise<
    Array<{ id: string; regionId: string | null; name: string; nameAr?: string | null; countryCode: string; ordersEnabled: boolean }>
  > {
    const response = await this.client.get("/geo/delivery-zones", { params: { country, ordersEnabled: String(ordersEnabled) } });
    return response.data;
  }

  /** Currency, VAT, payment methods… of a country (GET /geo/countries/:code/commerce). */
  async getCountryCommerce(code = "EG"): Promise<{
    code: string; currency: string; currencyDecimals: number; vatRate: number; paymentMethods: string[]; storeEnabled: boolean; defaultLocale: string;
  }> {
    const response = await this.client.get(`/geo/countries/${encodeURIComponent(code)}/commerce`);
    return response.data;
  }

  // Sections methods — DEPRECATED: use getDeliveryZones (geo API).
  /** `ordersEnabled: true` restricts to governorates Montra ships parts orders to (checkout). */
  async getSections(countryId?: string, ordersEnabled?: boolean) {
    const params: Record<string, string> = {};
    if (countryId) params.countryId = countryId;
    if (ordersEnabled !== undefined) params.ordersEnabled = String(ordersEnabled);
    const response = await this.client.get("/sections", { params });
    return response.data;
  }

  async getSectionsByCountry(countryId: string) {
    const response = await this.client.get(`/sections/by-country/${countryId}`);
    return response.data;
  }

  // Review methods
  // One Montra review per order — never per trader. POST /reviews rejects
  // a client-supplied traderId (forbidNonWhitelisted), so it's not part of
  // this type.
  async createReview(data: {
    orderId?: string;
    itemId?: string;
    rating: number;
    comment?: string;
  }) {
    const response = await this.client.post("/reviews", data);
    return response.data;
  }

  async getReviewableOrders() {
    const response = await this.client.get("/reviews/reviewable-orders");
    return response.data;
  }

  async getOrderReviews(orderId: string) {
    const response = await this.client.get(`/reviews/order/${orderId}`);
    return response.data;
  }

  // ─────────────────────── Design Your Cabin ───────────────────────
  /** The standard catalog — the same options for every customer, with no prices. */
  async getCabinCatalog(): Promise<CabinCatalog> {
    const res = await this.client.get("/cabin/catalog");
    return res.data;
  }

  async getCabinModels(filter: { type?: string; style?: string } = {}): Promise<CabinModel[]> {
    const res = await this.client.get("/cabin/models", { params: filter });
    return res.data;
  }

  async getCabinModel(id: string): Promise<CabinModel> {
    const res = await this.client.get(`/cabin/models/${id}`);
    return res.data;
  }

  /** The catalog of lift types (passenger, bed, freight, home) with their limits. */
  async getElevatorTypes(): Promise<ElevatorTypeProfile[]> {
    const res = await this.client.get("/cabin/elevator-types");
    return res.data;
  }

  /** The studio's visual styles (MODERN, CLASSIC, LUXURY, …). */
  async getCabinStyles(): Promise<CabinStyle[]> {
    const res = await this.client.get("/cabin/styles");
    return res.data;
  }

  /**
   * The only source of a cabin price. The design is priced against every factory
   * that can build it, so this cannot be computed in the browser.
   */
  async quoteCabin(design: CabinDesignInput, opts: { signal?: AbortSignal } = {}): Promise<CabinQuote> {
    const res = await this.client.post("/cabin/quote", design, opts.signal ? { signal: opts.signal } : undefined);
    return res.data;
  }

  async createCabinDesign(payload: CabinDesignInput): Promise<CabinDesign> {
    const res = await this.client.post("/cabin/designs", payload);
    trackEvent(CONVERSION_EVENTS.cabinDesignStarted);
    return res.data;
  }

  async listCabinDesigns(): Promise<CabinDesign[]> {
    const res = await this.client.get("/cabin/designs");
    return res.data;
  }

  async getCabinDesign(id: string): Promise<CabinDesign> {
    const res = await this.client.get(`/cabin/designs/${id}`);
    return res.data;
  }

  async updateCabinDesign(id: string, payload: Partial<CabinDesignInput>): Promise<CabinDesign> {
    const res = await this.client.patch(`/cabin/designs/${id}`, payload);
    return res.data;
  }

  async deleteCabinDesign(id: string): Promise<void> {
    await this.client.delete(`/cabin/designs/${id}`);
  }

  /** Turn on a public share link for this design; the token drives GET /cabin/shared/:token. */
  async shareCabinDesign(id: string): Promise<{ token: string }> {
    const res = await this.client.post(`/cabin/designs/${id}/share`);
    return res.data;
  }

  /** Revoke the design's share link. */
  async unshareCabinDesign(id: string): Promise<void> {
    await this.client.delete(`/cabin/designs/${id}/share`);
  }

  /** Public, manufacturer-blind, price-blind read of a shared design by its token. */
  async getSharedCabinDesign(token: string): Promise<SharedCabinDesign> {
    const res = await this.client.get(`/cabin/shared/${token}`);
    return res.data;
  }

  async submitCabinDesign(
    id: string,
    payload: { notes?: string; shippingAddress?: any; billingAddress?: any } = {},
  ): Promise<CabinOrder> {
    const res = await this.client.post(`/cabin/designs/${id}/submit`, payload);
    trackEvent(CONVERSION_EVENTS.quoteRequested, { quote_type: "cabin" });
    trackLead("cabin");
    return res.data;
  }

  async getCabinOrders(): Promise<CabinOrder[]> {
    const res = await this.client.get("/cabin/orders");
    return res.data;
  }

  async getCabinOrder(id: string): Promise<CabinOrder> {
    const res = await this.client.get(`/cabin/orders/${id}`);
    return res.data;
  }

  /** Platform bank / InstaPay details for the deposit transfer (null if not configured). */
  async getCabinPaymentDetails(): Promise<CabinPaymentDetails | null> {
    const res = await this.client.get("/cabin/payment-details");
    return res.data;
  }

  /** Submit the deposit transfer receipt for admin verification. */
  async submitCabinDepositReceipt(
    orderId: string,
    payload: { receiptUrl: string; reference: string },
  ): Promise<CabinOrder> {
    const res = await this.client.post(`/cabin/orders/${orderId}/deposit-receipt`, payload);
    return res.data;
  }

  /** Pay (the rest of) the cabin deposit from the wallet. */
  async payCabinDepositFromWallet(orderId: string, idempotencyKey?: string): Promise<{ walletDebited: number; walletPaid: number; transferDue: number; depositConfirmed: boolean; replayed?: boolean }> {
    return (await this.client.post(`/cabin/orders/${orderId}/pay-from-wallet`, idempotencyKey ? { idempotencyKey } : {})).data;
  }

  /** Cancel my cabin order before a factory accepts it (409 CABIN_ALREADY_ACCEPTED / CABIN_RECEIPT_UNDER_REVIEW). */
  async cancelCabinOrder(orderId: string, reason?: string): Promise<CabinOrder> {
    return (await this.client.post(`/cabin/orders/${orderId}/cancel`, reason ? { reason } : {})).data;
  }

  async getCabinDelivery(orderId: string): Promise<CabinDeliveryState> {
    return (await this.client.get(`/cabin/orders/${orderId}/delivery`)).data;
  }

  /** «استلمت الكابينة». */
  async confirmCabinReceived(orderId: string): Promise<CabinDeliveryState> {
    return (await this.client.post(`/cabin/orders/${orderId}/confirm-received`)).data;
  }

  async disputeCabinOrder(orderId: string, reason: string): Promise<CabinDeliveryState> {
    return (await this.client.post(`/cabin/orders/${orderId}/dispute`, { reason })).data;
  }

  /** «اطلب عروض من مصانع»: tender draft (category cabin-manufacturing) from a design. */
  async requestCabinFactoryOffers(designId: string): Promise<{ tenderId: string }> {
    return (await this.client.post(`/cabin/designs/${designId}/factory-offers`, {})).data;
  }

  // Wallet methods
  async getWallet() {
    return (await this.client.get("/wallet")).data;
  }

  async getWalletTransactions(page = 1) {
    return (await this.client.get(`/wallet/transactions?page=${page}`)).data;
  }

  // ── WhatsApp ordering ──

  /** A ready cart link from the WhatsApp bot (public). 404 unknown, 410 expired. */
  async getCartShare(token: string): Promise<CartShare> {
    return (await this.client.get(`/client/cart-shares/${encodeURIComponent(token)}`)).data;
  }

  async getCustomerWhatsApp(): Promise<CustomerWhatsAppStatus> {
    return (await this.client.get("/client/whatsapp")).data;
  }

  async createCustomerWhatsAppLinkCode(): Promise<{ code: string; expiresAt: string; waLink: string }> {
    return (await this.client.post("/client/whatsapp/link-code", {})).data;
  }

  async setCustomerWhatsAppNotify(notify: boolean): Promise<CustomerWhatsAppStatus> {
    return (await this.client.patch("/client/whatsapp", { notify })).data;
  }

  async unlinkCustomerWhatsApp(): Promise<CustomerWhatsAppStatus> {
    return (await this.client.delete("/client/whatsapp")).data;
  }

  /** «سحب الرصيد»: one pending request at a time; amount defaults to the whole balance. */
  async requestWalletWithdrawal(input: { method: WithdrawalMethod; accountDetails: string; amount?: number }): Promise<WalletWithdrawal> {
    return (await this.client.post("/wallet/withdrawals", input)).data;
  }

  async getWalletWithdrawals(): Promise<WalletWithdrawal[]> {
    return (await this.client.get("/wallet/withdrawals")).data;
  }

  async getWalletTopups() {
    return (await this.client.get("/wallet/topups")).data;
  }

  async createWalletTopup(data: { amount: number; method: "BANK_TRANSFER" | "INSTAPAY" }) {
    return (await this.client.post("/wallet/topups", data)).data;
  }

  async submitWalletTopupReceipt(id: string, proofImageUrl: string) {
    return (await this.client.post(`/wallet/topups/${id}/receipt`, { proofImageUrl })).data;
  }

  async cancelWalletTopup(id: string) {
    return (await this.client.post(`/wallet/topups/${id}/cancel`, {})).data;
  }

  // Partners (suppliers / cabin factories) applying to join — public, no auth.
  /** 201 { ok, reference }; a repeat within 24h returns the same reference. 429 when rate-limited. */
  async submitPartnerApplication(input: PartnerApplicationInput): Promise<PartnerApplicationResult> {
    const response = await this.client.post("/partner-applications", input);
    trackLead("partner");
    return response.data;
  }

  // ── Phone sign-in (WhatsApp code) ─────────────────────────────────────────

  /** `channel: "sms"` = the user tapped «أرسل برسالة SMS». The answer says where the code went. */
  async requestPhoneOtp(phone: string, countryCode: string, channel?: "whatsapp" | "sms"): Promise<OtpRequestResult> {
    return (await this.client.post("/auth/otp/request", { phone, countryCode, ...(channel ? { channel } : {}) })).data;
  }

  // ── Account deletion (self-service) ───────────────────────────────────────

  async getAccountDeletionPreview(): Promise<AccountDeletionPreview> {
    return (await this.client.get("/auth/me/deletion")).data;
  }

  async sendAccountDeletionCode(channel?: "whatsapp" | "sms"): Promise<OtpRequestResult> {
    return (await this.client.post("/auth/me/deletion/code", channel ? { channel } : {})).data;
  }

  /** Phone accounts confirm with `code`, email-only accounts with `password`. Clears the session cookie. */
  async deleteMyAccount(input: { code?: string; password?: string }): Promise<{ deleted: true }> {
    return (await this.client.post("/auth/me/delete", input)).data;
  }

  async verifyPhoneOtp(input: { phone: string; countryCode: string; code: string; name?: string; locale?: string; declaredRole?: DeclaredRole }) {
    // First touch (UTM / QR / ref code): the server stores it only if this creates the account.
    return (await this.client.post("/auth/otp/verify", { attribution: attributionPayload(), ...input, client: "web" })).data;
  }

  /**
   * Attach a WhatsApp-verified phone to the signed-in (e.g. email-only) account so it can
   * sign in to the phone-only app. Send the code first with requestPhoneOtp. 409 = number taken.
   */
  /** POST /auth/email/verify: the 6-digit code emailed at sign-up (security audit 2026-12-07). */
  async verifyEmail(code: string): Promise<{ verified: true; emailVerifiedAt: string }> {
    return (await this.client.post("/auth/email/verify", { code })).data;
  }

  /** POST /auth/email/resend: a new code (60 s apart, 5 an hour). */
  async resendEmailCode(): Promise<{ sent: boolean; verified: boolean; resendInSeconds?: number }> {
    return (await this.client.post("/auth/email/resend", {})).data;
  }

  async linkPhone(input: { phone: string; countryCode: string; code: string }): Promise<{ linked: true; phone: string }> {
    return (await this.client.post("/auth/otp/link", input)).data;
  }

  async setMyLocale(locale: string) {
    return (await this.client.patch("/auth/me/locale", { locale })).data;
  }

  // ── Countries ─────────────────────────────────────────────────────────────

  async getCountries(all = false): Promise<Country[]> {
    return (await this.client.get("/geo/countries", { params: all ? { all: "true" } : {} })).data;
  }

  async getRegions(countryCode: string): Promise<Region[]> {
    return (await this.client.get(`/geo/countries/${encodeURIComponent(countryCode)}/regions`)).data;
  }

  async detectCountry(): Promise<{ detected: string | null; suggested: string | null }> {
    return (await this.client.get("/geo/detect")).data;
  }

  // ── Open market (السوق المفتوح) ───────────────────────────────────────────

  /** A private file for a quote request (Excel/CSV/PDF/Word/images, 10 MB). */
  async uploadMarketFile(file: File): Promise<MarketFileRef> {
    const formData = new FormData();
    formData.append("file", file, file.name);
    return (await this.client.post("/market/files", formData, { headers: { "Content-Type": undefined } })).data;
  }

  /** Opens a private market file: a 5-minute plain link (the browser cannot send the token). */
  async openMarketFile(url: string): Promise<void> {
    const name = url.slice(url.lastIndexOf("/") + 1);
    // Opened before the await so pop-up blockers see the click; detached from this page.
    const w = typeof window !== "undefined" ? window.open("", "_blank") : null;
    if (w) w.opener = null;
    let link: { path: string };
    try {
      link = (await this.client.post(`/market/files/${encodeURIComponent(name)}/link`)).data;
    } catch (err) {
      w?.close();
      throw err;
    }
    const href = `${API_URL.replace(/\/+$/, "")}${link.path}`;
    if (w) w.location.href = href;
    else if (typeof window !== "undefined") window.location.assign(href);
  }

  async uploadVoiceNote(file: Blob, filename = "voice.webm"): Promise<{ url: string }> {
    const formData = new FormData();
    formData.append("file", file, filename);
    return (await this.client.post("/upload/voice-note", formData, { headers: { "Content-Type": undefined } })).data;
  }

  /** Part-request photo, stored privately (security audit 2026-12-07): send `url`, show `signedUrl`. */
  async uploadRequestPhoto(file: File): Promise<{ url: string; signedUrl: string; expiresAt: string }> {
    const formData = new FormData();
    formData.append("file", file);
    return (await this.client.post("/market/files/photo", formData, { headers: { "Content-Type": undefined } })).data;
  }

  /** Part-request voice note, stored privately (security audit 2026-12-07). */
  async uploadRequestVoice(file: Blob, filename = "voice.webm"): Promise<{ url: string; signedUrl: string; expiresAt: string }> {
    const formData = new FormData();
    formData.append("file", file, filename);
    return (await this.client.post("/market/files/voice", formData, { headers: { "Content-Type": undefined } })).data;
  }

  /** Pilot waitlist (docs/PILOT.md): «tell me when Montra reaches my area». */
  async joinPilotWaitlist(input: { countryCode: string; regionId?: string; city?: string; phone: string; name?: string; section?: string; note?: string }): Promise<{ ok: true }> {
    return (await this.client.post("/public/pilot/waitlist", input)).data;
  }

  /** What the «did you buy?» card may promise in a country ({ amount: null } = no reward there). */
  async getDealRewardOffer(countryCode: string): Promise<{ amount: number | null; currency: string | null }> {
    return (await this.client.get("/public/deal-reward", { params: { country: countryCode } })).data;
  }

  async createPartRequest(input: CreatePartRequestInput): Promise<{ id: string; reference: string; tradersNotified: number }> {
    const { data } = await this.client.post("/market/requests", { source: "WEB", attribution: attributionPayload(), ...input });
    trackLead("part");
    return data;
  }

  /** Report an offer or its trader to Montra's moderation (POST /market/reports). */
  async reportMarket(input: MarketReportInput): Promise<{ id: string; status: string }> {
    return (await this.client.post("/market/reports", input)).data;
  }

  /** v11: several products in ONE quote request (each becomes a PartRequest sharing a batchId). */
  async createPartRequestBatch(input: CreateBatchRequestInput): Promise<CreateBatchRequestResult> {
    const { data } = await this.client.post("/market/requests/batch", input);
    trackLead("parts");
    return data;
  }

  /** v11: the customer's grouped view of one batch. */
  async getMyRequestBatch(batchId: string): Promise<RequestBatch> {
    return (await this.client.get(`/market/requests/batches/${encodeURIComponent(batchId)}`)).data;
  }

  async getMyPartRequests(page = 1): Promise<Paged<PartRequestSummary>> {
    return (await this.client.get("/market/requests", { params: { page } })).data;
  }

  /** Managed market: the real-time chat between the customer and the (anonymous) trader. */
  marketChat: ChatApi = {
    threads: async (params) => (await this.client.get("/market/chat/threads", { params })).data,
    unread: async () => (await this.client.get("/market/chat/unread")).data,
    openThread: async (offerId) => (await this.client.post(`/market/chat/offers/${encodeURIComponent(offerId)}/thread`)).data,
    thread: async (id) => (await this.client.get(`/market/chat/threads/${encodeURIComponent(id)}`)).data,
    history: async (id, before) => (await this.client.get(`/market/chat/threads/${encodeURIComponent(id)}/messages`, { params: before ? { before } : {} })).data,
    send: async (id, input) => (await this.client.post(`/market/chat/threads/${encodeURIComponent(id)}/messages`, input)).data,
    read: async (id) => (await this.client.post(`/market/chat/threads/${encodeURIComponent(id)}/read`)).data,
    uploadPhoto: async (file) => this.uploadRequestPhoto(file),
  };

  /** Managed market: the invoice sent in the chat, paid through Montra (never to the trader). */
  marketInvoices = {
    get: async (id: string): Promise<import("@/lib/market-chat/invoice").CustomerInvoice> =>
      (await this.client.get(`/market/chat/invoices/${encodeURIComponent(id)}`)).data,
    payWallet: async (id: string, deliveryAddress?: string) =>
      (await this.client.post(`/market/chat/invoices/${encodeURIComponent(id)}/pay-wallet`, { deliveryAddress })).data,
    submitReceipt: async (id: string, proofImageUrl: string, deliveryAddress?: string) =>
      (await this.client.post(`/market/chat/invoices/${encodeURIComponent(id)}/receipt`, { proofImageUrl, deliveryAddress })).data,
    confirmReceipt: async (id: string) =>
      (await this.client.post(`/market/chat/invoices/${encodeURIComponent(id)}/confirm-receipt`)).data,
    dispute: async (id: string, reason: string) =>
      (await this.client.post(`/market/chat/invoices/${encodeURIComponent(id)}/dispute`, { reason })).data,
  };

  async getMyPartRequest(id: string): Promise<PartRequestDetail> {
    return (await this.client.get(`/market/requests/${encodeURIComponent(id)}`)).data;
  }

  /** Before the first offer only. */
  async updatePartRequest(id: string, input: UpdatePartRequestInput): Promise<PartRequestDetail> {
    return (await this.client.patch(`/market/requests/${encodeURIComponent(id)}`, input)).data;
  }

  /** Once per request (open, or expired in the last 7 days). */
  async extendPartRequest(id: string): Promise<{ id: string; status: "OPEN"; expiresAt: string }> {
    return (await this.client.post(`/market/requests/${encodeURIComponent(id)}/extend`)).data;
  }

  /** A draft (from a linked system) published by its owner: starts the normal open-market flow. */
  async publishPartRequest(id: string): Promise<{ id: string; status: "OPEN"; expiresAt: string }> {
    return (await this.client.post(`/market/requests/${encodeURIComponent(id)}/publish`)).data;
  }

  /** Systems linked to my account (ERP): list and disconnect. */
  async getLinkedApps(): Promise<Array<{ id: string; appName: string; externalTenantId: string; linkedAt: string }>> {
    return (await this.client.get("/account/linked-apps")).data;
  }

  async revokeLinkedApp(id: string): Promise<{ revoked: boolean }> {
    return (await this.client.delete(`/account/linked-apps/${encodeURIComponent(id)}`)).data;
  }

  /** An ended request posted again as a new one. */
  async repostPartRequest(id: string): Promise<{ id: string; reference: string; tradersNotified: number }> {
    return (await this.client.post(`/market/requests/${encodeURIComponent(id)}/repost`)).data;
  }

  async closePartRequest(id: string, how: "close" | "cancel") {
    return (await this.client.post(`/market/requests/${encodeURIComponent(id)}/${how}`)).data;
  }

  /** «هل اشتريت؟ ممّن؟ وبكم تقريبًا؟» (deal confirmation, COMPLETE-MARKET). */
  async answerMarketDeal(requestId: string, input: { outcome: string; traderId?: string; amount?: number; sellerName?: string }) {
    return (await this.client.post(`/market/requests/${encodeURIComponent(requestId)}/deal`, input)).data;
  }

  /** Store items and used listings matching my request (store link, no-response rescue). */
  async getRequestAlternatives(requestId: string): Promise<import("@/lib/market/types").RequestAlternatives> {
    return (await this.client.get(`/market/requests/${encodeURIComponent(requestId)}/alternatives`)).data;
  }

  async revealOfferContact(offerId: string): Promise<TraderContact> {
    return (await this.client.post(`/market/offers/${encodeURIComponent(offerId)}/contact`)).data;
  }

  async rateOffer(offerId: string, rating: number, comment?: string) {
    return (await this.client.post(`/market/offers/${encodeURIComponent(offerId)}/review`, { rating, comment })).data;
  }

  // ── Role homes (docs/API_V2.md §5) ────────────────────────────────────────

  /** S-Tech: requests waiting for me + nearby «اطلب فني» jobs (when I am a provider). */
  /** «بانتظار إجابتك»: deal questions and ratings waiting for me (GET /me/pending-answers). */
  async getPendingAnswers(): Promise<PendingAnswers> {
    return (await this.client.get("/me/pending-answers")).data;
  }

  async getTechnicianHome(): Promise<import("@/lib/home/types").TechnicianHome> {
    return (await this.client.get("/home/technician")).data;
  }

  /** S-Company: KPIs, open multi-line requests, the tender closing soonest. */
  async getCompanyHome(): Promise<import("@/lib/home/types").CompanyHome> {
    return (await this.client.get("/home/company")).data;
  }

  // ── Verified technicians & companies ──────────────────────────────────────

  async getMyVerification(): Promise<MyVerification> {
    return (await this.client.get("/verification/me")).data;
  }

  async uploadVerificationDoc(file: File): Promise<{ url: string }> {
    const formData = new FormData();
    formData.append("file", file);
    return (await this.client.post("/upload/verification-doc", formData, { headers: { "Content-Type": undefined } })).data;
  }

  async submitVerification(input: {
    type: ProType;
    companyName?: string;
    countryCode: string;
    documents: Array<{ kind: string; url: string }>;
    note?: string;
  }) {
    return (await this.client.post("/verification", input)).data;
  }
}

export interface CartShareItem {
  itemId: string;
  /** v11: the line's cart section; absent on older links (→ BUY, or QUOTE when unpriced). */
  mode?: "BUY" | "QUOTE";
  slug: string | null;
  name: string;
  nameAr: string | null;
  image: string | null;
  price: number;
  quantity: number;
  inStock: boolean;
}

export interface CartShare {
  items: CartShareItem[];
  droppedCount: number;
  expiresAt: string;
}

export interface CustomerWhatsAppStatus {
  available: boolean;
  montraNumber: string | null;
  linked: boolean;
  phone: string | null;
  notify: boolean;
  linkedAt: string | null;
}

export const API_BASE_URL = API_URL;
export const apiClient = new ApiClient();

/** POST /market/reports body (customer side: OFFER or TRADER, anchored on an offer). */
export interface MarketReportInput {
  targetType: "OFFER" | "TRADER" | "REQUEST" | "CUSTOMER";
  reason: "SPAM" | "MISLEADING" | "ABUSIVE" | "FRAUD" | "NO_RESPONSE" | "PROHIBITED" | "OTHER";
  note?: string;
  offerId?: string;
  requestId?: string;
  traderId?: string;
}


/** POST /shipping/estimate — an estimate only; the real fee is set per shipment after shipping. */
export interface ShippingEstimate {
  shipments: Array<{ index: number; itemIds: string[]; shippingClass: string | null; estimate: number; minCost: number | null; maxCost: number | null }>;
  total: number;
  currency: string;
  isEstimate: true;
  label: { ar: string; en: string };
}

export interface CabinDeliveryState {
  id: string;
  status: string;
  depositStatus: string;
  customerConfirmedAt: string | null;
  disputeOpenedAt: string | null;
  disputeReason: string | null;
  walletPaidAmount: number;
  depositAmount: number;
  transferDue: number;
  disputeWindowDays: number;
  releaseAt: string | null;
}
