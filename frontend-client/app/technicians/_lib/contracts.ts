/**
 * OWNER: agent "COMPLETE-SERVICES". Maintenance contracts (عقود الصيانة),
 * deal confirmation («اتفقت مع مين؟ بكام؟») and trust badges for the
 * storefront. Same session headers as ./api.ts.
 * Backend: backend/src/service-jobs/service-contracts.*, service-deals.service.ts.
 */

import axios from "axios";

const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 30_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "client" },
});
const data = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export type BadgeCode = "CONFIRMED_DEALS" | "FAST_RESPONSE" | "VETERAN" | "MAINTENANCE_CONTRACTS" | "VERIFIED_RATINGS";
export interface TrustView {
  memberSince: string;
  confirmedDeals: number;
  responseMinutes: number | null;
  response: "UNDER_HOUR" | "SAME_DAY" | "WITHIN_DAYS" | null;
  dealRatingShare: number | null;
  activeContracts: number;
  badges: BadgeCode[];
}

export type DealAnswer = "HIRED" | "HIRED_ELSEWHERE" | "NOT_YET" | "NO_DEAL";
export interface DealView {
  id: string | null;
  revealId?: string;
  answer: DealAnswer | null;
  providerId: string | null;
  price: number | null;
  currency: string | null;
  note: string | null;
  asked: boolean;
  answeredAt: string | null;
  pending: boolean;
  options: Array<{ id: string; displayName: string; logo: string | null }>;
}
export interface DealInput {
  answer: DealAnswer;
  providerId?: string;
  price?: number;
  note?: string;
}

export type ContractStatus = "PROPOSED" | "ACTIVE" | "DECLINED" | "WITHDRAWN" | "EXPIRED" | "CANCELLED" | "COMPLETED";
export type VisitStatus = "SCHEDULED" | "LOGGED" | "CONFIRMED" | "DISPUTED" | "MISSED" | "CANCELLED";
export interface PartDraft {
  title: string;
  description: string;
  countryCode: string;
  regionId?: string;
  city?: string;
  brand?: string;
}
export interface VisitIssue {
  index: number;
  title: string;
  description: string | null;
  needsPart: boolean;
  partRequestId: string | null;
  partRequestDraft: PartDraft | null;
}
export interface ContractVisit {
  id: string;
  seq: number;
  dueDate: string;
  status: VisitStatus;
  visitedAt: string | null;
  notes: string | null;
  photos: string[];
  issues: VisitIssue[];
  loggedAt: string | null;
  confirmedAt: string | null;
  confirmedBy: "CUSTOMER" | "AUTO" | null;
  disputeNote: string | null;
  canLog: boolean;
  canConfirm: boolean;
}
export interface PartyContact {
  name?: string | null;
  phone: string | null;
  whatsapp: string | null;
  whatsappUrl: string | null;
}
export interface Contract {
  id: string;
  reference: string;
  status: ContractStatus;
  provider: { id: string; kind: "TECHNICIAN" | "COMPANY"; displayName: string; logo: string | null; rating: number; ratingCount: number; countryCode: string };
  jobId: string | null;
  renewalOfId: string | null;
  elevatorsCount: number;
  buildingAddress: string;
  brand: string | null;
  countryCode: string;
  city: string | null;
  monthlyPrice: number;
  currency: string;
  currencyDecimals: number;
  totalValue: number;
  visitsPerMonth: number;
  months: number;
  startDate: string;
  endDate: string;
  terms: string | null;
  billing: "OFF_PLATFORM" | "IN_APP";
  createdAt: string;
  acceptedAt: string | null;
  declineReason: string | null;
  cancelledAt: string | null;
  cancelledBy: "CUSTOMER" | "PROVIDER" | "ADMIN" | null;
  cancelReason: string | null;
  proposalExpiresAt: string | null;
  summary: { total: number; scheduled: number; logged: number; confirmed: number; disputed: number; missed: number; cancelled: number; overdue: number; nextDue: string | null };
  visits?: ContractVisit[];
  customerContact: PartyContact | null;
  providerContact: PartyContact | null;
  can: { accept: boolean; decline: boolean; withdraw: boolean; cancel: boolean; renew: boolean };
}
export interface ContractPage {
  items: Contract[];
  total: number;
  page: number;
  limit: number;
}
export interface ProposeInput {
  jobId?: string;
  revealId?: string;
  customerPhone?: string;
  elevatorsCount: number;
  buildingAddress: string;
  brand?: string;
  countryCode?: string;
  city?: string;
  monthlyPrice: number;
  visitsPerMonth: number;
  months: number;
  startDate: string;
  terms?: string;
}
export interface Candidate {
  kind: "JOB" | "PROFILE";
  jobId?: string;
  revealId?: string;
  reference?: string;
  title?: string;
  city?: string | null;
  countryCode?: string;
  brand?: string | null;
  category?: { nameAr: string; nameEn: string };
  contactedAt: string;
}
export interface LogVisitInput {
  visitedAt: string;
  notes?: string;
  photos?: string[];
  issues?: Array<{ title: string; description?: string; needsPart?: boolean }>;
}

export const contractsApi = {
  // customer «عقودي»
  mine: (status?: ContractStatus, page = 1) => data<ContractPage>(http.get("/service-contracts", { params: { status, page, limit: 20 } })),
  get: (id: string) => data<Contract>(http.get(`/service-contracts/${id}`)),
  accept: (id: string) => data<Contract>(http.post(`/service-contracts/${id}/accept`)),
  decline: (id: string, reason?: string) => data<Contract>(http.post(`/service-contracts/${id}/decline`, { reason })),
  cancel: (id: string, reason: string) => data<Contract>(http.post(`/service-contracts/${id}/cancel`, { reason })),
  confirmVisit: (id: string, visitId: string) => data<Contract>(http.post(`/service-contracts/${id}/visits/${visitId}/confirm`)),
  disputeVisit: (id: string, visitId: string, note: string) => data<Contract>(http.post(`/service-contracts/${id}/visits/${visitId}/dispute`, { note })),
  /** Optional: links a part request the customer already posted to the visit issue it came from. */
  linkPartRequest: (id: string, visitId: string, index: number, partRequestId: string) =>
    data<Contract>(http.post(`/service-contracts/${id}/visits/${visitId}/issues/${index}/part-request`, { partRequestId })),
  // provider «عقود الصيانة»
  providerList: (status?: ContractStatus, page = 1) => data<ContractPage>(http.get("/provider/contracts", { params: { status, page, limit: 20 } })),
  providerGet: (id: string) => data<Contract>(http.get(`/provider/contracts/${id}`)),
  candidates: () => data<{ items: Candidate[] }>(http.get("/provider/contracts/candidates")),
  propose: (body: ProposeInput) => data<Contract>(http.post("/provider/contracts", body)),
  withdraw: (id: string) => data<Contract>(http.post(`/provider/contracts/${id}/withdraw`)),
  providerCancel: (id: string, reason: string) => data<Contract>(http.post(`/provider/contracts/${id}/cancel`, { reason })),
  renew: (id: string, body: { monthlyPrice?: number; visitsPerMonth?: number; months?: number; terms?: string }) =>
    data<Contract>(http.post(`/provider/contracts/${id}/renew`, body)),
  logVisit: (id: string, visitId: string, body: LogVisitInput) => data<Contract>(http.put(`/provider/contracts/${id}/visits/${visitId}`, body)),
  // deals
  pendingDeals: () => data<{ items: Array<DealView & { kind: "JOB" | "PROFILE"; job?: { id: string; title: string; reference: string } | null }> }>(http.get("/service-jobs/deals/pending")),
  answerJobDeal: (jobId: string, body: DealInput) => data<DealView>(http.post(`/service-jobs/${jobId}/deal`, body)),
  answerRevealDeal: (revealId: string, body: DealInput) => data<DealView>(http.post(`/providers/reveals/${revealId}/deal`, body)),
};

export const CONTRACT_STATUS_LABEL: Record<ContractStatus, [string, string]> = {
  PROPOSED: ["بانتظار الموافقة", "Awaiting acceptance"],
  ACTIVE: ["ساري", "Active"],
  DECLINED: ["مرفوض", "Declined"],
  WITHDRAWN: ["سُحب العرض", "Withdrawn"],
  EXPIRED: ["انتهت صلاحية العرض", "Offer expired"],
  CANCELLED: ["ملغى", "Cancelled"],
  COMPLETED: ["انتهت مدته", "Completed"],
};
export const VISIT_STATUS_LABEL: Record<VisitStatus, [string, string]> = {
  SCHEDULED: ["مجدولة", "Scheduled"],
  LOGGED: ["بانتظار التأكيد", "Awaiting confirmation"],
  CONFIRMED: ["مؤكدة", "Confirmed"],
  DISPUTED: ["معترض عليها", "Disputed"],
  MISSED: ["فائتة", "Missed"],
  CANCELLED: ["ملغاة", "Cancelled"],
};
export const BADGE_LABEL: Record<BadgeCode, [string, string]> = {
  CONFIRMED_DEALS: ["صفقات مؤكدة", "Confirmed deals"],
  FAST_RESPONSE: ["يرد خلال ساعة", "Replies within an hour"],
  VETERAN: ["عضو منذ أكثر من عام", "Member for over a year"],
  MAINTENANCE_CONTRACTS: ["لديه عقود صيانة سارية", "Has active maintenance contracts"],
  VERIFIED_RATINGS: ["تقييمات من صفقات مؤكدة", "Ratings from confirmed deals"],
};
export const DEAL_LABEL: Record<DealAnswer, [string, string]> = {
  HIRED: ["تعاقدت مع أحدهم عبر المنصة", "I hired one of them"],
  HIRED_ELSEWHERE: ["تعاقدت مع غيرهم من خارج مونترا", "I hired someone outside Montra"],
  NOT_YET: ["لم أتفق بعد", "Not yet"],
  NO_DEAL: ["لن أتعاقد", "No deal"],
};

/** The open-market request form's saved draft (components/market/PartRequestForm.tsx DRAFT_KEY). */
const MARKET_DRAFT_KEY = "montra.market.draft";

/**
 * «اطلب القطعة»: puts the issue's draft into the request form's saved draft
 * (unless another request is in progress there) and returns the form URL
 * (/market?title=&brand= also pre-fills). The customer adds photos and sends it.
 */
export function partDraftUrl(d: PartDraft): string {
  try {
    const raw = sessionStorage.getItem(MARKET_DRAFT_KEY);
    const cur = raw ? (JSON.parse(raw) as { title?: string; description?: string; images?: unknown[] }) : null;
    const busy = !!(cur && (cur.title?.trim() || cur.description?.trim() || (Array.isArray(cur.images) && cur.images.length)));
    if (!busy) sessionStorage.setItem(MARKET_DRAFT_KEY, JSON.stringify({ title: d.title, description: d.description, brand: d.brand ?? "" }));
  } catch {
    /* storage unavailable: the query still pre-fills title and brand */
  }
  const q = new URLSearchParams({ title: d.title, ...(d.brand ? { brand: d.brand } : {}) });
  return `/market?${q.toString()}`;
}
