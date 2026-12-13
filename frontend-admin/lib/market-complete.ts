/**
 * COMPLETE-MARKET admin API (backend/src/open-market/market-complete.controller.ts):
 * profit switch settings, trader subscriptions, deal confirmation (GMV /
 * conversion) and price intelligence. Its own axios instance with the admin
 * session headers (same pattern as lib/providers.ts) so the shared client stays untouched.
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});
const d = <T = any>(p: Promise<{ data: T }>) => p.then((r) => r.data);
type Q = Record<string, string | number | undefined>;

export type MarketPhase = "OPEN" | "QUOTA" | "SUBSCRIPTION";
export const MARKET_PHASE_AR: Record<MarketPhase, string> = {
  OPEN: "مفتوح ومجاني (الافتراضي)",
  QUOTA: "حد شهري للعروض المجانية ثم اشتراك",
  SUBSCRIPTION: "حد شهري + المشتركون يظهرون أولًا",
};
export interface MarketSettings {
  phase: MarketPhase;
  freeOffersPerMonth: number;
  subscriptionPrices: Record<string, number>;
  rescueHours: number;
  whatsappFallbackMinutes: number;
  traderReminderHours: number;
  customerWhatsappBatchMinutes: number;
  staleAlertHours: number;
  requestTtlHours: number;
  reviewRequestDelayHours: number;
  traderDealAskHours: number;
  widenEnabled: boolean;
  widenAfterMinutes: number;
  widenMinOffers: number;
  widenMaxExtraTraders: number;
  widenMaxSteps: number;
  foundingMaxPerCountry: number;
  foundingFreeMonths: number;
  planExpiryNoticeDays: number;
  priorityEnabled: boolean;
  priorityWindowMinutes: number;
  priorityMinFounding: number;
  /** «ظهور مميز» (growth item 8): off by default; off = no purchase, badge or ranking. */
  featuredEnabled: boolean;
  featuredMaxPerCategory: number;
  /** Monthly price: country → category id (or "*" for every category) → price in the country currency. */
  featuredPrices: Record<string, Record<string, number>>;
  /** Trader reply link (/r/<token>): lifetime, replies per link, edit window, app download link. */
  traderLinkTtlHours: number;
  traderLinkMaxReplies: number;
  traderLinkEditWindowMinutes: number;
  traderLinkAppUrl: string;
  /** Concierge: customer tracking link lifetime (hours) and the per-admin hourly cap on requests opened for customers. */
  trackLinkTtlHours: number;
  /** Market mode per country: OPEN (default, missing = OPEN) or MANAGED (anonymous offers + in-app chat). */
  mode: Record<string, "OPEN" | "MANAGED">;
  /** Managed-market chat: on/off, masked attempts before a user is flagged, messages per minute per user. */
  chatEnabled: boolean;
  chatMaskFlagThreshold: number;
  chatMessagesPerMinute: number;
  /** Managed-market payments (chat invoices): paid through Montra, released after receipt. */
  paymentEnabled: boolean;
  autoReceiptDays: number;
  holdHours: number;
  /** Profit switch (flipped from «تحقيق الدخل»): Montra's cut on chat invoices, 0 = off. */
  commissionPercent: number;
  /** What «قفل السوق» turns the commission to. */
  closeCommissionPercent: number;
  /** «مونترا كوسيط» (concierge item 3): per country; off by default. */
  conciergeEnabled: Record<string, boolean>;
  conciergeMarginPercent: Record<string, number>;
  conciergeContactPhone: Record<string, string>;
  /** Unmet demand (item 4): how far back the list looks, and how many requests a newly added trader receives. */
  unmetWindowDays: number;
  supplierTaskBackfillMax: number;
  conciergeRequestsPerHour: number;
  /** Newest stored row, ISO; send back as `expectedVersion` on save (lost-update guard). */
  version?: string | null;
}

/** The response-speed knobs (key, Arabic label, hint, min, max): same bounds as the backend MARKET_NUMERIC_KNOBS. */
export const MARKET_TIMING_FIELDS: ReadonlyArray<{ key: keyof MarketSettings; label: string; hint: string; min: number; max: number }> = [
  { key: "whatsappFallbackMinutes", label: "واتساب للتاجر الذي لم يفتح الطلب بعد (دقائق)", hint: "يُرسل الطلب على واتساب لو لم يفتحه التاجر في التطبيق خلال هذه المدة.", min: 1, max: 1440 },
  { key: "traderReminderHours", label: "تذكير التاجر الذي لم يرد (ساعات)", hint: "تذكير واحد للتاجر الذي فتح الطلب ولم يرسل عرضًا.", min: 1, max: 72 },
  { key: "customerWhatsappBatchMinutes", label: "تجميع إشعارات العروض للعميل على واتساب (دقائق)", hint: "العروض التي تصل خلال هذه المدة تُرسل للعميل في رسالة واحدة.", min: 5, max: 1440 },
  { key: "staleAlertHours", label: "تنبيه الإدارة لطلب بلا ردود (ساعات)", hint: "لا يقل عن ساعات الإنقاذ.", min: 1, max: 72 },
  { key: "requestTtlHours", label: "مدة استقبال العروض على الطلب (ساعات)", hint: "الافتراضي 72 ساعة.", min: 6, max: 720 },
  { key: "reviewRequestDelayHours", label: "طلب تقييم التاجر بعد الصفقة (ساعات)", hint: "", min: 1, max: 720 },
  { key: "traderDealAskHours", label: "سؤال «هل اشتريت؟» بعد أول تواصل (ساعات)", hint: "الافتراضي 48 ساعة.", min: 1, max: 720 },
];

export const WIDEN_FIELDS: ReadonlyArray<{ key: keyof MarketSettings; label: string; hint: string; min: number; max: number }> = [
  { key: "widenAfterMinutes", label: "التوسيع بعد (دقائق من وصول الطلب)", hint: "لو عروض الطلب أقل من الحد.", min: 5, max: 1440 },
  { key: "widenMinOffers", label: "الحد الأدنى للعروض قبل التوسيع", hint: "الطلب بعروض أقل من هذا العدد يُوسَّع.", min: 1, max: 20 },
  { key: "widenMaxExtraTraders", label: "أقصى عدد تجار إضافيين في كل خطوة", hint: "من نفس دولة الطلب فقط.", min: 1, max: 100 },
  { key: "widenMaxSteps", label: "أقصى عدد خطوات التوسيع", hint: "", min: 1, max: 5 },
];

/** Founding traders («التجار المؤسسون»): same bounds as the backend MARKET_NUMERIC_KNOBS. */
export const FOUNDING_FIELDS: ReadonlyArray<{ key: keyof MarketSettings; label: string; hint: string; min: number; max: number }> = [
  { key: "foundingMaxPerCountry", label: "أقصى عدد تجار مؤسسين في كل دولة (قديم)", hint: "يسري على الموردين ما دام برنامج «التجار المؤسسون» متوقفًا ولم يُحفظ عدد الموردين الجديد. الإعداد الحالي من صفحة التجار المؤسسين.", min: 1, max: 1000 },
  { key: "foundingFreeMonths", label: "أشهر الاشتراك المجاني للتاجر المؤسس (قديم)", hint: "تُمنح عند التعيين، ولا تُقصّر اشتراكًا أطول ولا تمس الباقة المعفاة.", min: 1, max: 60 },
  { key: "planExpiryNoticeDays", label: "تنبيه انتهاء الباقة قبل (أيام)", hint: "إشعار وواتساب مرة واحدة لكل فترة.", min: 1, max: 90 },
  { key: "priorityWindowMinutes", label: "مهلة أولوية المؤسسين (دقائق)", hint: "الطلب الجديد يصل المؤسسين أولًا، ثم باقي التجار بعد هذه المدة.", min: 1, max: 120 },
  { key: "priorityMinFounding", label: "أقل عدد مؤسسين مطابقين لتطبيق الأولوية", hint: "أقل من ذلك: الطلب يصل الجميع فورًا، فلا يتأخر أحد بلا فائدة.", min: 1, max: 50 },
];

/** The trader's signed reply link (رد بلا تسجيل): same bounds as the backend MARKET_NUMERIC_KNOBS. */
export const TRADER_LINK_FIELDS: ReadonlyArray<{ key: keyof MarketSettings; label: string; hint: string; min: number; max: number }> = [
  { key: "traderLinkTtlHours", label: "مدة صلاحية رابط رد التاجر (ساعات)", hint: "لا يتجاوز مدة الطلب نفسه.", min: 1, max: 720 },
  { key: "traderLinkMaxReplies", label: "أقصى عدد ردود للرابط الواحد", hint: "الرد الأول ثم التعديلات. 1 = يُرسل مرة واحدة.", min: 1, max: 20 },
  { key: "traderLinkEditWindowMinutes", label: "مهلة تعديل العرض من الرابط (دقائق)", hint: "0 = لا تعديل بعد الإرسال.", min: 0, max: 1440 },
];

/** Concierge (WhatsApp / phone → request): same bounds as the backend MARKET_NUMERIC_KNOBS. */
export const CONCIERGE_FIELDS: ReadonlyArray<{ key: keyof MarketSettings; label: string; hint: string; min: number; max: number }> = [
  { key: "trackLinkTtlHours", label: "مدة صلاحية رابط متابعة العميل (ساعات)", hint: "الرابط الذي يصل العميل على واتساب ليتابع عروضه بلا تسجيل.", min: 1, max: 2160 },
  { key: "unmetWindowDays", label: "الطلب اللي ما اتلبّاش: نافذة البحث (أيام)", hint: "كم يومًا للخلف تبحث القائمة عن طلبات انتهت بلا عروض أو بعرض لم يشتره العميل.", min: 1, max: 365 },
  { key: "supplierTaskBackfillMax", label: "أقصى طلبات تصل للتاجر الجديد من مهمة «دوّر على مورّد»", hint: "أحدث الطلبات المفتوحة في نفس القسم والمحافظة.", min: 1, max: 50 },
  { key: "conciergeRequestsPerHour", label: "أقصى طلبات يفتحها أدمن واحد في الساعة", hint: "حد أمان لطلبات الواتساب والمكالمات.", min: 1, max: 500 },
];

/** The managed market's chat knobs: same bounds as the backend MARKET_NUMERIC_KNOBS. */
export const CHAT_FIELDS: ReadonlyArray<{ key: keyof MarketSettings; label: string; hint: string; min: number; max: number }> = [
  { key: "chatMaskFlagThreshold", label: "عدد محاولات تبادل الأرقام قبل الإشارة للمستخدم", hint: "بعد هذا العدد (آخر 30 يومًا) يظهر المستخدم في قائمة «المحادثات المُدارة ← محاولات».", min: 1, max: 100 },
  { key: "chatMessagesPerMinute", label: "أقصى رسائل في الدقيقة للمستخدم", hint: "حماية من الإغراق في محادثات السوق المُدار.", min: 1, max: 120 },
  { key: "autoReceiptDays", label: "تأكيد الاستلام تلقائي بعد (أيام من الشحن)", hint: "لو العميل ما أكدش ولا اشتكى، الاستلام بيتأكد لوحده.", min: 1, max: 30 },
  { key: "holdHours", label: "فترة انتظار قبل تحويل فلوس التاجر (ساعات)", hint: "0 = تتحوّل فورًا بعد تأكيد الاستلام. زوّدها لو عايز نافذة للشكاوى.", min: 0, max: 720 },
];

export interface FeaturedPlacement {
  id: string;
  traderId: string;
  categoryId: string;
  countryCode: string;
  months: number;
  amount: number;
  currency: string;
  method: "ADMIN" | "WALLET" | "BANK_TRANSFER";
  status: "PENDING" | "RECEIPT_SUBMITTED" | "ACTIVE" | "REJECTED" | "CANCELLED";
  referenceCode: string;
  proofImageUrl: string | null;
  startsAt: string | null;
  endsAt: string | null;
  rejectionReason: string | null;
  note: string | null;
  createdAt: string;
  /** ACTIVE and inside its period right now. */
  live: boolean;
  trader: { id: string; companyName: string; countryCode: string | null; user?: { name?: string; loginPhone?: string } } | null;
  category: { id: string; name: string; nameAr: string | null } | null;
}

export const DEAL_OUTCOME_AR: Record<string, string> = {
  BOUGHT: "اشترى من تاجر/بائع على مونترا",
  NOT_YET: "ليس بعد",
  BOUGHT_ELSEWHERE: "اشترى من مكان آخر",
  GAVE_UP: "لم يعد يحتاجها",
};

export interface DealKpiBlock {
  answered: number;
  byOutcome: Record<string, number>;
  conversionPct: number | null;
  conversionOfRevealedPct: number | null;
  answerRatePct: number | null;
  gmv: Array<{ currency: string; amount: number; deals: number; withAmount: number }>;
}
export interface DealKpis {
  window: { from: string; to: string; countryCode: string | null };
  open: DealKpiBlock;
  used: DealKpiBlock;
}

export interface PriceGroup {
  key: string;
  name: string;
  currency: string;
  count: number;
  offers: number;
  min: number;
  median: number;
  max: number;
}
export interface PricePoint {
  key: string;
  name: string;
  unitPrice: number;
  currency: string;
  at: string;
  countryCode: string;
  requestId: string;
  reference: string;
  traderId: string;
  traderName: string | null;
}

export const marketCompleteAdmin = {
  unmet: (countryCode?: string) => d<{ windowDays: number; truncated: boolean; groups: UnmetGroup[] }>(http.get("/admin/market/unmet", { params: { countryCode } })),
  supplierTasks: (status?: string) => d<SupplierTaskRow[]>(http.get("/admin/market/supplier-tasks", { params: { status } })),
  createSupplierTask: (body: { countryCode: string; categoryId?: string | null; regionId?: string | null; partKey?: string; note?: string }) => d<SupplierTaskRow>(http.post("/admin/market/supplier-tasks", body)),
  updateSupplierTask: (id: string, body: { status?: "OPEN" | "IN_PROGRESS" | "NONE"; assigneeId?: string | null; note?: string }) => d<SupplierTaskRow>(http.patch(`/admin/market/supplier-tasks/${id}`, body)),
  linkSupplierTaskTrader: (id: string, traderId: string) => d<{ task: SupplierTaskRow; sent: number }>(http.post(`/admin/market/supplier-tasks/${id}/trader`, { traderId })),
  conciergeStatus: (countryCode: string) => d<{ countryCode: string; enabled: boolean; defaultMarginPercent: number | null; montraContactSet: boolean }>(http.get("/admin/concierge/offers/status", { params: { countryCode } })),
  addConciergeOffer: (body: ConciergeOfferInput) => d<any>(http.post("/admin/concierge/offers", body)),
  conciergeDeals: (status?: string) => d<{ items: ConciergeDealRow[]; totals: Record<string, { sell: number; cost: number; margin: number; deals: number }> }>(http.get("/admin/concierge/deals", { params: { status } })),
  updateConciergeDeal: (id: string, body: { status: "PICKED_UP" | "DELIVERED" | "CANCELLED"; note?: string }) => d<any>(http.patch(`/admin/concierge/deals/${id}`, body)),
  conciergeReport: (q: Q) => d<{ weeks: ConciergeWeek[]; margin: Record<string, { sell: number; margin: number; deals: number }> }>(http.get("/admin/concierge/report", { params: q })),
  paymentsSummary: () => d<PaymentsSummary>(http.get("/admin/market-payments/summary")),
  paymentInvoices: (q: Q) => d<{ items: PaymentInvoiceRow[]; total: number; page: number; limit: number }>(http.get("/admin/market-payments/invoices", { params: q })),
  confirmPayment: (id: string) => d(http.post(`/admin/market-payments/invoices/${id}/confirm`)),
  rejectPayment: (id: string, reason: string) => d(http.post(`/admin/market-payments/invoices/${id}/reject`, { reason })),
  resolvePayment: (id: string, body: { resolution: "RELEASE" | "REFUND" | "PARTIAL"; traderAmount?: number; note: string }) => d(http.post(`/admin/market-payments/invoices/${id}/resolve`, body)),
  managedSummary: (countryCode: string) => d<ManagedSummary>(http.get("/admin/market-chat/summary", { params: { countryCode } })),
  chatThreads: (q: Q) => d<{ items: ChatThreadRow[]; total: number; page: number; limit: number }>(http.get("/admin/market-chat/threads", { params: q })),
  chatMessages: (id: string, q: Q = {}) => d<{ items: ChatMessageRow[]; hasMore: boolean; nextBefore: string | null }>(http.get(`/admin/market-chat/threads/${id}/messages`, { params: q })),
  chatFlags: () => d<{ threshold: number; windowDays: number; items: ChatFlagRow[] }>(http.get("/admin/market-chat/flags")),
  settings: () => d<MarketSettings>(http.get("/admin/market/settings")),
  saveSettings: (body: Partial<Omit<MarketSettings, "version">> & { expectedVersion?: string }) => d<MarketSettings>(http.patch("/admin/market/settings", body)),
  subscriptions: (q: Q) => d<{ items: any[]; total: number }>(http.get("/admin/market/subscriptions", { params: q })),
  subscribers: () => d<Array<{ traderId: string; tier: string; subscribedUntil: string | null; trader: { id: string; companyName: string; countryCode: string } | null }>>(http.get("/admin/market/subscribers")),
  approveSubscription: (id: string) => d(http.post(`/admin/market/subscriptions/${id}/approve`)),
  rejectSubscription: (id: string, reason: string) => d(http.post(`/admin/market/subscriptions/${id}/reject`, { reason })),
  setTraderTier: (traderId: string, tier: "FREE" | "SUBSCRIBED" | "EXEMPT") => d(http.patch(`/admin/market/traders/${traderId}/plan`, { tier })),
  featured: (q: Q) => d<{ enabled: boolean; items: FeaturedPlacement[]; total: number }>(http.get("/admin/market/featured", { params: q })),
  createFeatured: (body: { traderId: string; categoryId: string; months: number; note?: string }) => d(http.post("/admin/market/featured", body)),
  approveFeatured: (id: string) => d(http.post(`/admin/market/featured/${id}/approve`)),
  rejectFeatured: (id: string, reason: string) => d(http.post(`/admin/market/featured/${id}/reject`, { reason })),
  endFeatured: (id: string) => d(http.post(`/admin/market/featured/${id}/end`)),
  traderUsage: (traderId: string) => d<any>(http.get(`/admin/market/traders/${traderId}/plan`)),
  deals: (q: Q) => d<{ items: any[]; total: number }>(http.get("/admin/market/deals", { params: q })),
  dealKpis: (q: Q) => d<DealKpis>(http.get("/admin/market/deals/kpis", { params: q })),
  prices: (q: Q) => d<{ window: any; query: string | null; truncated: boolean; totalPoints: number; groups: PriceGroup[]; points: PricePoint[] | null }>(http.get("/admin/market/prices", { params: q })),
  /** CSV download (the admin session cookie travels with the request). */
  pricesCsv: async (q: Q) => {
    const res = await http.get("/admin/market/prices/export", { params: q, responseType: "blob" });
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `montra-market-prices${q.key ? "-detail" : ""}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5_000);
  },
};


/* ---------- Unmet demand + supplier tasks (concierge item 4) ---------- */
export type SupplierTaskStatus = "OPEN" | "IN_PROGRESS" | "TRADER_ADDED" | "NONE";
export const SUPPLIER_TASK_STATUS_AR: Record<SupplierTaskStatus, string> = {
  OPEN: "مفتوحة",
  IN_PROGRESS: "جارية",
  TRADER_ADDED: "اتضاف مورّد",
  NONE: "مفيش مورّد",
};
export interface UnmetGroup {
  key: string;
  countryCode: string;
  categoryId: string | null;
  regionId: string | null;
  partKey: string;
  label: string;
  count: number;
  noOffers: number;
  oneOffer: number;
  latestAt: string;
  category: { id: string; name: string; nameAr: string | null } | null;
  region: { id: string; nameAr: string | null; nameEn: string | null } | null;
  task: { id: string; status: SupplierTaskStatus } | null;
}
export interface SupplierTaskRow {
  id: string;
  countryCode: string;
  categoryId: string | null;
  regionId: string | null;
  partKey: string;
  status: SupplierTaskStatus;
  note: string | null;
  assigneeId: string | null;
  traderId: string | null;
  createdAt: string;
  updatedAt: string;
  category: { id: string; name: string; nameAr: string | null } | null;
  region: { id: string; nameAr: string | null; nameEn: string | null } | null;
  trader: { id: string; companyName: string; lightAt: string | null } | null;
  assignee: { id: string; name: string | null } | null;
  createdBy: { id: string; name: string | null } | null;
  openRequests: number;
}

/* ---------- Concierge offers (item 3) ---------- */
export type FulfilmentStatus = "PENDING_PICKUP" | "PICKED_UP" | "DELIVERED" | "CANCELLED";
export const FULFILMENT_AR: Record<FulfilmentStatus, string> = {
  PENDING_PICKUP: "بانتظار الاستلام من المورّد",
  PICKED_UP: "اتسلّمت",
  DELIVERED: "اتسلّمت للعميل",
  CANCELLED: "اتلغت",
};
export interface ConciergeOfferInput {
  requestId: string;
  traderId: string;
  price: number;
  display: "TRADER" | "MONTRA";
  sellPrice?: number;
  marginPercent?: number;
  traderConsent?: boolean;
  isAgent?: boolean;
  origin?: string;
  warrantyMonths?: number;
  deliveryDays?: number;
  note?: string;
  validHours?: number;
}
export interface ConciergeDealRow {
  id: string;
  requestId: string | null;
  reference: string | null;
  title: string | null;
  customer: { name: string | null; phone: string | null } | null;
  trader: { id: string; companyName: string; phone: string | null } | null;
  currency: string | null;
  costAmount: number | null;
  sellAmount: number | null;
  marginAmount: number | null;
  fulfilmentStatus: FulfilmentStatus | null;
  fulfilmentNote: string | null;
  fulfilmentUpdatedAt: string | null;
  answeredAt: string | null;
}
export interface ConciergeWeek { week: string; offers: number; concierge: number; montra: number; sharePercent: number }

/* ---------- Managed market («السوق المُدار»): mode switch + read-only conversations ---------- */
export interface ManagedSummary {
  countryCode: string | null;
  mode: "OPEN" | "MANAGED" | null;
  chatEnabled: boolean;
  openRequests: { OPEN: number; MANAGED: number };
  threads: number;
  messages: number;
  maskAttempts: number;
}
export interface ChatThreadRow {
  id: string;
  requestId: string;
  requestTitle: string;
  requestReference: string;
  requestStatus: string;
  customer: { id: string; name: string | null; phone: string | null };
  trader: { id: string; companyName: string; userId: string };
  messages: number;
  maskAttempts: number;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
}
export interface ChatMessageRow {
  id: string;
  senderRole: "CUSTOMER" | "TRADER" | "SYSTEM";
  senderUserId: string | null;
  kind: string;
  body: string;
  /** Text as typed, only when something was masked. */
  rawBody: string | null;
  masked: boolean;
  attachments: Array<{ url: string; mime: string }>;
  createdAt: string;
}
export interface ChatFlagRow {
  userId: string;
  role: string;
  name: string | null;
  phone: string | null;
  attempts: number;
  lastAttemptAt: string | null;
}

export interface PaymentsSummary {
  paymentEnabled: boolean;
  commissionPercent: number;
  byStatus: Record<string, number>;
  awaitingConfirmation: number;
  disputes: number;
  heldByCurrency: Record<string, number>;
  settled: Array<{ currency: string; toTraders: number; platformDues: number; refunded: number }>;
}

/** One chat invoice as the admin reads it: every figure, both parties and the customer's receipt. */
export interface PaymentInvoiceRow {
  id: string;
  threadId: string;
  reference: string;
  status: string;
  currency: string;
  requestTitle: string;
  requestReference: string | null;
  lines: Array<{ name: string; qty: number; unitPrice: number; total: number }>;
  goodsSubtotal: number;
  deliveryFee: number;
  traderTotal: number;
  serviceFee: number;
  payableTotal: number;
  commissionPercent: number;
  settledToTrader: number;
  platformDues: number;
  refundAmount: number;
  paymentMethod: string | null;
  deliveryAddress: string | null;
  disputeReason: string | null;
  resolution: string | null;
  resolutionNote: string | null;
  paidAt: string | null;
  autoReceiptAt: string | null;
  releaseAt: string | null;
  createdAt: string;
  customer: { id: string; name: string | null; phone: string | null };
  trader: { id: string; companyName: string | null; userId: string };
  payment: { referenceCode: string | null; method: string | null; chargeStatus: string | null; receiptUrl: string | null } | null;
}
