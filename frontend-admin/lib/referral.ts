/**
 * «هات زميلك» admin API (backend/src/referral/referral.controller.ts, AdminReferralController).
 * Its own axios instance with the admin session headers (same pattern as lib/growth-qr.ts).
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 30_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});

export interface ReferralPerson {
  id: string;
  name: string | null;
  phone: string | null;
  role: string | null;
}

export interface ReferralFlagged {
  id: string;
  reason: string | null;
  referrer: ReferralPerson;
  referred: ReferralPerson;
  qualifiedAt: string | null;
  sameDeviceCount: number;
  createdAt: string;
}

export interface ReferralReport {
  window: { from: string; to: string };
  invited: number;
  qualified: number;
  qualifiedPct: number | null;
  byStatus: Record<string, number>;
  rewards: Array<{ currency: string | null; count: number; total: number }>;
  topReferrers: Array<ReferralPerson & { invited: number }>;
  flagged: ReferralFlagged[];
}

export const REFERRAL_STATUS_AR: Record<string, string> = {
  PENDING: "في انتظار أول طلب",
  FLAGGED: "للمراجعة",
  REWARDED: "اتصرفت",
  CAPPED: "تجاوز الحد الشهري",
  NO_REWARD: "دولة بلا مكافأة",
  HELD: "معلّقة (عملة)",
  REJECTED: "مرفوضة",
};

export const FLAG_REASON_AR: Record<string, string> = {
  SAME_DEVICE: "أكثر من حساب من نفس الجهاز",
  SELF_REFERRAL: "دعا نفسه (نفس الرقم)",
};

export const referralAdmin = {
  report: (q: { from?: string; to?: string; countryCode?: string }) => http.get<ReferralReport>("/admin/referral/report", { params: q }).then((r) => r.data),
  flagged: (countryCode?: string) => http.get<ReferralFlagged[]>("/admin/referral/flagged", { params: countryCode ? { countryCode } : {} }).then((r) => r.data),
  approve: (id: string) => http.post<{ status: string }>(`/admin/referral/${id}/approve`).then((r) => r.data),
  reject: (id: string) => http.post<{ status: string }>(`/admin/referral/${id}/reject`).then((r) => r.data),
};
