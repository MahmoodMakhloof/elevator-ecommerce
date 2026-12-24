import { arabicErrorCode, arabicErrorMessage } from "@/lib/i18n";
import axios, { AxiosError, AxiosInstance } from "axios";
import {
  ApiError,
  BomAlternative,
  BomCoverageReport,
  BomPatternItem,
  Brand,
  BulkItemAction,
  BulkItemsResult,
  CategoryTreeNode,
  ImportReport,
  Item,
  ItemSearchParams,
  Paged,
} from "../types/index";
import {
  AdminCoverageRow,
  RecordServiceReportInput,
  ScheduleServiceVisitInput,
  ServiceRequest,
  ServiceRequestListParams,
  UpsertCoverageEntry,
  UpsertServiceQuoteInput,
} from "../service-requests";
import type {
  AdminCompletedProject,
  AdminOrderReviewPage,
  AdminShowcaseClient,
  CompletedProjectInput,
  ShowcaseClientInput,
} from "../trust";
import type {
  MaintenanceListParams,
  MaintenanceSubscription,
} from "../maintenance";
import type {
  PartnerApplication,
  PartnerApplicationListParams,
  PartnerApplicationPage,
  UpdatePartnerApplicationInput,
} from "../partner-applications";

/**
 * Requests used to have no timeout at all (axios default 0 = wait forever), so
 * a stalled API or proxy left checkout, receipt upload and confirmation
 * spinners up indefinitely. Uploads (multipart) get longer for slow mobile
 * links; everything else fails within REQUEST_TIMEOUT_MS and surfaces as a
 * normal network error the page can retry.
 */
const REQUEST_TIMEOUT_MS = 60_000;
const UPLOAD_TIMEOUT_MS = 300_000;


// Use server-side API_URL for SSR, fallback to client-side NEXT_PUBLIC_API_URL
const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4422/api/v1";

export interface OrderTimelineEvent {
  at: string;
  kind: string;
  subOrderId?: string;
  fromStatus?: string;
  toStatus?: string;
  actor: { kind: "ADMIN" | "CUSTOMER" | "TRADER" | "SYSTEM"; name?: string };
  traderName?: string;
  fromTraderName?: string;
  toTraderName?: string;
  reason?: string;
  details?: Record<string, unknown>;
}

export interface OrderTimeline {
  order: { id: string; orderNumber: string; status: string };
  events: OrderTimelineEvent[];
  journeys: {
    order: string[];
    subOrders: Array<{
      subOrderId: string;
      status: string;
      traderName?: string;
      path: Array<{ status: string; at: string; traderName?: string }>;
    }>;
  };
}

export type PurgeKind = "TRADER" | "USER" | "ORDER";
export type PurgeMode = "PURGE" | "ANONYMIZE";

export interface PurgeBlocker {
  code: string;
  severity: "WARN" | "BLOCK";
  count: number;
  messageAr: string;
  messageEn: string;
}

export interface PurgeTargetOption {
  id: string;
  label: string;
  detail: string;
  tag: string;
  inactive: boolean;
}

export interface PurgePreview {
  kind: PurgeKind;
  id: string;
  mode: PurgeMode;
  targetLabel: string;
  counts: Record<string, number>;
  blockers: PurgeBlocker[];
  requiresForce: boolean;
}

export interface PurgeResult {
  auditId: string;
  targetLabel: string;
  counts: Record<string, number>;
  forced: boolean;
  archiveAvailable: boolean;
}

/** What older permanent deletes left behind (rows whose account no longer exists). */
export interface PurgeLeftovers {
  counts: Record<string, number>;
  total: number;
  /** Averages and counters of remaining accounts to work out again. */
  recounted: number;
  /** Accounts closed with their identity hidden: not deleted, still in the statistics. */
  anonymized: { users: number; traders: number };
}

export interface PurgeAudit {
  id: string;
  performedByEmail: string;
  targetKind: PurgeKind | "LEFTOVERS";
  targetId: string;
  targetLabel: string;
  mode: PurgeMode;
  forced: boolean;
  counts: Record<string, number>;
  createdAt: string;
}

export interface IntegrationClientRow {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  isActive: boolean;
  webhookUrl: string | null;
  webhookSecretVersion: number;
  rateLimitPerMin: number;
  lastUsedAt: string | null;
  createdAt: string;
  pendingEvents?: number;
  deadEvents?: number;
  activeLinks?: number;
}

export interface IntegrationDelivery {
  id: string;
  clientId: string;
  clientName: string;
  eventId: string;
  eventType: string;
  subjectId: string;
  status: "PENDING" | "DELIVERED" | "DEAD";
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  lastStatusCode: number | null;
  deliveredAt: string | null;
  createdAt: string;
}

export interface IntegrationDeliveriesPage {
  items: IntegrationDelivery[];
  total: number;
  page: number;
  limit: number;
  counts: Record<string, number>;
}

export interface AdminAccount {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "ADMIN";
  isActive: boolean;
  /** Granted only from the server shell, never through this API. */
  isSuperAdmin: boolean;
  /** Set when the admin has two-factor on; never the secret itself. */
  totpEnabledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** `POST /auth/login` for an admin with two-factor: no session yet, only this challenge. */
export interface TotpChallenge {
  requiresTotp: true;
  challengeToken: string;
  expiresInSeconds: number;
}

export interface TotpStatus {
  enabled: boolean;
  enabledAt: string | null;
  pendingEnrollment: boolean;
  recoveryCodesRemaining: number;
  /** security.adminTotpRequired */
  required: boolean;
  /** false: the server has no TOTP_ENCRYPTION_KEY, so enrolment is impossible. */
  keyConfigured: boolean;
}

export interface TotpEnrollment {
  secret: string;
  otpauthUrl: string;
  qrDataUrl: string;
  issuer: string;
}

// --- WhatsApp channel -------------------------------------------------------

export type WhatsAppSessionStatus =
  | "STOPPED"
  | "STARTING"
  | "SCAN_QR_CODE"
  | "WORKING"
  | "FAILED"
  | "UNKNOWN";
export type WhatsAppConversationMode = "BOT" | "HUMAN";
export type WhatsAppDirection = "IN" | "OUT";
export type WhatsAppMessageKind = "CUSTOMER" | "AI" | "AGENT" | "NOTIFICATION" | "SYSTEM";
export type WhatsAppMessageStatus = "RECEIVED" | "QUEUED" | "SENT" | "FAILED" | "SKIPPED";

export interface WhatsAppConfig {
  botEnabled: boolean;
  notificationsEnabled: boolean;
  dailyProactiveCap: number;
  maxPerMinute: number;
  handoffHours: number;
  updatedAt?: string;
}

export interface WhatsAppStatus {
  enabled: boolean;
  session: {
    status: WhatsAppSessionStatus;
    me: { id: string; phone: string | null; pushName: string | null } | null;
  };
  config: WhatsAppConfig;
  stats: { sentToday: number; proactiveToday: number; queued: number; failed24h: number };
}

export interface WhatsAppConversationSummary {
  id: string;
  chatId: string;
  phone: string | null;
  displayName: string | null;
  trader: { id: string; companyName: string } | null;
  mode: WhatsAppConversationMode;
  humanUntil?: string | null;
  unread: number;
  lastMessageAt: string | null;
  lastMessage: {
    body: string;
    direction: WhatsAppDirection;
    kind: WhatsAppMessageKind;
    createdAt: string;
  } | null;
}

export interface WhatsAppMessage {
  id: string;
  direction: WhatsAppDirection;
  kind: WhatsAppMessageKind;
  body: string;
  status: WhatsAppMessageStatus;
  createdAt: string;
  sentAt: string | null;
  error: string | null;
  /** A kept photo / voice note: short-lived signed link (no login needed to open it). */
  media?: { kind: "IMAGE" | "VOICE"; mime: string; url: string } | null;
}

export interface WhatsAppConversationPage {
  items: WhatsAppConversationSummary[];
  total: number;
  page: number;
  limit: number;
}

export interface WhatsAppThread {
  conversation: WhatsAppConversationSummary;
  messages: WhatsAppMessage[];
}

export interface ConciergeLine {
  name: string;
  quantity?: number;
  brand?: string;
  partNumber?: string;
}

export interface ConciergeRequestInput {
  source: "WHATSAPP" | "PHONE";
  phone: string;
  name?: string;
  locale?: "ar" | "en";
  countryCode: string;
  regionId?: string;
  city?: string;
  lines: ConciergeLine[];
  description?: string;
  conversationId?: string;
  mediaMessageIds?: string[];
  channel?: string;
  campaign?: string;
  landingPath?: string;
  notify?: boolean;
}

export interface ActAsLookup {
  phone: string;
  exists: boolean;
  eligible: boolean;
  id?: string;
  name?: string;
  role?: "CUSTOMER" | "TRADER" | "CABIN_MANUFACTURER";
  companyName?: string | null;
  /** Opened for them; they have not signed in themselves yet. */
  neverSignedIn?: boolean;
}
export interface ActAsStarted {
  url: string;
  account: { id: string; name: string; role: string; companyName: string | null; created: boolean };
}
export interface ActAsRecent {
  id: string;
  kind: "START" | "WRITE";
  description: string | null;
  admin: string | null;
  customer: { id: string; name: string | null; phone: string | null } | null;
  at: string;
}

export interface ConciergeLookup {
  phone: string;
  exists: boolean;
  shadow: boolean;
  name: string | null;
  locale: string | null;
  requests: number;
}

export interface ConciergeResult {
  request: { id: string; reference?: string | null; title: string };
  customer: { id: string; created: boolean };
  trackingUrl: string | null;
  notified: { sent: true; via: "TEMPLATE" | "TEXT" } | { sent: false; reason: string };
  skippedMedia?: unknown[];
}

export interface ConciergeRecent {
  id: string;
  reference: string | null;
  title: string;
  source: string;
  status: string;
  offersCount: number;
  lineCount: number;
  countryCode: string | null;
  createdAt: string;
  createdBy: { id: string; name: string | null } | null;
  customer: { id: string; name: string | null; phone: string | null; shadow: boolean };
  attribution: { channel: string; utmCampaign: string | null } | null;
}

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    // Create axios config
    const axiosConfig: any = {
      baseURL: API_URL,
      headers: {
        "Content-Type": "application/json",
        // All three Montra apps share one API host, so they share one cookie
        // jar. This tells the API to read (and write) the admin panel's own
        // session cookie — without it, signing into the trader dashboard
        // replaced this session and every request came back 403.
        "X-Montra-App": "admin",
      },
    };

    // SSR against a self-signed local backend needs relaxed TLS, but
    // production must always verify certificates.
    if (typeof window === "undefined" && process.env.NODE_ENV !== "production") {
      const https = require("https");
      axiosConfig.httpsAgent = new https.Agent({
        rejectUnauthorized: false,
      });
    }

    this.client = axios.create({ ...axiosConfig, withCredentials: true, timeout: REQUEST_TIMEOUT_MS });
    this.client.interceptors.request.use((config) => {
      if (typeof FormData !== "undefined" && config.data instanceof FormData && config.timeout === REQUEST_TIMEOUT_MS) {
        config.timeout = UPLOAD_TIMEOUT_MS;
      }
      return config;
    });

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError<ApiError>) => {
        if (error.response?.status === 401) {
          // Never force-navigate while already on /login: checkAuth() issues
          // an unauthenticated /auth/me on every load of this page, and a 401
          // there is expected, not a session loss. Redirecting to the same
          // URL still triggers a full reload, which re-runs checkAuth() and
          // re-401s forever (an infinite reload loop, once per page load).
          if (typeof window !== "undefined" && window.location.pathname !== "/login") {
            window.location.href = "/login";
          }
        }
        // "Two-factor required" is on and this admin has not enrolled: the API
        // answers every route but the setup ones with 403 TOTP_ENROLLMENT_REQUIRED.
        // Send them to the setup page (the one place they can still act).
        if (
          error.response?.status === 403 &&
          error.response?.data?.error === "TOTP_ENROLLMENT_REQUIRED" &&
          typeof window !== "undefined" &&
          !window.location.pathname.startsWith("/dashboard/security")
        ) {
          window.location.href = "/dashboard/security?required=1";
        }
        const originalMessage = error.response?.data?.message ?? error.message;
        // A machine-readable `error` code wins over the prose: the API can
        // reword the message without the UI falling back to a generic failure.
        const message =
          arabicErrorCode(error.response?.data?.error) ??
          arabicErrorMessage(originalMessage, error.response?.status);
        // Retain the server detail for diagnostics while displaying Arabic errors.
        Object.assign(error, { originalMessage });
        error.message = message;
        if (error.response?.data && typeof error.response.data === "object") {
          error.response.data = { ...error.response.data, message };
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

  /** Login step 2 for an admin with two-factor. Exactly one of `code` / `recoveryCode`. */
  async loginTotp(data: { challengeToken: string; code?: string; recoveryCode?: string }) {
    const response = await this.client.post("/auth/login/totp", data);
    return response.data;
  }

  async getTotpStatus() {
    return (await this.client.get("/auth/totp/status")).data as TotpStatus;
  }

  async startTotpEnrollment() {
    return (await this.client.post("/auth/totp/enroll")).data as TotpEnrollment;
  }

  /** Returns the 10 recovery codes — shown once, never retrievable again. */
  async confirmTotpEnrollment(code: string) {
    return (await this.client.post("/auth/totp/confirm", { code })).data as { recoveryCodes: string[] };
  }

  async disableTotp(data: { password: string; code?: string; recoveryCode?: string }) {
    return (await this.client.post("/auth/totp/disable", data)).data as { enabled: false };
  }

  async resetAdminTotp(id: string) {
    return (await this.client.post(`/superadmin/admins/${id}/totp/reset`)).data as { reset: true; hadTotp: boolean };
  }

  async logout() {
    const response = await this.client.post("/auth/logout", {});
    return response.data;
  }

  async getCurrentUser() {
    const response = await this.client.get("/auth/me");
    return response.data;
  }

  // Admin methods
  async getAdminStats() {
    const response = await this.client.get("/admin/stats");
    return response.data;
  }

  async getAdminAnalytics() {
    const response = await this.client.get("/admin/analytics");
    return response.data;
  }

  /** Returns, cabins, service requests and project funnel over the last `days`. */
  async getOperationsAnalytics(days: number) {
    const response = await this.client.get("/admin/analytics/operations", { params: { days } });
    return response.data;
  }

  async getLedgerEntries(params?: {
    userId?: string;
    orderId?: string;
    entryType?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const response = await this.client.get("/admin/ledger/entries", {
      params,
    });
    return response.data;
  }

  // Financial methods
  async getTradersBalances() {
    const response = await this.client.get("/admin/financial/traders");
    return response.data;
  }

  async getTraderBalanceDetails(traderId: string) {
    const response = await this.client.get(`/admin/financial/traders/${traderId}`);
    return response.data;
  }

  async getTraderBalanceBreakdown(traderId: string) {
    const response = await this.client.get(`/admin/financial/traders/${traderId}/breakdown`);
    return response.data;
  }

  async getTraderBalanceBreakdownUnified(traderId: string) {
    const response = await this.client.get(`/admin/financial/traders/${traderId}/breakdown-unified`);
    return response.data;
  }

  async getOrderFinancialDetails(orderId: string) {
    const response = await this.client.get(`/admin/financial/orders/${orderId}`);
    return response.data;
  }

  async getUserLedgerBalance(userId: string) {
    const response = await this.client.get(`/admin/ledger/user/${userId}/balance`);
    return response.data;
  }

  async getLedgerAnalytics(params?: {
    startDate?: string;
    endDate?: string;
  }) {
    const response = await this.client.get("/admin/ledger/analytics", {
      params,
    });
    return response.data;
  }

  async getAdminPricingSettings(): Promise<{
    commissionBands?: { upTo: number | null; rate: number }[];
    commissionBandsActive?: boolean;
    commissionRate: number;
    commissionRatePercent: number;
    commissionMaxCap: number;
    minimumMarginRate?: number;
    minimumMarginRatePercent?: number;
    cabinCommissionRatePercent?: number;
    creditLimitDefault?: number;
    cabinDepositPercent?: number;
    cabinDepositPercentDisplay?: number;
    returnWindowDays?: number;
    listingStaleDays?: number;
    reliabilityMinScore?: number;
    loyaltyEnabled?: boolean;
    loyaltyWindowDays?: number;
    loyaltySilverThreshold?: number;
    loyaltyGoldThreshold?: number;
    loyaltySilverDiscountPercent?: number;
    loyaltyGoldDiscountPercent?: number;
    loyaltyMarginGuardPercent?: number;
    loyaltyMonthlyCap?: number;
    orderDepositEnabled?: boolean;
    orderDepositPercent?: number; // fraction
    currency: string;
    examples: Array<{
      supplierPrice: number;
      commission: number;
      effectiveRatePercent?: number;
      minimumRequired?: number;
      finalPrice: number;
    }>;
    updatedAt?: string;
    /** Newest stored pricing row (ISO); send back as expectedVersion on save. */
    version?: string | null;
  }> {
    const response = await this.client.get("/admin/settings/pricing");
    return response.data;
  }

  async updateAdminPricingSettings(data: {
    commissionRate?: number;
    commissionMaxCap?: number;
    minimumMarginRate?: number;
    cabinCommissionRate?: number; // percent points 0..100
    creditLimitDefault?: number; // EGP, >= 0 (0 disables)
    cabinDepositPercent?: number; // fraction 0..1
    returnWindowDays?: number; // 1..60
    listingStaleDays?: number; // >= 0
    reliabilityMinScore?: number; // 0..100
    commissionBands?: { upTo: number | null; rate: number }[]; // marginal brackets; last upTo=null
    loyaltyEnabled?: boolean;
    loyaltyWindowDays?: number; // 7..365
    loyaltySilverThreshold?: number; // EGP, >= 0
    loyaltyGoldThreshold?: number; // EGP, > silver
    loyaltySilverDiscount?: number; // fraction 0..1
    loyaltyGoldDiscount?: number; // fraction 0..1
    loyaltyMarginGuard?: number; // fraction 0..1
    loyaltyMonthlyCap?: number; // EGP, >= 0 (0 = no cap)
    orderDepositEnabled?: boolean;
    orderDepositPercent?: number; // fraction 0.01..0.99
    /** `version` from getAdminPricingSettings; keys changed since are refused with 409. */
    expectedVersion?: string;
  }) {
    const response = await this.client.patch("/admin/settings/pricing", data);
    return response.data;
  }

  async getOrderDeposits() { return (await this.client.get('/orders/pending-deposit')).data; }
  async settleOrderDeposit(id: string, action: 'CONFIRM' | 'WAIVE' | 'REJECT', reason?: string) {
    return (await this.client.patch(`/orders/${id}/deposit`, { action, reason })).data;
  }
  // Unified settings screen: the backend registry decides which keys exist,
  // which tab they belong to and how they validate.
  async getUnifiedSettings() {
    const response = await this.client.get("/admin/settings/all");
    return response.data as {
      tabs: Array<{ id: string; label: string; description: string }>;
      /** The ten business domains, in display order (unified «الإعدادات» screen). */
      domains: Array<{ id: string; labelAr: string; labelEn: string; descriptionAr: string; descriptionEn: string }>;
      definitions: Array<{
        key: string;
        /** Legacy tab; null for keys shown only on the unified screen. */
        tab: string | null;
        domain: string;
        type: string;
        label: string;
        description: string | null;
        labelEn: string | null;
        descriptionEn: string | null;
        placeholder: string | null;
        min?: number | null;
        max?: number | null;
        defaultValue?: string;
        options?: Array<{ value: string; labelAr: string; labelEn: string }> | null;
        profitSwitch?: boolean;
        profitOffValue?: string | null;
        /** Edited on a specialised page; read-only on the unified screen. */
        adminHref?: string | null;
      }>;
      values: Record<string, string>;
      /** Per-key version (ISO updatedAt; null = default, never saved). Send back as expectedVersions. */
      versions: Record<string, string | null>;
    };
  }

  async updateUnifiedSettings(
    values: Record<string, string>,
    expectedVersions?: Record<string, string | null>,
    /** Typed confirmations to open a profit switch early (audit-logged; see lib/monetization.ts). */
    confirmOpen?: string[],
  ) {
    const response = await this.client.patch("/admin/settings/all", { values, expectedVersions, ...(confirmOpen?.length ? { confirmOpen } : {}) });
    return response.data;
  }

  /**
   * Values + versions for specific registry keys, from the registry-backed
   * endpoint. Specialised editors read through this (not the raw key/value
   * list) so they see the same value and default the unified screen shows.
   */
  async getRegistryValues(keys: string[]) {
    const data = await this.getUnifiedSettings();
    const values: Record<string, string> = {};
    const versions: Record<string, string | null> = {};
    for (const key of keys) {
      values[key] = data.values[key] ?? "";
      versions[key] = data.versions?.[key] ?? null;
    }
    return { values, versions };
  }


  async getSystemSettings() {
    const response = await this.client.get("/admin/settings");
    return response.data;
  }

  /** `expectedUpdatedAt` = the version the editor read; a newer stored row is refused with 409. */
  async updateSystemSettings(
    settings: Array<{ key: string; value: string; expectedUpdatedAt?: string | null }>,
  ) {
    const response = await this.client.patch("/admin/settings", settings);
    return response.data;
  }

  // Company settings (shown on invoices and delivery notes)
  async getCompanySettings(keys?: string[]) {
    const url = keys && keys.length > 0 ? `/company-settings/keys?keys=${encodeURIComponent(keys.join(','))}` : "/company-settings/all";
    const response = await this.client.get(url);
    return response.data as Array<{ key: string; value: string }>;
  }

  async setCompanySettings(
    settings: Array<{ key: string; value: string; expectedUpdatedAt?: string | null }>,
  ) {
    const response = await this.client.post("/company-settings/batch", settings);
    return response.data;
  }

  // Traders methods
  async getTraders() {
    const response = await this.client.get("/traders/admin/all");
    return response.data;
  }

  async getTrader(id: string) {
    const response = await this.client.get(`/traders/${id}`);
    return response.data;
  }

  /** Capabilities + members of one business (read-only, admin). */
  async getBusinessTeam(businessId: string) {
    const response = await this.client.get(`/admin/business/${businessId}/team`);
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

  async updateTrader(
    id: string,
    data: {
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
      isActive?: boolean;
      isVerified?: boolean;
      customCommissionRate?: number | null; // percent points, null = global default
      creditLimit?: number | null; // EGP, null = global default, 0 = unlimited
      reliabilityScore?: number; // 0..100
      brandAuthorizations?: Array<{
        brand: string;
        docUrl?: string;
        verifiedAt?: string;
      }>;
    }
  ) {
    const response = await this.client.patch(`/traders/admin/${id}`, data);
    return response.data;
  }

  async deleteTrader(id: string) {
    const response = await this.client.delete(`/traders/admin/${id}`);
    return response.data;
  }

  // Products methods
  async getProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    traderId?: string;
    isActive?: boolean;
  }) {
    const response = await this.client.get("/items", { params });
    return response.data;
  }

  async getProduct(id: string) {
    const response = await this.client.get(`/items/${id}`);
    return response.data;
  }

  async createProduct(data: FormData | Record<string, unknown>) {
    const response = await this.client.post("/items", data, {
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
    const response = await this.client.patch(`/items/${id}`, data, {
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
    const response = await this.client.delete(`/items/${id}`);
    return response.data;
  }

  // Orders methods
  /** `limit`: only the newest N orders (the dashboard's recent list). */
  async getOrders(params?: { limit?: number }) {
    const response = await this.client.get("/orders", { params });
    return response.data;
  }

  async getOrder(id: string) {
    const response = await this.client.get(`/orders/${id}`);
    return response.data;
  }

  async updateOrderStatus(id: string, status: string) {
    const response = await this.client.patch(`/orders/${id}/status`, {
      status,
    });
    return response.data;
  }

  // SubOrder methods (new system)
  async getSubOrdersByOrder(orderId: string) {
    try {
      const response = await this.client.get(`/sub-orders/order/${orderId}`);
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

  async getSubOrder(subOrderId: string) {
    const response = await this.client.get(`/sub-orders/${subOrderId}`);
    return response.data;
  }

  async getAvailableTradersForSubOrder(subOrderId: string) {
    const response = await this.client.get(`/sub-orders/${subOrderId}/available-traders`);
    return response.data;
  }

  /** Manual assignment = an audited override of the supplier selection; `reason` is recorded. */
  async assignSubOrder(subOrderId: string, traderId: string, reason?: string) {
    const response = await this.client.post(`/sub-orders/${subOrderId}/assign`, {
      traderId,
      ...(reason ? { reason } : {}),
    });
    return response.data;
  }

  /** Take a sub-order back from its trader (before it ships). */
  async unassignSubOrder(subOrderId: string, reason: string) {
    return (await this.client.post(`/sub-orders/${subOrderId}/unassign`, { reason })).data;
  }

  /** Move a sub-order to another trader (before it ships). */
  async reassignSubOrder(subOrderId: string, traderId: string, reason: string) {
    return (await this.client.post(`/sub-orders/${subOrderId}/reassign`, { traderId, reason })).data;
  }

  /** Move a sub-order forward on the trader's behalf, or cancel it. */
  async adminUpdateSubOrderStatus(
    subOrderId: string,
    data: { status: "SHIPPED" | "DELIVERED" | "CANCELLED"; reason?: string; shippingClass?: string }
  ) {
    return (await this.client.post(`/sub-orders/${subOrderId}/admin-status`, data)).data;
  }

  /** Admin overrides one shipment's delivery fee (SHIPPED / DELIVERY_FAILED only). */
  async overrideDeliveryFee(subOrderId: string, amount: number, reason: string) {
    return (await this.client.post(`/sub-orders/${subOrderId}/admin-delivery-fee`, { amount, reason })).data;
  }

  async reportSubOrderDeliveryFailure(subOrderId: string, reason: string, notes?: string) {
    return (await this.client.post(`/sub-orders/${subOrderId}/delivery-failed`, { reason, notes })).data;
  }

  /** Admin rules on a supplier's customer-fault delivery-failure claim. */
  async reviewCustomerFaultPenalty(subOrderId: string, action: "CONFIRM" | "DISMISS", note?: string) {
    return (await this.client.post(`/sub-orders/${subOrderId}/delivery-failure/review`, { action, note })).data;
  }

  /** Everything that happened to an order, and the path each part took. */
  async getOrderTimeline(orderId: string): Promise<OrderTimeline> {
    return (await this.client.get(`/orders/${orderId}/timeline`)).data;
  }

  async rescheduleFailedDelivery(subOrderId: string, notes?: string) {
    const response = await this.client.post(`/sub-orders/${subOrderId}/reschedule`, {
      notes,
    });
    return response.data;
  }

  async getAvailableTradersForItem(itemId: string, quantity: number = 1) {
    // This is item-level, but now we work with SubOrders
    // Keeping for backward compatibility but should be updated
    const response = await this.client.get(`/orders/items/${itemId}/available-traders?quantity=${quantity}`);
    return response.data;
  }

  // Categories methods
  async getCategories(includeChildren: boolean = true) {
    const endpoint = includeChildren ? "/categories" : "/categories/flat";
    const response = await this.client.get(endpoint);
    return response.data;
  }

  /**
   * The admin taxonomy view: inactive categories included, and item counts that
   * are DIRECT (not rolled up) so it is visible which node actually holds
   * products. getCategories() is the storefront-shaped one.
   */
  async getCategoryTree(): Promise<CategoryTreeNode[]> {
    const response = await this.client.get("/categories/tree");
    return response.data;
  }

  async getParentCategories() {
    const response = await this.client.get("/categories/parents");
    return response.data;
  }

  async getCategory(id: string) {
    const response = await this.client.get(`/categories/${id}`);
    return response.data;
  }

  async createCategory(data: {
    name: string;
    nameAr?: string;
    slug: string;
    description?: string;
    descriptionAr?: string;
    image?: string;
    parentId?: string;
    order?: number;
  }) {
    const response = await this.client.post("/categories", data);
    return response.data;
  }

  async updateCategory(id: string, data: Partial<Record<string, unknown>>) {
    const response = await this.client.patch(`/categories/${id}`, data);
    return response.data;
  }

  async deleteCategory(id: string) {
    const response = await this.client.delete(`/categories/${id}`);
    return response.data;
  }

  // Brands methods

  /** Admin listing: pass includeInactive so deactivated brands stay editable. */
  async getBrands(includeInactive = false): Promise<Brand[]> {
    const response = await this.client.get("/brands", {
      params: includeInactive ? { includeInactive: true } : {},
    });
    return response.data;
  }

  async getBrand(id: string): Promise<Brand> {
    const response = await this.client.get(`/brands/${id}`);
    return response.data;
  }

  async createBrand(data: {
    name: string;
    nameAr?: string;
    slug?: string;
    logo?: string;
    description?: string;
    descriptionAr?: string;
    order?: number;
    isActive?: boolean;
  }) {
    const response = await this.client.post("/brands", data);
    return response.data;
  }

  async updateBrand(id: string, data: Partial<Record<string, unknown>>) {
    const response = await this.client.patch(`/brands/${id}`, data);
    return response.data;
  }

  async deleteBrand(id: string) {
    const response = await this.client.delete(`/brands/${id}`);
    return response.data;
  }

  // Users methods
  async getUsers() {
    // Note: This endpoint might need to be added to backend
    const response = await this.client.get("/users");
    return response.data;
  }

  async getUser(id: string) {
    // Note: This endpoint might need to be added to backend
    const response = await this.client.get(`/users/${id}`);
    return response.data;
  }

  async updateUser(id: string, data: { isActive?: boolean; role?: string }) {
    // Note: This endpoint might need to be added to backend
    const response = await this.client.patch(`/users/${id}`, data);
    return response.data;
  }

  // Support tickets methods
  async getSupportTickets() {
    const response = await this.client.get("/support/tickets");
    return response.data;
  }

  async getSupportTicket(id: string) {
    const response = await this.client.get(`/support/tickets/${id}`);
    return response.data;
  }

  async updateTicketStatus(id: string, status: string) {
    const response = await this.client.patch(`/support/tickets/${id}/status`, {
      status,
    });
    return response.data;
  }

  async getSupportTicketMessages(id: string) {
    const response = await this.client.get(`/support/tickets/${id}/messages`);
    return response.data;
  }

  /** Reply with text and/or up to 4 photo URLs from /upload/image. */
  async addSupportTicketMessage(id: string, body: string, attachments: string[] = []) {
    const response = await this.client.post(`/support/tickets/${id}/messages`, {
      body,
      ...(attachments.length ? { attachments } : {}),
    });
    return response.data;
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

  // Activity Logs methods
  async getActivityLogs(params?: {
    type?: string;
    entityType?: string;
    entityId?: string;
    limit?: number;
    offset?: number;
  }) {
    const response = await this.client.get("/activity-logs", { params });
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

  // Review moderation (public Montra rating)
  async getAdminReviews(params?: { page?: number; limit?: number }) {
    return (await this.client.get("/admin/reviews", { params })).data as AdminOrderReviewPage;
  }

  async setReviewVisibility(orderId: string, isPublic: boolean) {
    return (await this.client.patch(`/admin/reviews/order/${orderId}/visibility`, { isPublic })).data;
  }

  // Completed projects gallery
  async getCompletedProjects() {
    return (await this.client.get("/admin/completed-projects")).data as AdminCompletedProject[];
  }

  async createCompletedProject(data: CompletedProjectInput) {
    return (await this.client.post("/admin/completed-projects", data)).data as AdminCompletedProject;
  }

  async updateCompletedProject(id: string, data: Partial<CompletedProjectInput>) {
    return (await this.client.patch(`/admin/completed-projects/${id}`, data)).data as AdminCompletedProject;
  }

  async deleteCompletedProject(id: string) {
    return (await this.client.delete(`/admin/completed-projects/${id}`)).data;
  }

  // Showcase clients ("أهم عملائنا")
  async getShowcaseClients() {
    return (await this.client.get("/admin/showcase-clients")).data as AdminShowcaseClient[];
  }

  async createShowcaseClient(data: ShowcaseClientInput) {
    return (await this.client.post("/admin/showcase-clients", data)).data as AdminShowcaseClient;
  }

  async updateShowcaseClient(id: string, data: Partial<ShowcaseClientInput>) {
    return (await this.client.patch(`/admin/showcase-clients/${id}`, data)).data as AdminShowcaseClient;
  }

  async deleteShowcaseClient(id: string) {
    return (await this.client.delete(`/admin/showcase-clients/${id}`)).data;
  }

  // Banner methods
  async getBanners(activeOnly?: boolean) {
    const response = await this.client.get("/banners", {
      params: activeOnly ? { activeOnly: true } : {},
    });
    return response.data;
  }

  async getBanner(id: string) {
    const response = await this.client.get(`/banners/${id}`);
    return response.data;
  }

  async createBanner(data: {
    title: string;
    titleAr?: string;
    description?: string;
    descriptionAr?: string;
    eyebrow?: string;
    eyebrowAr?: string;
    services?: string[];
    image: string;
    link?: string;
    order?: number;
    isActive?: boolean;
  }) {
    const response = await this.client.post("/banners", data);
    return response.data;
  }

  async updateBanner(
    id: string,
    data: {
      title?: string;
      titleAr?: string;
      description?: string;
      descriptionAr?: string;
      eyebrow?: string;
      eyebrowAr?: string;
      services?: string[];
      image?: string;
      link?: string;
      order?: number;
      isActive?: boolean;
    }
  ) {
    const response = await this.client.patch(`/banners/${id}`, data);
    return response.data;
  }

  async deleteBanner(id: string) {
    const response = await this.client.delete(`/banners/${id}`);
    return response.data;
  }

  // Blog methods
  async getBlogPostsAdmin(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const response = await this.client.get("/blog-posts/admin", { params });
    return response.data;
  }

  async getBlogPost(id: string) {
    const response = await this.client.get(`/blog-posts/admin/${id}`);
    return response.data;
  }

  async createBlogPost(data: Record<string, unknown>) {
    const response = await this.client.post("/blog-posts", data);
    return response.data;
  }

  async updateBlogPost(id: string, data: Record<string, unknown>) {
    const response = await this.client.patch(`/blog-posts/${id}`, data);
    return response.data;
  }

  async deleteBlogPost(id: string) {
    const response = await this.client.delete(`/blog-posts/${id}`);
    return response.data;
  }

  async getBlogCategoriesAdmin() {
    const response = await this.client.get("/blog-categories/admin");
    return response.data;
  }

  async createBlogCategory(data: Record<string, unknown>) {
    const response = await this.client.post("/blog-categories", data);
    return response.data;
  }

  async updateBlogCategory(id: string, data: Record<string, unknown>) {
    const response = await this.client.patch(`/blog-categories/${id}`, data);
    return response.data;
  }

  async deleteBlogCategory(id: string) {
    const response = await this.client.delete(`/blog-categories/${id}`);
    return response.data;
  }

  // BOM Patterns methods
  async getBomPatterns() {
    const response = await this.client.get("/bom-patterns");
    return response.data;
  }

  async getBomPattern(id: string) {
    const response = await this.client.get(`/bom-patterns/${id}`);
    return response.data;
  }

  async createBomPattern(data: {
    name: string;
    description?: string;
    isActive?: boolean;
    priority?: number;
    items?: Array<
      Partial<BomPatternItem> & { bomCategory: string; productRole: string; quantityFormula: string; unit: string }
    >;
  }) {
    const response = await this.client.post("/bom-patterns", data);
    return response.data;
  }

  async updateBomPattern(
    id: string,
    data: {
      name: string;
      description?: string;
      isActive?: boolean;
      priority?: number;
      items?: Array<
        Partial<BomPatternItem> & { bomCategory: string; productRole: string; quantityFormula: string; unit: string }
      >;
    }
  ) {
    const response = await this.client.patch(`/bom-patterns/${id}`, data);
    return response.data;
  }

  async deleteBomPattern(id: string) {
    const response = await this.client.delete(`/bom-patterns/${id}`);
    return response.data;
  }

  async getBomCoverage(patternId?: string): Promise<BomCoverageReport> {
    const response = await this.client.get("/bom-patterns/coverage", { params: patternId ? { patternId } : {} });
    return response.data;
  }

  async setBomExclusions(patternId: string, exclusions: { categoryIds: string[]; itemIds: string[] }): Promise<BomCoverageReport> {
    const response = await this.client.put(`/bom-patterns/${patternId}/exclusions`, exclusions);
    return response.data;
  }

  async previewBomAlternative(alternative: BomAlternative): Promise<{ matchCount: number; suppliedCount: number; sample: Array<{ id: string; name: string }> }> {
    const response = await this.client.post("/bom-patterns/preview-alternative", { alternative });
    return response.data;
  }

  // Item Requests methods (Admin review of supplier-proposed items)
  async getItemRequests(status?: string) {
    const response = await this.client.get("/item-requests", {
      params: status ? { status } : {},
    });
    return response.data;
  }

  async approveItemRequest(
    id: string,
    overrides: {
      name?: string;
      nameAr?: string;
      description?: string;
      descriptionAr?: string;
      categoryId?: string;
      brand?: string;
    } = {}
  ) {
    const response = await this.client.patch(
      `/item-requests/${id}/approve`,
      overrides
    );
    return response.data;
  }

  async mergeItemRequest(id: string, itemId: string) {
    const response = await this.client.patch(`/item-requests/${id}/merge`, {
      itemId,
    });
    return response.data;
  }

  async rejectItemRequest(id: string, reason: string) {
    const response = await this.client.patch(`/item-requests/${id}/reject`, {
      reason,
    });
    return response.data;
  }

  // Partner applications (supplier / cabin-factory join requests)
  async getPartnerApplications(
    params: PartnerApplicationListParams = {},
  ): Promise<PartnerApplicationPage> {
    const query: Record<string, string | number> = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") query[key] = value;
    });
    const response = await this.client.get("/admin/partner-applications", {
      params: query,
    });
    return response.data;
  }

  async updatePartnerApplication(
    id: string,
    body: UpdatePartnerApplicationInput,
  ): Promise<PartnerApplication> {
    const response = await this.client.patch(
      `/admin/partner-applications/${id}`,
      body,
    );
    return response.data;
  }

  // Quote requests (storefront carts with unpriced products; Montra supplies them)
  // ── Open market: part requests ────────────────────────────────────────────

  async getPartRequests(params: { status?: string; noOffers?: boolean; countryCode?: string; search?: string; page?: number; limit?: number } = {}) {
    const query: Record<string, string | number> = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "" && value !== false) query[key] = value === true ? "true" : (value as string | number);
    });
    return (await this.client.get("/admin/part-requests", { params: query })).data;
  }

  async getPartRequest(id: string) {
    return (await this.client.get(`/admin/part-requests/${encodeURIComponent(id)}`)).data;
  }

  // ── Customer verification (technicians / companies) ───────────────────────

  async getVerifications(params: { status?: string; countryCode?: string; page?: number; limit?: number } = {}) {
    const query: Record<string, string | number> = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") query[key] = value as string | number;
    });
    return (await this.client.get("/admin/verifications", { params: query })).data;
  }

  async getVerification(id: string) {
    return (await this.client.get(`/admin/verifications/${encodeURIComponent(id)}`)).data;
  }

  async approveVerification(id: string) {
    return (await this.client.post(`/admin/verifications/${encodeURIComponent(id)}/approve`)).data;
  }

  async rejectVerification(id: string, reason: string) {
    return (await this.client.post(`/admin/verifications/${encodeURIComponent(id)}/reject`, { reason })).data;
  }

  async revokeVerification(userId: string) {
    return (await this.client.post(`/admin/verifications/users/${encodeURIComponent(userId)}/revoke`)).data;
  }

  // ── Countries ─────────────────────────────────────────────────────────────

  async getAdminCountries() {
    return (await this.client.get("/admin/geo/countries")).data;
  }

  async updateCountry(
    code: string,
    data: {
      isEnabled?: boolean;
      /** The parts store (cart/checkout) ships to this country (backend geo/store-countries.ts). */
      storeEnabled?: boolean;
      vatRate?: number;
      weekendDays?: number[];
      currencyDecimals?: number;
      sortOrder?: number;
      proDocs?: Record<string, string[]>;
      /** Commercial config (docs/GEOGRAPHY.md). */
      currency?: string;
      mobilePattern?: string | null;
      phoneMinLength?: number | null;
      phoneMaxLength?: number | null;
      paymentMethods?: string[];
      defaultLocale?: string;
    },
  ) {
    return (await this.client.patch(`/admin/geo/countries/${encodeURIComponent(code)}`, data)).data;
  }

  /** Creates/refreshes a region's delivery zone (store countries; needs coordinates). */
  async ensureRegionZone(id: string) {
    return (await this.client.post(`/admin/geo/regions/${encodeURIComponent(id)}/zone`)).data;
  }

  /** Legacy sections not linked to a region yet, each with a suggested region. */
  async getLegacySections() {
    return (await this.client.get("/admin/geo/legacy-sections")).data;
  }

  async linkLegacySection(id: string, regionId: string | null) {
    return (await this.client.patch(`/admin/geo/legacy-sections/${encodeURIComponent(id)}`, { regionId })).data;
  }

  /** Maps legacy governorate texts to regions where still empty. */
  async backfillRegions() {
    return (await this.client.post("/admin/geo/backfill-regions")).data;
  }

  // ── Open market admin operations (moderation, reports, KPIs, regions) ────

  async getCountryRegions(code: string) {
    return (await this.client.get(`/admin/geo/countries/${encodeURIComponent(code)}/regions`)).data;
  }

  async addRegion(code: string, data: { nameAr: string; nameEn: string; latitude?: number; longitude?: number; ordersEnabled?: boolean }) {
    return (await this.client.post(`/admin/geo/countries/${encodeURIComponent(code)}/regions`, data)).data;
  }

  async updateRegion(
    id: string,
    data: { nameAr?: string; nameEn?: string; sortOrder?: number; isActive?: boolean; ordersEnabled?: boolean; latitude?: number | null; longitude?: number | null },
  ) {
    return (await this.client.patch(`/admin/geo/regions/${encodeURIComponent(id)}`, data)).data;
  }

  async deleteRegion(id: string) {
    return (await this.client.delete(`/admin/geo/regions/${encodeURIComponent(id)}`)).data;
  }

  async getMarketKpis(params: { from?: string; to?: string; countryCode?: string } = {}) {
    return (await this.client.get("/admin/market/kpis", { params: compactParams(params) })).data;
  }

  async hidePartRequest(id: string, reason: string) {
    return (await this.client.post(`/admin/market/requests/${encodeURIComponent(id)}/hide`, { reason })).data;
  }

  async unhidePartRequest(id: string) {
    return (await this.client.post(`/admin/market/requests/${encodeURIComponent(id)}/unhide`)).data;
  }

  async closePartRequest(id: string, reason?: string) {
    return (await this.client.post(`/admin/market/requests/${encodeURIComponent(id)}/close`, reason ? { reason } : {})).data;
  }

  async redispatchPartRequest(id: string): Promise<{ newTraders: number; reminded: number }> {
    return (await this.client.post(`/admin/market/requests/${encodeURIComponent(id)}/redispatch`)).data;
  }

  async getInviteCandidates(id: string, params: { search?: string; countryCode?: string; categoryId?: string; limit?: number } = {}) {
    return (await this.client.get(`/admin/market/requests/${encodeURIComponent(id)}/invite-candidates`, { params: compactParams(params) })).data;
  }

  async inviteTraders(id: string, traderIds: string[]): Promise<{ invited: number; skipped: number }> {
    return (await this.client.post(`/admin/market/requests/${encodeURIComponent(id)}/invite`, { traderIds })).data;
  }

  async hidePartOffer(id: string, reason: string) {
    return (await this.client.post(`/admin/market/offers/${encodeURIComponent(id)}/hide`, { reason })).data;
  }

  async unhidePartOffer(id: string) {
    return (await this.client.post(`/admin/market/offers/${encodeURIComponent(id)}/unhide`)).data;
  }

  async getMutedTraders(countryCode?: string) {
    return (await this.client.get("/admin/market/traders/muted", { params: compactParams({ countryCode }) })).data;
  }

  /** A trader's monthly performance report (growth item 6), as the trader sees it. */
  async getTraderReport(id: string, period: "current" | "previous") {
    return (await this.client.get(`/admin/market/traders/${encodeURIComponent(id)}/report`, { params: { period } })).data;
  }

  async muteTrader(id: string, data: { reason: string; until?: string }) {
    return (await this.client.post(`/admin/market/traders/${encodeURIComponent(id)}/mute`, data)).data;
  }

  async unmuteTrader(id: string) {
    return (await this.client.post(`/admin/market/traders/${encodeURIComponent(id)}/unmute`)).data;
  }

  async getMarketReports(params: { status?: string; targetType?: string; countryCode?: string; page?: number; limit?: number } = {}) {
    return (await this.client.get("/admin/market/reports", { params: compactParams(params) })).data;
  }

  async resolveMarketReport(id: string, data: { action: string; note?: string; muteUntil?: string; reviewId?: string }) {
    return (await this.client.post(`/admin/market/reports/${encodeURIComponent(id)}/resolve`, data)).data;
  }

  async getMarketReviews(params: { page?: number; limit?: number; hidden?: boolean; countryCode?: string } = {}) {
    return (await this.client.get("/admin/reviews/market", { params: compactParams(params) })).data;
  }

  async setMarketReviewVisibility(id: string, isPublic: boolean) {
    return (await this.client.patch(`/admin/reviews/market/${encodeURIComponent(id)}/visibility`, { isPublic })).data;
  }

  /** Trader with phone sign-in, country, categories and export countries (POST /traders/admin). */
  async createTraderAdmin(data: {
    name: string;
    /** Required unless `light` (then it defaults to the name). */
    companyName?: string;
    /** «تاجر خفيف»: WhatsApp-only trader (name, phone, governorate, categories). */
    light?: boolean;
    phone: string;
    countryCode: string;
    email?: string;
    password?: string;
    description?: string;
    commercialRecord?: string;
    taxId?: string;
    address?: string;
    city?: string;
    governorate?: string;
    interestCategoryIds?: string[];
    servedCountries?: string[];
    isFoundingTrader?: boolean;
    partnerApplicationId?: string;
  }) {
    return (await this.client.post("/traders/admin", data)).data as { warnings: string[]; traderProfile: { id: string } | null };
  }

  async getTraderMarketProfile(id: string) {
    return (await this.client.get(`/traders/admin/${encodeURIComponent(id)}/market`)).data;
  }

  async updateTraderMarketProfile(id: string, data: { countryCode?: string; interestCategoryIds?: string[]; servedCountries?: string[] }) {
    return (await this.client.patch(`/traders/admin/${encodeURIComponent(id)}`, data)).data as { warnings?: string[] };
  }

  async approvePartnerApplication(
    id: string,
    data: { countryCode?: string; interestCategoryIds?: string[]; servedCountries?: string[]; email?: string; adminNotes?: string } = {},
  ) {
    return (await this.client.post(`/admin/partner-applications/${encodeURIComponent(id)}/approve`, data)).data as {
      loginPhone: string | null;
      /** Email set on the account (dialog or application); a temporary password was generated for it. */
      loginEmail?: string | null;
      /** The temporary password email was accepted by the mail service (the password is never returned). */
      temporaryPasswordEmailed?: boolean;
      warnings: string[];
      trader: { id: string } | null;
    };
  }

  /** A path the API returned ("/api/v1/files/…") as an absolute URL on the API host. */
  apiFileUrl(path: string): string {
    if (/^https?:\/\//.test(path)) return path;
    try {
      return new URL(path, API_URL).toString();
    } catch {
      return path;
    }
  }

  // Supplier-listing price review (price deviation guard)
  async getPendingReviewListings() {
    const response = await this.client.get("/admin/listings/pending-review");
    return response.data;
  }

  async reviewListing(id: string, action: "APPROVE" | "REJECT") {
    const response = await this.client.patch(`/admin/listings/${id}/review`, {
      action,
    });
    return response.data;
  }

  async getListingPriceHistory(id: string) {
    const response = await this.client.get(
      `/admin/listings/${id}/price-history`
    );
    return response.data;
  }

  // Items methods (Admin only)

  /**
   * The whole catalog, unpaged. Used by the pickers that need every item in one
   * list (BOM patterns, the item-request merge picker). The product table uses
   * searchItems instead — do not paginate this one without fixing those.
   */
  async getItems() {
    const response = await this.client.get("/items");
    return response.data;
  }

  /** Paged/sorted/filtered products for the admin table. */
  async searchItems(params: ItemSearchParams = {}): Promise<Paged<Item>> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        qs.set(key, String(value));
      }
    });
    const response = await this.client.get(`/items/search?${qs.toString()}`);
    return response.data;
  }

  /**
   * Applies one action to many products. Pass `ids` for an explicit selection,
   * or `filter` to act on every product matching the current table filter.
   */
  async bulkItems(body: {
    action: BulkItemAction;
    ids?: string[];
    filter?: ItemSearchParams;
    categoryId?: string;
  }): Promise<BulkItemsResult> {
    const response = await this.client.post("/items/bulk", body);
    return response.data;
  }

  /**
   * Downloads the catalog as .xlsx. Passing `ids` exports exactly that
   * selection; otherwise the current filter is exported.
   */
  async exportItems(
    params: ItemSearchParams = {},
    ids?: string[]
  ): Promise<Blob> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        qs.set(key, String(value));
      }
    });
    if (ids?.length) qs.set("ids", ids.join(","));

    const response = await this.client.get(`/items/export?${qs.toString()}`, {
      responseType: "blob",
    });
    return response.data as Blob;
  }

  /** Uploads a catalog spreadsheet. `dryRun` previews without writing. */
  async importItems(file: File, dryRun: boolean): Promise<ImportReport> {
    const form = new FormData();
    form.append("file", file);
    form.append("dryRun", String(dryRun));

    const response = await this.client.post("/items/import", form, {
      headers: { "Content-Type": undefined } /* browser sets the boundary */,
    });
    return response.data;
  }

  async getItem(id: string) {
    const response = await this.client.get(`/items/${id}`);
    return response.data;
  }

  async createItem(data: {
    name: string;
    nameAr?: string;
    description?: string;
    descriptionAr?: string;
    categoryId: string;
    brand?: string;
    brandId?: string | null;
    mpn?: string;
    oemPartNumbers?: string[];
    specifications?: Record<string, any>;
    images?: string[];
    isActive?: boolean;
    length?: number;
    width?: number;
    height?: number;
    weight?: number;
  }) {
    const response = await this.client.post("/items", data);
    return response.data;
  }

  async updateItem(
    id: string,
    data: {
      name?: string;
      nameAr?: string;
      description?: string;
      descriptionAr?: string;
      categoryId?: string;
      brand?: string;
      mpn?: string;
      oemPartNumbers?: string[];
      specifications?: Record<string, any>;
      images?: string[];
      isActive?: boolean;
      length?: number;
      width?: number;
      height?: number;
      weight?: number;
    }
  ) {
    const response = await this.client.patch(`/items/${id}`, data);
    return response.data;
  }

  async deleteItem(id: string) {
    const response = await this.client.delete(`/items/${id}`);
    return response.data;
  }

  // Stock management methods
  async getStockSummary(params?: {
    search?: string;
    categoryId?: string;
    status?: 'EMPTY' | 'LOW' | 'OK';
  }) {
    const response = await this.client.get("/admin/stock", { params });
    return response.data;
  }

  async updateItemMinStock(itemId: string, minStock: number) {
    const response = await this.client.patch(`/items/${itemId}/min-stock`, {
      minStock,
    });
    return response.data;
  }

  // Sections methods
  async getSections(countryId?: string) {
    const params = countryId ? { countryId } : {};
    const response = await this.client.get("/sections", { params });
    return response.data;
  }

  async getSection(id: string) {
    const response = await this.client.get(`/sections/${id}`);
    return response.data;
  }

  async createSection(data: {
    name: string;
    nameAr?: string;
    countryId: string;
    latitude: number;
    longitude: number;
    isActive?: boolean;
  }) {
    const response = await this.client.post("/sections", data);
    return response.data;
  }

  async updateSection(id: string, data: {
    name?: string;
    nameAr?: string;
    countryId?: string;
    latitude?: number;
    longitude?: number;
    isActive?: boolean;
  }) {
    const response = await this.client.patch(`/sections/${id}`, data);
    return response.data;
  }

  async deleteSection(id: string) {
    const response = await this.client.delete(`/sections/${id}`);
    return response.data;
  }

  async getCountries() {
    const response = await this.client.get("/sections/countries/all");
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

  async getPaymentAnalytics(days: number = 30) {
    const response = await this.client.get(`/payments/analytics?days=${days}`);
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
  async getAllReturns(filters?: {
    status?: string;
    traderId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const params: any = {};
    if (filters?.status) params.status = filters.status;
    if (filters?.traderId) params.traderId = filters.traderId;
    if (filters?.startDate) params.startDate = filters.startDate;
    if (filters?.endDate) params.endDate = filters.endDate;
    const response = await this.client.get("/returns/admin/all", { params });
    return response.data;
  }

  async getReturnsAnalytics(params?: {
    days?: number;
    startDate?: string;
    endDate?: string;
  }) {
    const queryParams: any = {};
    if (params?.days) queryParams.days = params.days.toString();
    if (params?.startDate) queryParams.startDate = params.startDate;
    if (params?.endDate) queryParams.endDate = params.endDate;
    const response = await this.client.get("/returns/admin/analytics", {
      params: queryParams,
    });
    return response.data;
  }

  async getReturn(id: string) {
    const response = await this.client.get(`/returns/${id}`);
    return response.data;
  }

  /**
   * Drive a return's status as an admin. COMPLETED is the money step — it
   * reverses the platform commission, restores the supplier's stock and
   * refunds the buyer — and is the one transition suppliers may not make
   * themselves, so this route is the only way a return ever finishes.
   */
  async updateReturnStatusAsAdmin(
    id: string,
    status: string,
    notes?: string,
  ) {
    const response = await this.client.patch(`/returns/admin/${id}/status`, {
      status,
      ...(notes ? { notes } : {}),
    });
    return response.data;
  }

  /** Paginated per-supplier returns: { data, total, page, limit }. */
  async getAdminReturns(filters?: { status?: string; traderId?: string; page?: number; limit?: number }) {
    const params: Record<string, string> = {};
    if (filters?.status) params.status = filters.status;
    if (filters?.traderId) params.traderId = filters.traderId;
    if (filters?.page) params.page = String(filters.page);
    if (filters?.limit) params.limit = String(filters.limit);
    const response = await this.client.get("/returns/admin", { params });
    return response.data as { data: any[]; total: number; page: number; limit: number };
  }

  async getAdminReturn(id: string) {
    const response = await this.client.get(`/returns/admin/${id}`);
    return response.data;
  }

  /** Admin-only status change; COMPLETED records the customer refund. */
  async adminUpdateReturnStatus(
    id: string,
    data: { status: string; notes?: string; refundMethod?: string; refundReference?: string }
  ) {
    const response = await this.client.patch(`/returns/admin/${id}/status`, data);
    return response.data;
  }

  // Trader Payout methods
  async getTraderBalance(traderId: string) {
    const response = await this.client.get(`/payments/traders/${traderId}/balance`);
    return response.data;
  }

  async getTraderPayouts(traderId: string) {
    const response = await this.client.get(`/payments/traders/${traderId}/payouts`);
    return response.data;
  }

  async createPayout(traderId: string, data: {
    amount: number;
    receiptImage?: string;
    notes?: string;
  }) {
    const response = await this.client.post(`/payments/traders/${traderId}/payouts`, data);
    return response.data;
  }

  async requestPayout(traderId: string, data: {
    amount: number;
    notes?: string;
  }) {
    const response = await this.client.post(`/payments/traders/${traderId}/payouts/request`, data);
    return response.data;
  }

  async confirmPayout(paymentId: string) {
    const response = await this.client.post(`/payments/payouts/${paymentId}/confirm`);
    return response.data;
  }

  async uploadReceipt(paymentId: string, file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post(`/payments/payouts/${paymentId}/upload-receipt`, formData, {
      headers: {
        "Content-Type": undefined,
      },
    });
    return response.data;
  }

  async getPendingPayouts() {
    const response = await this.client.get("/payments/payouts/pending");
    return response.data;
  }

  async getPayoutStatistics() {
    const response = await this.client.get("/payments/payouts/statistics");
    return response.data;
  }

  async getPayoutInvoice(paymentId: string) {
    const response = await this.client.get(`/payments/payouts/${paymentId}/invoice`);
    return response.data;
  }

  // Commission Records methods
  async getCommissionRecords(params?: {
    traderId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) {
    const response = await this.client.get(`/admin/commissions/records`, { params });
    return response.data;
  }

  async getCommissionRecord(id: string) {
    const response = await this.client.get(`/admin/commissions/records/${id}`);
    return response.data;
  }

  // Commission Invoice methods
  async generateCommissionInvoiceForTrader(traderId: string) {
    const response = await this.client.post(`/admin/commissions/invoices/generate-for-trader/${traderId}`);
    return response.data;
  }

  async generateCommissionInvoicesForAll() {
    const response = await this.client.post(`/admin/commissions/invoices/generate-for-all`);
    return response.data;
  }

  async checkTraderHasAccruedCommissions(traderId: string) {
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/has-accrued`);
    return response.data;
  }

  async getCommissionInvoices(params?: {
    traderId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) {
    const response = await this.client.get(`/admin/commissions/invoices`, { params });
    return response.data;
  }

  async getCommissionInvoiceHTML(invoiceId: string) {
    const response = await this.client.get(`/admin/commissions/invoices/${invoiceId}/html`, {
      responseType: 'text',
    });
    return response.data;
  }

  async markCommissionInvoicePaid(invoiceId: string, data: {
    paymentDate?: string;
    receiptUrl?: string;
  }) {
    const response = await this.client.patch(`/admin/commissions/invoices/${invoiceId}/mark-paid`, data);
    return response.data;
  }

  async getTraderLedger(traderId: string, params?: {
    year?: number;
    month?: number;
  }) {
    const queryParams: any = {};
    if (params?.year !== undefined) queryParams.year = params.year;
    if (params?.month !== undefined) queryParams.month = params.month;
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/ledger`, {
      params: queryParams,
    });
    return response.data;
  }

  async getTraderLedgerEntries(traderId: string, params?: {
    page?: number;
    limit?: number;
  }) {
    const queryParams: any = {};
    if (params?.page !== undefined) queryParams.page = params.page;
    if (params?.limit !== undefined) queryParams.limit = params.limit;
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/ledger-entries`, {
      params: queryParams,
    });
    return response.data;
  }

  async exportLedgerEntries(traderId: string, startDate?: string, endDate?: string): Promise<Blob> {
    const queryParams: any = {};
    if (startDate) queryParams.startDate = startDate;
    if (endDate) queryParams.endDate = endDate;
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/ledger-entries/export`, {
      params: queryParams,
      responseType: 'blob',
    });
    return response.data;
  }

  async verifyLedgerBalance(traderId: string) {
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/ledger/verify`);
    return response.data;
  }

  /** Every trader: ledger-derived balance vs stored balance (docs/MONEY.md). Read-only. */
  async reconcileAllTraderLedgers(): Promise<{
    checkedAt: string;
    traders: number;
    inconsistent: Array<{ traderId: string; companyName: string | null; cachedBalance: number; ledgerBalance: number; cacheDrift: number; chainBreaks: number; duplicateKeys: number }>;
  }> {
    const response = await this.client.get(`/admin/commissions/ledger/reconcile`);
    return response.data;
  }

  async getTraderCommissionBalance(traderId: string) {
    const response = await this.client.get(`/admin/commissions/traders/${traderId}/balance`);
    return response.data;
  }

  // Financial Transfer methods
  async createPayoutTransfer(data: {
    traderId: string;
    amount: number;
    currency?: string;
    method: "BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER";
    referenceNote?: string;
    file: File; // File object instead of attachmentUrl
    invoiceIds?: string[];
  }) {
    const formData = new FormData();
    formData.append("traderId", data.traderId);
    formData.append("amount", data.amount.toString());
    if (data.currency) formData.append("currency", data.currency);
    formData.append("method", data.method);
    if (data.referenceNote) formData.append("referenceNote", data.referenceNote);
    if (data.invoiceIds && data.invoiceIds.length > 0) {
      formData.append("invoiceIds", data.invoiceIds.join(","));
    }
    formData.append("file", data.file);

    const response = await this.client.post("/financial-transfers/payout", formData, {
      headers: {
        "Content-Type": undefined, // the browser sets multipart/form-data with its boundary
      },
    });
    return response.data;
  }

  async createPayinTransfer(data: {
    traderId?: string; // Optional for Admin, required for Trader
    amount: number;
    currency?: string;
    method: "BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER";
    referenceNote?: string;
    file: File; // File object instead of attachmentUrl
    invoiceIds?: string[];
  }) {
    const formData = new FormData();
    if (data.traderId) formData.append("traderId", data.traderId);
    formData.append("amount", data.amount.toString());
    if (data.currency) formData.append("currency", data.currency);
    formData.append("method", data.method);
    if (data.referenceNote) formData.append("referenceNote", data.referenceNote);
    if (data.invoiceIds && data.invoiceIds.length > 0) {
      formData.append("invoiceIds", data.invoiceIds.join(","));
    }
    formData.append("file", data.file);

    const response = await this.client.post("/financial-transfers/payin", formData, {
      headers: {
        "Content-Type": undefined, // the browser sets multipart/form-data with its boundary
      },
    });
    return response.data;
  }

  async getTransfer(transferId: string) {
    const response = await this.client.get(`/financial-transfers/${transferId}`);
    return response.data;
  }

  async confirmTransfer(transferId: string, notes?: string) {
    const response = await this.client.post(`/financial-transfers/${transferId}/confirm`, { notes });
    return response.data;
  }

  async rejectTransfer(transferId: string, rejectionReason: string) {
    const response = await this.client.post(`/financial-transfers/${transferId}/reject`, { rejectionReason });
    return response.data;
  }

  async getTraderTransfers(traderId: string, filters?: {
    direction?: "PAYOUT" | "PAYIN";
    status?: "PENDING_CONFIRMATION" | "CONFIRMED" | "REJECTED";
  }) {
    const params: any = {};
    if (filters?.direction) params.direction = filters.direction;
    if (filters?.status) params.status = filters.status;
    const response = await this.client.get(`/financial-transfers/traders/${traderId}/transfers`, { params });
    return response.data;
  }

  async getPendingTransfers() {
    const response = await this.client.get("/financial-transfers/pending");
    return response.data;
  }

  async uploadTransferAttachment(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await this.client.post("/upload/image", formData, {
      headers: {
        "Content-Type": undefined,
      },
    });
    return response.data;
  }

  // Cabin order deposit methods
  async confirmCabinOrderDeposit(id: string) {
    const response = await this.client.patch(
      `/admin/cabin/orders/${id}/confirm-deposit`
    );
    return response.data;
  }


  // Deposit escrow work queue (admin)
  async getCabinDeposits(status?: string) {
    const response = await this.client.get("/admin/cabin/deposits", {
      params: status ? { status } : {},
    });
    return response.data;
  }

  async rejectCabinOrderDepositReceipt(id: string, reason: string) {
    const response = await this.client.patch(
      `/admin/cabin/orders/${id}/reject-deposit-receipt`,
      { reason }
    );
    return response.data;
  }

  /** Suppliers the platform owes (held deposits/prepayments net of dues). */
  async getSupplierPayables(): Promise<SupplierPayable[]> {
    const response = await this.client.get("/admin/commissions/supplier-payables");
    return response.data;
  }

  /**
   * Confirm a delivered sub-order was received (ADMIN_OVERRIDE), releasing the
   * supplier's held money for payout. Idempotent.
   */
  async adminConfirmSubOrderDelivery(subOrderId: string, reason: string) {
    const response = await this.client.post(
      `/delivery-notes/sub-orders/${subOrderId}/admin-confirm`,
      { reason }
    );
    return response.data;
  }

  /** Record a transfer to a supplier; idempotent on the transfer reference. */
  async recordSupplierPayout(
    traderId: string,
    data: { amount?: number; reference: string; method: string; notes?: string }
  ) {
    const response = await this.client.post(
      `/admin/commissions/traders/${traderId}/payouts`,
      data
    );
    return response.data;
  }

  async settleCabinOrderDeposit(
    id: string,
    data: { reference: string; notes?: string }
  ) {
    const response = await this.client.patch(
      `/admin/cabin/orders/${id}/settle-deposit`,
      data
    );
    return response.data;
  }

  async refundCabinOrderDeposit(id: string, data: { reference: string }) {
    const response = await this.client.patch(
      `/admin/cabin/orders/${id}/refund-deposit`,
      data
    );
    return response.data;
  }

  async forfeitCabinOrderDeposit(id: string, data: { reference: string }) {
    const response = await this.client.patch(
      `/admin/cabin/orders/${id}/forfeit-deposit`,
      data
    );
    return response.data;
  }

  async getDepositEscrowSummary() {
    const response = await this.client.get("/admin/financial/deposit-escrow");
    return response.data;
  }

  // ── Standard cabin catalog: the options every manufacturer prices against ──

  async getCabinOptionGroups() {
    return (await this.client.get("/admin/cabin/option-groups")).data;
  }
  async createCabinOptionGroup(data: any) {
    return (await this.client.post("/admin/cabin/option-groups", data)).data;
  }
  async updateCabinOptionGroup(id: string, data: any) {
    return (await this.client.patch(`/admin/cabin/option-groups/${id}`, data)).data;
  }
  async deleteCabinOptionGroup(id: string) {
    return (await this.client.delete(`/admin/cabin/option-groups/${id}`)).data;
  }

  async createCabinOption(data: any) {
    return (await this.client.post("/admin/cabin/options", data)).data;
  }
  async updateCabinOption(id: string, data: any) {
    return (await this.client.patch(`/admin/cabin/options/${id}`, data)).data;
  }
  async deleteCabinOption(id: string) {
    return (await this.client.delete(`/admin/cabin/options/${id}`)).data;
  }

  async getCabinModels() {
    return (await this.client.get("/admin/cabin/models")).data;
  }
  async createCabinModel(data: any) {
    return (await this.client.post("/admin/cabin/models", data)).data;
  }
  async updateCabinModel(id: string, data: any) {
    return (await this.client.patch(`/admin/cabin/models/${id}`, data)).data;
  }
  /** Turn a customer/admin share link from the studio into a reference design. */
  async createCabinModelFromShared(token: string, data: { code: string; name: string; nameAr?: string; styleCode?: string; isFeatured?: boolean }) {
    return (await this.client.post(`/admin/cabin/models/from-shared/${token}`, data)).data;
  }
  async deleteCabinModel(id: string) {
    return (await this.client.delete(`/admin/cabin/models/${id}`)).data;
  }

  /**
   * Cancel a cabin order. outcome is required once a factory has taken it:
   * REFUND the customer, or FORFEIT the deposit to the factory (customer at fault).
   */
  async cancelCabinOrder(id: string, data: { reason: string; outcome?: "REFUND" | "FORFEIT" }) {
    return (await this.client.post(`/admin/cabin/orders/${id}/cancel`, data)).data;
  }

  /** Rescue an escalated order: quotedCost is what the factory gets paid. */
  async assignCabinOrder(id: string, manufacturerId: string, quotedCost: number) {
    return (
      await this.client.post(`/admin/cabin/orders/${id}/assign`, { manufacturerId, quotedCost })
    ).data;
  }

  // ── Cabin factories ──

  async getCabinManufacturers(search?: string) {
    const response = await this.client.get("/admin/cabin/manufacturers", {
      params: search ? { search } : undefined,
    });
    return response.data;
  }

  async getCabinManufacturer(id: string) {
    const response = await this.client.get(`/admin/cabin/manufacturers/${id}`);
    return response.data;
  }

  async createCabinManufacturer(data: {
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
    const response = await this.client.post("/admin/cabin/manufacturers", data);
    return response.data;
  }

  async updateCabinManufacturer(
    id: string,
    data: {
      companyName?: string;
      description?: string;
      descriptionAr?: string;
      commercialRecord?: string;
      taxId?: string;
      phone?: string;
      address?: string;
      city?: string;
      governorate?: string;
      isActive?: boolean;
      isVerified?: boolean;
    }
  ) {
    const response = await this.client.patch(
      `/admin/cabin/manufacturers/${id}`,
      data
    );
    return response.data;
  }

  // Founding traders («التجار المؤسسون»): overview + manual grant/revoke (switches live in the settings registry).
  async getFoundingOverview() {
    return (await this.client.get("/admin/founding")).data as import("@/lib/founding").FoundingOverview;
  }
  async grantFounding(traderId: string, kind: "SUPPLIER" | "FACTORY") {
    return (await this.client.post(`/admin/founding/${traderId}/${kind.toLowerCase()}`)).data;
  }
  async revokeFounding(traderId: string, kind: "SUPPLIER" | "FACTORY") {
    return (await this.client.delete(`/admin/founding/${traderId}/${kind.toLowerCase()}`)).data;
  }

  async deleteCabinManufacturer(id: string) {
    const response = await this.client.delete(
      `/admin/cabin/manufacturers/${id}`
    );
    return response.data;
  }

  // Money left by cancelled service requests / maintenance contracts
  async getFinancialDispositions(status?: string) {
    const q = status && status !== "open" ? `?status=${status}` : "";
    return (await this.client.get(`/admin/financial-dispositions${q}`)).data;
  }

  async decideFinancialDisposition(
    id: string,
    body: { decision: "REFUND_DUE" | "RETAINED" | "NO_FUNDS_RECEIVED"; refundAmount?: number; note: string },
  ) {
    return (await this.client.patch(`/admin/financial-dispositions/${id}/decide`, body)).data;
  }

  async completeFinancialDisposition(id: string, reference: string) {
    return (await this.client.patch(`/admin/financial-dispositions/${id}/complete`, { reference })).data;
  }

  // Customer wallet methods
  async getWalletTopups(status?: string) {
    const q = status && status !== "all" ? `?status=${status}` : "";
    return (await this.client.get(`/admin/wallet/topups${q}`)).data;
  }

  async confirmWalletTopup(id: string) {
    return (await this.client.post(`/admin/wallet/topups/${id}/confirm`, {})).data;
  }

  async rejectWalletTopup(id: string, reason: string) {
    return (await this.client.post(`/admin/wallet/topups/${id}/reject`, { reason })).data;
  }

  async getCustomerWallet(userId: string) {
    return (await this.client.get(`/admin/wallet/${userId}`)).data;
  }

  async creditWallet(userId: string, data: { amount: number; reason: string; note: string; reference?: string }) {
    return (await this.client.post(`/admin/wallet/${userId}/credit`, data)).data;
  }

  async debitWallet(userId: string, data: { amount: number; reason: string; note: string; reference?: string }) {
    return (await this.client.post(`/admin/wallet/${userId}/debit`, data)).data;
  }

  /** Manual wallet entries above the approval threshold (security audit 2026-12-07). */
  async getWalletAdjustments(status = "PENDING") {
    return (await this.client.get(`/admin/wallet/adjustments?status=${encodeURIComponent(status)}`)).data;
  }

  async approveWalletAdjustment(id: string) {
    return (await this.client.post(`/admin/wallet/adjustments/${id}/approve`, {})).data;
  }

  async rejectWalletAdjustment(id: string, reason: string) {
    return (await this.client.post(`/admin/wallet/adjustments/${id}/reject`, { reason })).data;
  }

  // --- Maintenance contracts (admin) ----------------------------------------

  async getMaintenanceContracts(params: MaintenanceListParams = {}): Promise<Paged<MaintenanceSubscription>> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") qs.set(key, String(value));
    });
    return (await this.client.get(`/admin/maintenance?${qs.toString()}`)).data;
  }

  async getMaintenanceContract(id: string): Promise<MaintenanceSubscription> {
    return (await this.client.get(`/admin/maintenance/${id}`)).data;
  }

  async confirmMaintenanceInvoice(id: string, invoiceId: string): Promise<MaintenanceSubscription> {
    return (await this.client.patch(`/admin/maintenance/${id}/invoices/${invoiceId}/confirm`)).data;
  }

  async rejectMaintenanceInvoice(id: string, invoiceId: string, reason: string): Promise<MaintenanceSubscription> {
    return (await this.client.patch(`/admin/maintenance/${id}/invoices/${invoiceId}/reject`, { reason })).data;
  }

  async addMaintenanceVisit(id: string, dto: { scheduledFor: string; technicianName?: string }): Promise<MaintenanceSubscription> {
    return (await this.client.post(`/admin/maintenance/${id}/visits`, dto)).data;
  }

  async updateMaintenanceVisit(
    id: string,
    visitId: string,
    dto: { scheduledFor?: string; technicianName?: string },
  ): Promise<MaintenanceSubscription> {
    return (await this.client.patch(`/admin/maintenance/${id}/visits/${visitId}`, dto)).data;
  }

  async completeMaintenanceVisit(
    id: string,
    visitId: string,
    dto: { report: string; photoUrls?: string[]; technicianName?: string },
  ): Promise<MaintenanceSubscription> {
    return (await this.client.patch(`/admin/maintenance/${id}/visits/${visitId}/complete`, dto)).data;
  }

  async missMaintenanceVisit(id: string, visitId: string): Promise<MaintenanceSubscription> {
    return (await this.client.patch(`/admin/maintenance/${id}/visits/${visitId}/missed`)).data;
  }

  async setMaintenanceContractState(
    id: string,
    action: "pause" | "resume" | "cancel",
    reason?: string,
  ): Promise<MaintenanceSubscription> {
    return (await this.client.patch(`/admin/maintenance/${id}/${action}`, action === "cancel" ? { reason } : undefined)).data;
  }

  // --- Service requests (admin) ---------------------------------------------

  async getServiceRequests(
    params: ServiceRequestListParams = {},
  ): Promise<Paged<ServiceRequest>> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        qs.set(key, String(value));
      }
    });
    const response = await this.client.get(
      `/admin/service-requests?${qs.toString()}`,
    );
    return response.data;
  }

  async getServiceRequest(id: string): Promise<ServiceRequest> {
    return (await this.client.get(`/admin/service-requests/${id}`)).data;
  }

  /** Every queue waiting on an admin (counts + oldest-waiting age): the home «تحتاج إجراء» box. */
  async getOpsInbox() {
    return (await this.client.get("/admin/ops-inbox")).data;
  }

  /** What the sidebar badge counts: receipts waiting for a human. */
  async getServiceRequestActionCount(): Promise<{ count: number }> {
    return (await this.client.get(`/admin/service-requests/action-count`)).data;
  }

  async confirmServicePayment(id: string): Promise<ServiceRequest> {
    return (
      await this.client.patch(`/admin/service-requests/${id}/confirm-payment`)
    ).data;
  }

  async rejectServiceReceipt(id: string, reason: string): Promise<ServiceRequest> {
    return (
      await this.client.patch(`/admin/service-requests/${id}/reject-receipt`, {
        reason,
      })
    ).data;
  }

  async scheduleServiceVisit(
    id: string,
    dto: ScheduleServiceVisitInput,
  ): Promise<ServiceRequest> {
    return (
      await this.client.patch(`/admin/service-requests/${id}/schedule`, dto)
    ).data;
  }

  async recordServiceReport(
    id: string,
    dto: RecordServiceReportInput,
  ): Promise<ServiceRequest> {
    return (
      await this.client.patch(`/admin/service-requests/${id}/report`, dto)
    ).data;
  }

  async upsertServiceQuote(
    id: string,
    dto: UpsertServiceQuoteInput,
  ): Promise<ServiceRequest> {
    return (await this.client.put(`/admin/service-requests/${id}/quote`, dto))
      .data;
  }

  async confirmServiceDeposit(id: string): Promise<ServiceRequest> {
    return (
      await this.client.patch(`/admin/service-requests/${id}/confirm-deposit`)
    ).data;
  }

  async rejectServiceDeposit(id: string, reason: string): Promise<ServiceRequest> {
    return (
      await this.client.patch(`/admin/service-requests/${id}/reject-deposit`, {
        reason,
      })
    ).data;
  }

  async completeServiceRequest(id: string): Promise<ServiceRequest> {
    return (
      await this.client.patch(`/admin/service-requests/${id}/complete`)
    ).data;
  }

  async cancelServiceRequest(id: string, reason: string): Promise<ServiceRequest> {
    return (
      await this.client.patch(`/admin/service-requests/${id}/cancel`, {
        reason,
      })
    ).data;
  }

  // --- Service coverage (governorates × service types, admin) --------------

  async getServiceCoverage(): Promise<AdminCoverageRow[]> {
    return (await this.client.get(`/admin/service-requests/coverage`)).data;
  }

  async upsertServiceCoverage(
    entries: UpsertCoverageEntry[],
  ): Promise<AdminCoverageRow[]> {
    return (
      await this.client.put(`/admin/service-requests/coverage`, { entries })
    ).data;
  }

  async setServiceCoverageOrdersEnabled(
    sectionId: string,
    ordersEnabled: boolean,
  ): Promise<AdminCoverageRow[]> {
    return (
      await this.client.patch(`/admin/service-requests/coverage/orders`, {
        sectionId,
        ordersEnabled,
      })
    ).data;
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

  // --- Superadmin purge -----------------------------------------------------

  async purgePreview(body: { kind: PurgeKind; id: string; mode: PurgeMode }) {
    return (await this.client.post("/superadmin/purge/preview", body)).data as PurgePreview;
  }

  async purgeExecute(body: {
    kind: PurgeKind;
    id: string;
    mode: PurgeMode;
    force?: boolean;
    confirmationText: string;
  }) {
    return (await this.client.post("/superadmin/purge/execute", body)).data as PurgeResult;
  }

  async purgeTargets(params: { kind: PurgeKind; q?: string; limit?: number }) {
    return (await this.client.get("/superadmin/purge/targets", { params })).data as PurgeTargetOption[];
  }

  async purgeAudits(params?: { limit?: number; kind?: PurgeKind }) {
    return (await this.client.get("/superadmin/purge/audits", { params })).data as PurgeAudit[];
  }

  async purgeLeftovers() {
    return (await this.client.get("/superadmin/purge/leftovers")).data as PurgeLeftovers;
  }

  /** `seen`: the total on the operator's screen. The server refuses to delete more than that. */
  async cleanPurgeLeftovers(seen: number) {
    return (await this.client.post("/superadmin/purge/leftovers/clean", { seen })).data as { auditId: string | null; counts: Record<string, number> };
  }

  async purgeArchive(auditId: string) {
    return (await this.client.get(`/superadmin/purge/audits/${auditId}/archive`)).data;
  }

  // --- Superadmin: integration clients (Stage 3a, docs/INTEGRATION_API.md) ---

  async getIntegrationMeta() {
    return (await this.client.get("/superadmin/integration/meta")).data as { scopes: string[]; events: string[] };
  }

  async listIntegrationClients() {
    return (await this.client.get("/superadmin/integration/clients")).data as IntegrationClientRow[];
  }

  async createIntegrationClient(body: { name: string; scopes: string[]; webhookUrl?: string; rateLimitPerMin?: number }) {
    return (await this.client.post("/superadmin/integration/clients", body)).data as {
      client: IntegrationClientRow;
      apiKey: string;
      webhookSecret: string;
    };
  }

  async updateIntegrationClient(
    id: string,
    body: { name?: string; scopes?: string[]; isActive?: boolean; webhookUrl?: string; rateLimitPerMin?: number },
  ) {
    return (await this.client.patch(`/superadmin/integration/clients/${id}`, body)).data as IntegrationClientRow;
  }

  async rotateIntegrationKey(id: string) {
    return (await this.client.post(`/superadmin/integration/clients/${id}/rotate-key`)).data as { apiKey: string };
  }

  async rotateIntegrationWebhookSecret(id: string) {
    return (await this.client.post(`/superadmin/integration/clients/${id}/rotate-webhook-secret`)).data as { webhookSecret: string };
  }

  async getIntegrationDeliveries(params: { status?: string; clientId?: string; page?: number; limit?: number }) {
    return (await this.client.get("/superadmin/integration/deliveries", { params })).data as IntegrationDeliveriesPage;
  }

  async retryIntegrationDelivery(id: string) {
    return (await this.client.post(`/superadmin/integration/deliveries/${id}/retry`)).data as { id: string; status: string };
  }

  // --- Superadmin admin accounts -------------------------------------------

  async listAdmins() {
    return (await this.client.get("/superadmin/admins")).data as AdminAccount[];
  }

  async createAdmin(body: { name: string; email: string; phone?: string; password: string }) {
    return (await this.client.post("/superadmin/admins", body)).data as AdminAccount;
  }

  async setAdminStatus(id: string, isActive: boolean) {
    return (await this.client.patch(`/superadmin/admins/${id}/status`, { isActive }))
      .data as AdminAccount;
  }

  // --- WhatsApp channel -----------------------------------------------------

  async getWhatsAppStatus() {
    return (await this.client.get("/admin/whatsapp/status")).data as WhatsAppStatus;
  }

  async connectWhatsApp() {
    return (await this.client.post("/admin/whatsapp/connect")).data as WhatsAppStatus;
  }

  async getWhatsAppQr() {
    return (await this.client.get("/admin/whatsapp/qr")).data as { mimetype: string; data: string };
  }

  async logoutWhatsApp() {
    return (await this.client.post("/admin/whatsapp/logout")).data as WhatsAppStatus;
  }

  async updateWhatsAppConfig(data: Partial<Omit<WhatsAppConfig, "updatedAt">>) {
    return (await this.client.patch("/admin/whatsapp/config", data)).data as WhatsAppConfig;
  }

  async getWhatsAppConversations(params: {
    search?: string;
    mode?: WhatsAppConversationMode;
    page?: number;
    limit?: number;
  }) {
    return (await this.client.get("/admin/whatsapp/conversations", { params })).data as WhatsAppConversationPage;
  }

  async getWhatsAppMessages(id: string, params?: { before?: string; limit?: number }) {
    return (await this.client.get(`/admin/whatsapp/conversations/${id}/messages`, { params })).data as WhatsAppThread;
  }

  async replyWhatsApp(id: string, text: string) {
    return (await this.client.post(`/admin/whatsapp/conversations/${id}/reply`, { text })).data as WhatsAppMessage;
  }

  async conciergeLookup(phone: string, countryCode: string) {
    return (await this.client.get("/admin/concierge/lookup", { params: { phone, countryCode } })).data as ConciergeLookup;
  }

  // ── «اشتغل باسم عميل» (docs/ACT_AS.md) ──
  async actAsLookup(phone: string, countryCode: string) {
    return (await this.client.get("/admin/act-as/lookup", { params: { phone, countryCode } })).data as ActAsLookup;
  }

  async actAsRecent() {
    return (await this.client.get("/admin/act-as/recent")).data as ActAsRecent[];
  }

  /** Starts the session (httpOnly cookie on the API host) and returns the page to open. */
  async actAsStart(input: { phone?: string; countryCode?: string; name?: string; userId?: string; app?: "client" | "trader"; path?: string }) {
    return (await this.client.post("/admin/act-as", input)).data as ActAsStarted;
  }

  async conciergeRecent() {
    return (await this.client.get("/admin/concierge/requests")).data as ConciergeRecent[];
  }

  async conciergeCreate(input: ConciergeRequestInput) {
    return (await this.client.post("/admin/concierge/requests", input)).data as ConciergeResult;
  }

  async setWhatsAppMode(id: string, mode: WhatsAppConversationMode) {
    return (await this.client.patch(`/admin/whatsapp/conversations/${id}/mode`, { mode })).data as WhatsAppConversationSummary;
  }
}

export const apiClient = new ApiClient();

/** Drops undefined / null / "" so they are not sent as query params. */
function compactParams(params: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") out[k] = v as string | number | boolean;
  return out;
}

/** A delivered sub-order whose held money is not payable until the delivery is confirmed. */
export interface SupplierPendingRelease {
  subOrderId: string;
  orderNumber: string | null;
  amount: number;
  deliveredAt: string | null;
  /** When the hold lapses on its own; null if the delivery date is unknown. */
  releasesAt: string | null;
}

export interface SupplierPayable {
  traderId: string;
  companyName: string;
  phone: string | null;
  email: string | null;
  isCabinManufacturer: boolean;
  /** Signed ledger balance: negative = the platform owes the supplier. */
  balance: number;
  /** Cabin deposits still held in escrow — settled per order, not here. */
  cabinEscrowPending: number;
  /** Held money on delivered sub-orders still waiting for a delivery confirmation. */
  heldPendingDeliveryAck: number;
  pendingRelease: SupplierPendingRelease[];
  payableNow: number;
  lastPayout: { amount: number; date: string; reference: string | null } | null;
}
