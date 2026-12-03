/** Admin trust profile (backend/src/trust): GET /admin/trust/:userId. Own axios instance with the admin session headers. */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});

export interface TrustRating {
  average: number;
  count: number;
}

export interface TrustReportRow {
  id: string;
  source: "OPEN_MARKET" | "SERVICES" | "USED";
  reason: string;
  note: string | null;
  status: string;
  action: string | null;
  reporterUserId: string;
  createdAt: string;
}

export interface AdminTrustProfile {
  userId: string;
  displayName: string;
  kind: "TRADER" | "FACTORY" | "TECHNICIAN" | "COMPANY" | "INDIVIDUAL";
  role: string;
  isActive: boolean;
  memberSince: string;
  verifications: { phone: boolean; business: boolean; professional: "TECHNICIAN" | "COMPANY" | null; pendingApplication: boolean };
  ratings: { overall: TrustRating; openMarket: TrustRating; services: TrustRating; used: TrustRating; tenders: { count: number }; notCounted: number };
  deals: { total: number; openMarket: number; services: number; used: number; tenders: number; asBuyer: number };
  reports: { upheld: number; open: number; total: number; items: TrustReportRow[] };
  moderation: {
    usedMuted: boolean;
    servicesMuted: boolean;
    servicesHidden: boolean;
    openMarketMuted: boolean;
    customerTrustStatus: string;
    failedDeliveries: number;
    tenderCustomerRating: TrustRating;
  };
  badges: string[];
}

export const trustAdmin = {
  profile: (userId: string) => http.get<AdminTrustProfile>(`/admin/trust/${userId}`).then((r) => r.data),
};

export const TRUST_SOURCE_AR: Record<string, string> = { OPEN_MARKET: "السوق المفتوح", SERVICES: "الخدمات", USED: "المستعمل" };
export const TRUST_BADGE_AR: Record<string, string> = { VERIFIED: "موثّق", CONFIRMED_DEALS: "صفقات مؤكدة", TOP_RATED: "تقييم مرتفع" };
export const TRUST_REPORT_STATUS_AR: Record<string, string> = { OPEN: "مفتوح", RESOLVED: "تم الحل", DISMISSED: "مرفوض" };
export const TRUST_REPORT_REASON_AR: Record<string, string> = {
  SPAM: "رسائل مزعجة",
  MISLEADING: "معلومات مضللة",
  ABUSIVE: "إساءة",
  FRAUD: "احتيال",
  NO_RESPONSE: "لا يرد",
  PROHIBITED: "محتوى ممنوع",
  OTHER: "أخرى",
  ALREADY_SOLD: "بِيع بالفعل",
};
