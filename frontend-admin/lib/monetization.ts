/**
 * «جاهزية الربح» and «فواتير مونترا» (backend/src/monetization, backend/src/platform-charges;
 * docs/MONEY.md §3–4). Advisory: the readiness panel never blocks the owner, it asks for a
 * typed confirmation (audit-logged) when a switch opens early or with unmet gates.
 */
import { apiClient } from "@/lib/api/client";

export type GateStatus = "PASS" | "FAIL" | "NO_DATA";

export interface GateRow {
  id: "firstOffer" | "responseRate" | "dealCoverage" | "opsSla";
  status: GateStatus;
  value: number | null;
  sample: number;
  threshold: number;
  op: "<=" | ">=";
  unit: "minutes" | "percent" | "queues";
  labelAr: string;
  detailAr: string;
}

export interface SwitchRow {
  id: string;
  key: string;
  target: string | null;
  step: 0 | 1 | 2 | 3 | 4;
  labelAr: string;
  whoPaysAr: string;
  noteAr: string;
  isOn: boolean;
  gates: GateRow["id"][];
  payable: boolean;
  payableProblems: string[];
  ready: boolean;
  dateOk: boolean;
  gateStatus: "ALL_PASS" | "SOME_FAIL" | "NO_DATA";
  failing: string[];
  noData: string[];
  unmetAr: string[];
  confirmationPhrase: string;
}

export interface Readiness {
  generatedAt: string;
  earliestOpenDate: string | null;
  dateSet: boolean;
  dateReached: boolean;
  daysLeft: number | null;
  bankDetailsReady: boolean;
  gates: GateRow[];
  gateMetrics: { opsOverdueKeys: string[]; activeTraders: number; tradersWithDeal: number };
  switches: SwitchRow[];
  recommendedOrder: string[];
}

export interface DealSignals {
  window: { days: number; from: string };
  selfReported: number;
  selfReportedWithAmount: number;
  corroborated: number;
  disputed: number;
  selfOnly: number;
  inferredTraderOnly: number;
  montraFulfilled: number;
  reveals: number;
  revealsNoSignal: number;
  lowerBound: number;
  upperBound: number;
  answerRatePct: number | null;
  corroboratedPct: number | null;
}

export const STEP_LABELS: Record<number, string> = {
  0: "غير موصى به",
  1: "الخطوة 1: يُفتح أولًا",
  2: "الخطوة 2",
  3: "الخطوة 3",
  4: "الخطوة 4: يُفتح أخيرًا",
};

export const monetizationApi = {
  readiness: (): Promise<Readiness> => apiClient.get("/admin/monetization/readiness"),
  dealSignals: (days = 30): Promise<DealSignals> => apiClient.get("/admin/monetization/deal-signals", { params: { days } }),
};

/** The value to save to open a plan entry, or null when it needs a number typed first (tender fees). */
export function openValue(s: Pick<SwitchRow, "key" | "target">): string | null {
  if (s.key === "tenders.entryFee" || s.key === "tenders.creationFee") return null;
  return s.target ?? "1";
}

export function closedValue(s: Pick<SwitchRow, "key">): string {
  return s.key === "market.phase" || s.key === "providers.phase" ? "OPEN" : "0";
}

interface ErrBody {
  code?: string;
  message?: string;
  missing?: Array<{ id: string; phrase: string; unmetAr: string[] }>;
}

/** The 409 the settings save answers when a switch opens before it is ready: what to type and why. */
export function confirmationRequired(error: unknown): NonNullable<ErrBody["missing"]> | null {
  const data = (error as { response?: { status?: number; data?: ErrBody } } | null)?.response?.data;
  return data?.code === "MONETIZATION_CONFIRMATION_REQUIRED" && Array.isArray(data.missing) ? data.missing : null;
}

export interface ChargeRow {
  id: string;
  kind: string;
  description: string;
  amount: number;
  currency: string;
  status: string;
  method: string | null;
  referenceCode: string;
  hasReceipt: boolean;
  proofImageUrl?: string | null;
  rejectionReason: string | null;
  dueAt: string | null;
  overdue: boolean;
  createdAt: string;
  confirmedAt: string | null;
  payer: { id: string; name: string; loginPhone?: string | null; proCompanyName?: string | null; role?: string } | null;
}

export const CHARGE_KIND_LABELS: Record<string, string> = {
  USED_FEATURED: "تمييز إعلان مستعمل",
  CONTRACT_COMMISSION: "عمولة عقد صيانة",
  JOB_COMMISSION: "عمولة طلب فني فوري",
  JOB_PAYMENT: "دفعة طلب فني عبر مونترا",
};

export const CHARGE_STATUS_LABELS: Record<string, string> = {
  PENDING: "بانتظار الدفع",
  RECEIPT_SUBMITTED: "بانتظار التأكيد",
  CONFIRMED: "مؤكَّد",
  CANCELLED: "ملغي",
  VOID: "مُعفى",
};

export const chargesAdminApi = {
  list: (params: { status?: string; kind?: string; page?: number }) => apiClient.get("/admin/platform-charges", { params }),
  summary: () => apiClient.get("/admin/platform-charges/summary"),
  confirm: (id: string) => apiClient.post(`/admin/platform-charges/${encodeURIComponent(id)}/confirm`),
  reject: (id: string, reason: string) => apiClient.post(`/admin/platform-charges/${encodeURIComponent(id)}/reject`, { reason }),
  voidCharge: (id: string, reason: string) => apiClient.post(`/admin/platform-charges/${encodeURIComponent(id)}/void`, { reason }),
  runContracts: () => apiClient.post("/admin/platform-charges/run-contract-commissions"),
};
