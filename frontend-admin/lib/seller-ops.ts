/**
 * v10 admin follow-ups (backend seller/ops + buyer journey): wallet withdrawals
 * (finance queue), trader decline reasons, the trader's own deal report and
 * support-ticket references. Wording and API calls in one place.
 *
 *   GET  /admin/wallet-withdrawals?status=   (FINANCE, ADMIN)
 *   POST /admin/wallet-withdrawals/:id/approve {reference}
 *   POST /admin/wallet-withdrawals/:id/reject  {reason}
 *   GET  /admin/market/decline-reasons?from&to&countryCode
 *   GET  /admin/part-requests/:id   (offers[].reveals[].trader*, dispatches[].decline*)
 */
import { apiClient } from "@/lib/api/client";

// ── wallet withdrawals ────────────────────────────────────────────────────────

export type WithdrawalStatus = "PENDING" | "PAID" | "REJECTED";

export interface WalletWithdrawal {
  id: string;
  userId: string;
  walletId: string;
  amount: number;
  currency: string;
  method: string;
  accountDetails: string;
  status: WithdrawalStatus;
  reference: string | null;
  rejectReason: string | null;
  processedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  user: { id: string; name: string | null; loginPhone: string | null; phone: string | null; email: string | null } | null;
}

export const WITHDRAWAL_STATUS_AR: Record<WithdrawalStatus, string> = {
  PENDING: "بانتظار التحويل",
  PAID: "تم التحويل",
  REJECTED: "مرفوض",
};

export const WITHDRAWAL_METHOD_AR: Record<string, string> = {
  BANK_TRANSFER: "تحويل بنكي",
  INSTAPAY: "إنستاباي",
  MOBILE_WALLET: "محفظة إلكترونية",
};

export const withdrawalsApi = {
  list: async (status?: WithdrawalStatus): Promise<WalletWithdrawal[]> =>
    (await apiClient.get("/admin/wallet-withdrawals", { params: status ? { status } : {} })) as WalletWithdrawal[],
  approve: (id: string, reference: string) =>
    apiClient.post(`/admin/wallet-withdrawals/${encodeURIComponent(id)}/approve`, { reference }) as Promise<WalletWithdrawal>,
  reject: (id: string, reason: string) =>
    apiClient.post(`/admin/wallet-withdrawals/${encodeURIComponent(id)}/reject`, { reason }) as Promise<WalletWithdrawal>,
};

// ── decline reasons ───────────────────────────────────────────────────────────

export const DECLINE_REASON_AR: Record<string, string> = {
  OUT_OF_STOCK: "غير متوفر",
  NOT_MY_CATEGORY: "ليس من تخصصي",
  PRICE_UNKNOWN: "لا أعرف السعر",
  OTHER: "سبب آخر",
  NONE: "بلا سبب محدد",
};

export const declineReasonText = (reason: string | null | undefined) => DECLINE_REASON_AR[reason || "NONE"] ?? reason ?? "";

export interface DeclineReasons {
  window: { from: string; to: string; days: number; countryCode: string | null };
  total: number;
  byReason: Array<{ reason: string; count: number; pct: number | null }>;
  notes: Array<{
    at: string;
    reason: string;
    note: string | null;
    trader: { id: string; companyName: string } | null;
    request: { id: string; reference: string; title: string; countryCode: string } | null;
  }>;
}

export const declineReasonsApi = (q: { from: string; to: string; countryCode?: string }) =>
  apiClient.get("/admin/market/decline-reasons", { params: q }) as Promise<DeclineReasons>;

// ── the trader's own deal report («هل تمت الصفقة؟») ──────────────────────────

export const TRADER_DEAL_AR: Record<string, string> = {
  SOLD: "تمّ البيع",
  NOT_SOLD: "لم يتمّ البيع",
};

export interface RevealWithReport {
  createdAt: string;
  traderAskedAt?: string | null;
  traderOutcome?: string | null;
  traderAmount?: number | string | null;
  traderReportedAt?: string | null;
}

export interface TraderDealReport {
  /** SOLD | NOT_SOLD, or null when the trader has not answered (yet). */
  outcome: string | null;
  amount: number | null;
  reportedAt: string | null;
  /** The «هل تمت الصفقة؟» question reached the trader. */
  asked: boolean;
}

/**
 * The trader's report on one offer: it lives on the first reveal (the backend
 * writes the earliest one). Null when no customer contacted the trader.
 */
export function traderReportOf(reveals: RevealWithReport[] | null | undefined): TraderDealReport | null {
  if (!reveals?.length) return null;
  const first = [...reveals].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  const reported = reveals.find((r) => r.traderReportedAt) ?? first;
  const amount = reported.traderAmount == null ? null : Number(reported.traderAmount);
  return {
    outcome: reported.traderOutcome ?? null,
    amount: amount != null && Number.isFinite(amount) ? amount : null,
    reportedAt: reported.traderReportedAt ?? null,
    asked: reveals.some((r) => !!r.traderAskedAt),
  };
}

/** The customer says they bought from this trader and the trader says they did not (or the reverse). */
export function reportsDisagree(customerOutcome: string | null | undefined, customerTraderId: string | null | undefined, traderId: string, report: TraderDealReport | null): boolean {
  if (!report?.outcome || !customerOutcome) return false;
  const customerSaysThisTrader = customerOutcome === "BOUGHT" && customerTraderId === traderId;
  if (customerSaysThisTrader) return report.outcome === "NOT_SOLD";
  return report.outcome === "SOLD" && (customerOutcome === "BOUGHT_ELSEWHERE" || customerOutcome === "GAVE_UP" || (customerOutcome === "BOUGHT" && !!customerTraderId && customerTraderId !== traderId));
}

interface RequestForReports {
  country?: { currency: string } | null;
  deal?: { outcome: string; traderId: string | null } | null;
  offers: Array<{ trader: { id: string; companyName?: string }; reveals: RevealWithReport[] }>;
}

/** Requests already fetched in this tab (the list pages open the same ones again and again). */
const requestCache = new Map<string, Promise<RequestForReports>>();
/** A page of 30 deals must not fire 30 detail calls at once. */
const MAX_IN_FLIGHT = 4;
let inFlight = 0;
const waiting: Array<() => void> = [];

async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_IN_FLIGHT) await new Promise<void>((resolve) => waiting.push(resolve));
  inFlight++;
  try {
    return await fn();
  } finally {
    inFlight--;
    waiting.shift()?.();
  }
}

export function loadRequestForReports(requestId: string): Promise<RequestForReports> {
  let p = requestCache.get(requestId);
  if (!p) {
    p = limited(() => apiClient.getPartRequest(requestId) as Promise<RequestForReports>);
    requestCache.set(requestId, p);
    p.catch(() => requestCache.delete(requestId));
  }
  return p;
}

/**
 * Report of `traderId` (default: the trader the customer named) on one request.
 * With no named trader (bought elsewhere, gave up…), `others` lists every
 * contacted trader who answered, so a «تمّ البيع» still shows up.
 */
export async function traderReportOnRequest(
  requestId: string,
  traderId?: string | null,
): Promise<{ traderId: string | null; currency: string | null; report: TraderDealReport | null; others: Array<{ traderId: string; name: string; report: TraderDealReport }> }> {
  const r = await loadRequestForReports(requestId);
  const tid = traderId ?? r.deal?.traderId ?? null;
  const currency = r.country?.currency ?? null;
  if (tid) {
    const offer = r.offers.find((o) => o.trader.id === tid);
    return { traderId: tid, currency, report: traderReportOf(offer?.reveals), others: [] };
  }
  const others = r.offers
    .map((o) => ({ traderId: o.trader.id, name: o.trader.companyName ?? "", report: traderReportOf(o.reveals) }))
    .filter((x): x is { traderId: string; name: string; report: TraderDealReport } => !!x.report?.outcome);
  return { traderId: null, currency, report: null, others };
}

// ── support ticket references ─────────────────────────────────────────────────

export const TICKET_REF_AR: Record<string, string> = {
  ORDER: "طلب متجر",
  PART_REQUEST: "طلب في السوق المفتوح",
  JOB: "طلب فني",
  TENDER: "مناقصة",
  CABIN_ORDER: "طلب كابينة",
};

/** Admin page of the record a ticket is about, or null for an unknown type. */
export function ticketRefHref(refType: string | null | undefined, refId: string | null | undefined): string | null {
  if (!refType || !refId) return null;
  const id = encodeURIComponent(refId);
  switch (refType) {
    case "ORDER":
      return `/dashboard/orders/${id}`;
    case "PART_REQUEST":
      return `/dashboard/part-requests/${id}`;
    case "JOB":
      return `/dashboard/providers/jobs/${id}`;
    case "TENDER":
      return `/dashboard/tenders/${id}`;
    case "CABIN_ORDER":
      return `/dashboard/cabin-orders/${id}`;
    default:
      return null;
  }
}
