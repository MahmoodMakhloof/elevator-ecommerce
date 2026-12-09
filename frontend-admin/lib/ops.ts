/**
 * Business gaps admin API (backend/src/ops/ops.controller.ts): pilot scope and
 * waitlist, the approvals queue, and deal-confirmation rewards.
 */
import axios from "axios";

const API_URL = (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

const http = axios.create({
  baseURL: API_URL,
  timeout: 30_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "admin" },
});

export const PILOT_SECTIONS = ["market", "store", "technicians", "tenders", "used", "projects", "studio"] as const;
export type PilotSection = (typeof PILOT_SECTIONS)[number];

export const PILOT_SECTION_AR: Record<PilotSection, string> = {
  market: "طلب عروض الأسعار (السوق المفتوح)",
  store: "المتجر",
  technicians: "اطلب فني",
  tenders: "المناقصات",
  used: "سوق المستعمل",
  projects: "المشاريع وأداة قائمة المواد",
  studio: "استوديو الكبائن",
};

export interface PilotCountry {
  code: string;
  nameAr: string;
  nameEn: string;
  regions: Array<{ id: string; nameAr: string; nameEn: string }>;
}

export interface PilotAdminScope {
  hiddenSections: PilotSection[];
  regions: Record<string, string[]>;
  sections: PilotSection[];
  countries: PilotCountry[];
  version: string | null;
}

export interface WaitlistLead {
  id: string;
  countryCode: string;
  regionId: string | null;
  city: string | null;
  phone: string;
  name: string | null;
  section: string | null;
  note: string | null;
  contactedAt: string | null;
  createdAt: string;
}

export interface ApprovalsQueue {
  key: string;
  group: string;
  count: number;
  oldestAt: string | null;
  oldestAgeHours: number | null;
  overdue: boolean;
  ownerId: string | null;
}

export interface ApprovalsOverview {
  generatedAt: string;
  slaHours: number;
  admins: Array<{ id: string; name: string; role: string }>;
  items: ApprovalsQueue[];
}

export interface DealReward {
  id: string;
  dealId: string;
  requestId: string;
  userId: string;
  traderId: string | null;
  countryCode: string;
  status: "PENDING" | "PAID" | "HELD" | "CAPPED" | "REJECTED";
  reason: string | null;
  amount: number | null;
  currency: string | null;
  paidAt: string | null;
  disputedAt: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export const DEAL_REWARD_STATUS_AR: Record<DealReward["status"], string> = {
  PENDING: "قيد الصرف",
  PAID: "اتصرفت",
  HELD: "محجوزة للمراجعة",
  CAPPED: "تجاوزت الحد الشهري",
  REJECTED: "مرفوضة",
};

export const DEAL_REWARD_REASON_AR: Record<string, string> = {
  TRADER_DISPUTE: "التاجر قال إن الصفقة لم تتم",
  MONTHLY_CAP: "الحد الشهري للعميل",
  CURRENCY_MISMATCH: "عملة المحفظة مختلفة",
  NO_CURRENCY: "لا عملة للدولة",
  ADMIN: "قرار المشرف",
};

const data = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const opsAdmin = {
  pilot: () => data(http.get<PilotAdminScope>("/admin/pilot")),
  savePilot: (body: { hiddenSections: PilotSection[]; regions: Record<string, string[]>; expectedVersion?: string | null }) =>
    data(http.put<PilotAdminScope>("/admin/pilot", { ...body, expectedVersion: body.expectedVersion ?? undefined })),
  waitlist: (q: { countryCode?: string; contacted?: string; page?: number }) =>
    data(http.get<{ items: WaitlistLead[]; total: number; page: number; limit: number }>("/admin/pilot/waitlist", { params: q })),
  waitlistCsvUrl: (countryCode?: string) => `${API_URL}/admin/pilot/waitlist/export${countryCode ? `?countryCode=${encodeURIComponent(countryCode)}` : ""}`,
  markContacted: (id: string, contacted: boolean) => data(http.post<{ ok: true }>(`/admin/pilot/waitlist/${id}/contacted`, { contacted })),
  approvals: () => data(http.get<ApprovalsOverview>("/admin/approvals")),
  setOwner: (source: string, adminId: string | null) => data(http.put<{ source: string; ownerId: string | null }>(`/admin/approvals/${source}/owner`, { adminId })),
  dealRewards: (q: { status?: string; disputed?: string; page?: number }) =>
    data(
      http.get<{ items: DealReward[]; total: number; page: number; limit: number; paidTotals: Array<{ currency: string | null; amount: number; count: number }> }>(
        "/admin/deal-rewards",
        { params: q },
      ),
    ),
  approveReward: (id: string) => data(http.post<{ status: string }>(`/admin/deal-rewards/${id}/approve`)),
  rejectReward: (id: string) => data(http.post<{ status: string }>(`/admin/deal-rewards/${id}/reject`)),
  resolveDispute: (id: string) => data(http.post<{ ok: true }>(`/admin/deal-rewards/${id}/resolve-dispute`)),
};
